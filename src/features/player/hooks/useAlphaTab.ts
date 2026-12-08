import { useEffect, useRef, useState } from 'react';
import * as alphaTab from '@coderline/alphatab';
import { getEditableStaves, getVoiceCount, importSongDocument, readTabVoice, renderableScore } from '../../editor/alphaTabEditor';
import {
    addTrackPedal, createMeasure, createSongDocument, createTrack, editTabVoice, moveTrackPedal,
    removeTrackPedal, updateSongVoice, updateSongTuning, updateTrackPedal,
    type EventEdit, type PedalType, type SongDocument, type TrackInput, type VoiceAddress
} from '../../editor/songDocument';
import type { Track, TrackDisplayMode } from '../types/Track';

type TrackMixSettings = Pick<Track, 'volume' | 'muted' | 'solo'>;

function applyDisplayMode(track: alphaTab.model.Track, mode: TrackDisplayMode) {
    for (const staff of track.staves) {
        staff.showStandardNotation = mode === 'score';
        staff.showTablature = (mode === 'tab' && staff.isStringed) || (mode === 'drums' && staff.isPercussion);
    }
}

export function useAlphaTab() {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewportRef = useRef<HTMLDivElement>(null);
    const apiRef = useRef<alphaTab.AlphaTabApi | null>(null);
    const songRef = useRef<SongDocument | null>(null);
    const sourceRef = useRef<{ score: alphaTab.model.Score; restore: () => alphaTab.model.Score } | null>(null);
    const editingTrackRef = useRef<number | null>(null);
    const loadRequestRef = useRef(0);
    const trackMixSettingsRef = useRef(new Map<number, TrackMixSettings>());
    const trackDisplayModesRef = useRef(new Map<number, TrackDisplayMode>());
    const metronomeModeRef = useRef<'track' | 'practice'>('track');
    const playingRef = useRef(false);
    const sourceTempoRef = useRef(120);

    const [ready, setReady] = useState(false);
    const [playing, setPlaying] = useState(false);
    const [metronomeMode, setMetronomeModeState] = useState<'track' | 'practice'>('track');
    const [tracks, setTracks] = useState<Track[]>([]);
    const [song, setSong] = useState<SongDocument | null>(null);
    const [notationBounds, setNotationBounds] = useState<alphaTab.rendering.BoundsLookup | null>(null);
    const [trackTempo, setTrackTempoState] = useState(120);
    const [trackMeter, setTrackMeter] = useState('4/4');
    const [title, setTitle] = useState('');
    const [artist, setArtist] = useState('');
    const [error, setError] = useState('');

    const [position, setPosition] = useState({
        current: 0,
        total: 0
    });

    useEffect(() => {
        if (!containerRef.current || !viewportRef.current) {
            return;
        }

        const api = new alphaTab.AlphaTabApi(
            containerRef.current,
            {
                core: {
                    fontDirectory: `${import.meta.env.BASE_URL}font/`,
                    includeNoteBounds: true
                },
                player: {
                    enablePlayer: true,
                    enableCursor: true,
                    enableUserInteraction: true,
                    enableElementHighlighting: true,
                    scrollElement: viewportRef.current,
                    soundFont:
                        `${import.meta.env.BASE_URL}soundfont/sonivox.sf2`
                }
            }
        );

        apiRef.current = api;
        api.metronomeVolume = 0;

        api.scoreLoaded.on(score => {
            score.stylesheet.globalDisplayTuning = true;
            score.stylesheet.tuningDisplayMode =
                alphaTab.model.TuningDisplayMode.Staff;

            setTitle(score.title);
            setArtist(score.artist);
            sourceTempoRef.current = score.tempo || 120;
            setTrackTempoState(Math.round(sourceTempoRef.current * api.playbackSpeed));

            const firstMasterBar = score.masterBars[0];
            setTrackMeter(firstMasterBar
                ? `${firstMasterBar.timeSignatureNumerator}/${firstMasterBar.timeSignatureDenominator}`
                : '4/4');

            setTracks(
                score.tracks.map(track => {
                    const isStringed = track.staves.some(staff => staff.isStringed);
                    const isPercussion = track.staves.some(staff => staff.isPercussion);
                    const hasTablature = track.staves.some(staff => staff.showTablature);
                    const inferredMode: TrackDisplayMode = isPercussion
                        ? hasTablature ? 'drums' : 'score'
                        : isStringed && hasTablature ? 'tab' : 'score';
                    const preference = trackDisplayModesRef.current.get(track.index);
                    const displayMode = preference ?? inferredMode;
                    if (track.index !== editingTrackRef.current && preference) applyDisplayMode(track, preference);
                    const mix = trackMixSettingsRef.current.get(track.index) ?? {
                        volume: 1,
                        muted: false,
                        solo: false
                    };

                    trackMixSettingsRef.current.set(track.index, mix);

                    return {
                        index: track.index,
                        name: track.name,
                        isStringed,
                        isPercussion,
                        displayMode,
                        ...mix,
                        id: songRef.current?.tracks[track.index]?.id ?? String(track.index)
                    };
                })
            );

        });

        api.postRenderFinished.on(() => {
            if (editingTrackRef.current !== null) setNotationBounds(api.boundsLookup);
        });

        api.playerReady.on(() => {
            setReady(true);
        });

        api.midiLoaded.on(() => {
            for (const track of api.score?.tracks ?? []) {
                const mix = trackMixSettingsRef.current.get(track.index);
                if (!mix) continue;
                api.changeTrackVolume([track], mix.volume);
                api.changeTrackMute([track], mix.muted);
                api.changeTrackSolo([track], mix.solo);
            }
        });

        api.playerStateChanged.on(event => {
            const isPlaying = event.state === alphaTab.synth.PlayerState.Playing;
            playingRef.current = isPlaying;
            setPlaying(isPlaying);

            if (isPlaying) {
                metronomeModeRef.current = 'track';
                setMetronomeModeState('track');
            }

            api.metronomeVolume = isPlaying ? 1 : 0;
        });

        api.playerPositionChanged.on(event => {
            const score = api.score;
            sourceTempoRef.current = event.originalTempo || sourceTempoRef.current;
            setTrackTempoState(Math.round(event.modifiedTempo || event.originalTempo));

            const currentMasterBar = score?.masterBars.find(masterBar =>
                event.currentTick >= masterBar.start &&
                event.currentTick < masterBar.start + masterBar.calculateDuration()
            );

            if (currentMasterBar) {
                setTrackMeter(
                    `${currentMasterBar.timeSignatureNumerator}/${currentMasterBar.timeSignatureDenominator}`
                );
            }

            setPosition({
                current: event.currentTime,
                total: event.endTime
            });
        });

        api.error.on(error => {
            setError(String(error));
            console.error(error);
        });

        return () => {
            api.destroy();
            apiRef.current = null;
        };
    }, []);

    function replaceSource(restore: () => alphaTab.model.Score) {
        const api = apiRef.current;
        if (!api) return;

        const score = restore();
        const nextSong = importSongDocument(score);
        const original = restore();
        api.stop();
        api.playbackSpeed = 1;
        trackMixSettingsRef.current.clear();
        trackDisplayModesRef.current.clear();
        editingTrackRef.current = null;
        if (api.settings.display.systemsLayoutMode !== alphaTab.SystemsLayoutMode.Automatic) {
            api.settings.display.systemsLayoutMode = alphaTab.SystemsLayoutMode.Automatic;
            api.updateSettings();
        }
        setNotationBounds(null);
        sourceRef.current = { score: original, restore };
        songRef.current = nextSong;
        setSong(nextSong);
        setError('');
        setPosition({ current: 0, total: 0 });
        api.renderScore(score);
    }

    async function loadFile(file: File) {
        const api = apiRef.current;
        if (!api) return;
        const request = ++loadRequestRef.current;

        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            if (request !== loadRequestRef.current || apiRef.current !== api) return;
            replaceSource(() => alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, api.settings));
        } catch (error) {
            if (request === loadRequestRef.current) setError(`Не удалось загрузить файл. ${String(error)}`);
        }
    }

    function loadDemo() {
        const api = apiRef.current;

        if (!api) return;

        ++loadRequestRef.current;

        const demo = String.raw`
            \title "Signal in the Static"
            \artist "Riff Studio"
            \tempo 136

            \track ("Rhythm Guitar" "Rhy. Gtr.") { instrument distortionguitar }
            \staff { tabs }
            \tuning (E4 B3 G3 D3 A2 E2)
            \ts (4 4)
            :8 0.6{pm} 0.6{pm} 3.6{pm} 0.6{pm} r 0.6{pm} 5.5{ac} 3.6{pm} |
            :8 0.6{pm} 0.6{pm} 6.6{pm} 0.6{pm} r 0.6{pm} 8.5{ac} 6.5{pm} |
            :8 0.6{pm} 0.6{pm} 3.6{pm} 0.6{pm} 1.6{pm} 0.6{pm} 5.5{ac} 3.6{pm} |
            :8 0.6{pm} r 0.6{pm} 0.6{pm} 6.6{pm} 5.5{ac} 3.6{pm} 0.6{pm} |
            :8 0.6{pm} 0.6{pm} 8.5{pm} 6.6{pm} r 0.6{pm} 3.6{ac} 5.5{pm} |
            :8 0.6{pm} r 0.6{pm} 1.6{pm} 3.6{pm} 0.6{pm} 6.5{ac} 5.5{pm} |
            :8 0.6{pm} 0.6{pm} 3.6{pm} 5.5{ac} 0.6{pm} 0.6{pm} 8.5{ac} 6.5{pm} |
            :8 0.6{pm} r 0.6{pm} 3.6{pm} 5.5{ac} 3.6{pm} 1.6{pm} 0.6{pm} |

            \track ("Lead Guitar" "Lead Gtr.") { instrument distortionguitar }
            \staff { tabs }
            \tuning (E4 B3 G3 D3 A2 E2)
            :4 r 7.2{v} 10.1{v} 7.1 |
            :4 5.2{v} r 7.2 10.1{v} |
            :4 8.1{v} 7.1 10.1 12.1{v} |
            :4 10.1{v} 7.1 5.2 r |
            :4 3.2{v} 5.2 7.1{v} 10.1 |
            :4 12.1 10.1{v} 7.1 5.2 |
            :4 7.2{v} 8.2 10.2{v} 12.1 |
            :4 10.1 7.1{v} 5.2 3.2{v} |

            \track ("Bass" "Bass") { instrument 34 }
            \staff { tabs }
            \tuning (G2 D2 A1 E1)
            :8 0.4 0.4 3.4 0.4 r 0.4 5.3 3.4 |
            :8 0.4 0.4 6.4 0.4 r 0.4 8.3 6.3 |
            :8 0.4 0.4 3.4 0.4 1.4 0.4 5.3 3.4 |
            :8 0.4 r 0.4 0.4 6.4 5.3 3.4 0.4 |
            :8 0.4 0.4 8.3 6.4 r 0.4 3.4 5.3 |
            :8 0.4 r 0.4 1.4 3.4 0.4 6.4 5.3 |
            :8 0.4 0.4 3.4 5.3 0.4 0.4 8.3 6.4 |
            :8 0.4 r 0.4 3.4 5.3 3.4 1.4 0.4 |

            \track ("Drums" "Drums") { instrument percussion }
            \staff { score tabs }
            \clef neutral
            \articulation defaults
            :8 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) HiHatClosed@1 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) HiHatClosed@1 |
            :8 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) HiHatClosed@1 (KickHit@5 HiHatClosed@1) (KickHit@5 HiHatClosed@1) (SnareHit@3 HiHatClosed@1) HiHatClosed@1 |
            :8 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) HiHatClosed@1 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) (KickHit@5 HiHatClosed@1) |
            :8 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) HiHatClosed@1 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) (KickHit@5 HiHatClosed@1) |
            :8 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) HiHatClosed@1 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) HiHatClosed@1 |
            :8 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) HiHatClosed@1 (KickHit@5 HiHatClosed@1) (KickHit@5 HiHatClosed@1) (SnareHit@3 HiHatClosed@1) HiHatClosed@1 |
            :8 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) HiHatClosed@1 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) (KickHit@5 HiHatClosed@1) |
            :8 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) HiHatClosed@1 (KickHit@5 HiHatClosed@1) HiHatClosed@1 (SnareHit@3 HiHatClosed@1) (KickHit@5 HiHatClosed@1) |
        `;
        try {
            replaceSource(() => {
                const importer = new alphaTab.importer.AlphaTexImporter();
                importer.initFromString(demo, api.settings);
                return importer.readScore();
            });
        } catch (error) {
            setError(String(error));
        }
    }

    function commitSong(
        nextSong: SongDocument, trackIndex: number, showAll: boolean, editingTrack = editingTrackRef.current
    ) {
        const api = apiRef.current;
        if (!api) throw new Error('Партитура ещё загружается.');
        const layoutMode = editingTrack === null
            ? alphaTab.SystemsLayoutMode.Automatic
            : alphaTab.SystemsLayoutMode.UseModelLayout;
        if (api.settings.display.systemsLayoutMode !== layoutMode) {
            api.settings.display.systemsLayoutMode = layoutMode;
            api.updateSettings();
        }
        const editor = editingTrack === null ? undefined : { trackIndex: editingTrack, original: sourceRef.current?.score };
        const score = renderableScore(nextSong, sourceRef.current?.restore(), api.settings, editor);
        ++loadRequestRef.current;
        api.stop();
        editingTrackRef.current = editingTrack;
        setNotationBounds(null);
        songRef.current = nextSong;
        setSong(nextSong);
        setError('');
        api.renderScore(score, showAll ? [-1] : [trackIndex]);
    }

    function showEditor(trackIndex: number) {
        const current = songRef.current;
        if (current && editingTrackRef.current !== trackIndex) commitSong(current, trackIndex, false, trackIndex);
    }

    function closeEditor(trackIndex: number, showAll = false) {
        const current = songRef.current;
        if (current && editingTrackRef.current !== null) {
            commitSong(current, trackIndex, showAll, null);
            return true;
        }
        return false;
    }

    function addTrack(input: TrackInput): number {
        const previous = songRef.current ?? createSongDocument();
        const trackIndex = previous.tracks.length;
        commitSong({
            ...previous,
            measures: previous.measures.length ? previous.measures : [createMeasure()],
            tracks: [...previous.tracks, createTrack(input)]
        }, trackIndex, false, trackIndex);
        return trackIndex;
    }

    function appendMeasure(trackIndex: number, showAll: boolean) {
        const previous = songRef.current;
        if (!previous) return;
        const last = previous.measures.at(-1);
        commitSong({
            ...previous,
            measures: [...previous.measures, createMeasure(last?.numerator, last?.denominator)]
        }, trackIndex, showAll);
    }

    function applyTabEdit(address: VoiceAddress, edit: EventEdit, showAll: boolean) {
        const previous = songRef.current;
        if (!previous) return;
        const voice = readTabVoice(previous, sourceRef.current?.score, address);
        if (!voice) throw new Error('Этот голос недоступен для редактирования.');
        const events = editTabVoice(voice, edit);
        if (events === voice.events) return;
        const index = previous.tracks.findIndex(track => track.id === address.trackId);
        commitSong(updateSongVoice(previous, address, events), index, showAll);
    }

    function setTrackTuning(trackId: string, staff: number, string: number, pitch: number) {
        const previous = songRef.current;
        if (!previous) return;
        const nextSong = updateSongTuning(previous, trackId, staff, string, pitch);
        const index = previous.tracks.findIndex(track => track.id === trackId);
        commitSong(nextSong, index, false);
    }

    function updatePedalDocument(update: (current: SongDocument) => SongDocument) {
        const current = songRef.current;
        if (!current) return;
        const next = update(current);
        songRef.current = next;
        setSong(next);
    }

    function addPedal(trackIndex: number, type: PedalType) {
        updatePedalDocument(current => {
            const track = current.tracks[trackIndex];
            return track ? addTrackPedal(current, track.id, type) : current;
        });
    }

    function setPedalEnabled(trackIndex: number, pedalId: string, enabled: boolean) {
        updatePedalDocument(current => {
            const track = current.tracks[trackIndex];
            return track ? updateTrackPedal(current, track.id, pedalId, { enabled }) : current;
        });
    }

    function setPedalIntensity(trackIndex: number, pedalId: string, intensity: number) {
        updatePedalDocument(current => {
            const track = current.tracks[trackIndex];
            return track ? updateTrackPedal(current, track.id, pedalId, { intensity }) : current;
        });
    }

    function removePedal(trackIndex: number, pedalId: string) {
        updatePedalDocument(current => {
            const track = current.tracks[trackIndex];
            return track ? removeTrackPedal(current, track.id, pedalId) : current;
        });
    }

    function reorderPedal(trackIndex: number, pedalId: string, offset: -1 | 1) {
        updatePedalDocument(current => {
            const track = current.tracks[trackIndex];
            return track ? moveTrackPedal(current, track.id, pedalId, offset) : current;
        });
    }

    function editableStaves(trackIndex: number) {
        const track = song?.tracks[trackIndex];
        return track ? getEditableStaves(track, sourceRef.current?.score) : [];
    }

    function voiceCount(trackIndex: number, staff: number, measure: number) {
        const track = song?.tracks[trackIndex];
        return track ? getVoiceCount(track, sourceRef.current?.score, staff, measure) : 1;
    }

    function tabVoice(address: VoiceAddress) {
        return song ? readTabVoice(song, sourceRef.current?.score, address) : undefined;
    }

    function playPause() {
        const api = apiRef.current;
        if (!api) return;

        if (playingRef.current) {
            api.metronomeVolume = 0;
        } else {
            metronomeModeRef.current = 'track';
            setMetronomeModeState('track');
            api.metronomeVolume = 1;
        }

        api.playPause();
    }

    function stop() {
        const api = apiRef.current;
        if (!api) return;

        api.metronomeVolume = 0;
        api.stop();
    }

    function seek(time: number) {
        const api = apiRef.current;

        if (api) {
            api.timePosition = time;
        }
    }

    function setTrackTempo(tempo: number) {
        const api = apiRef.current;

        if (api && Number.isFinite(tempo) && sourceTempoRef.current > 0) {
            api.playbackSpeed = tempo / sourceTempoRef.current;
            setTrackTempoState(Math.round(tempo));
        }
    }

    function setMetronomeMode(mode: 'track' | 'practice') {
        metronomeModeRef.current = mode;
        setMetronomeModeState(mode);

        const api = apiRef.current;
        if (api) {
            api.metronomeVolume = mode === 'track' && playingRef.current ? 1 : 0;
        }
    }

    function setLoop(enabled: boolean) {
        const api = apiRef.current;

        if (api) {
            api.isLooping = enabled;
        }
    }

    function selectTrack(index: number) {
        const api = apiRef.current;
        const track = api?.score?.tracks[index];

        if (api && track) {
            api.renderTracks([track]);
        }
    }

    function selectAllTracks() {
        const api = apiRef.current;
        const tracks = api?.score?.tracks;

        if (api && tracks) {
            api.renderTracks(tracks);
        }
    }

    function setTrackDisplayMode(
        index: number,
        mode: TrackDisplayMode,
        showAllTracks: boolean
    ) {
        const stateTrack = tracks.find(track => track.index === index);
        if (!stateTrack) return;
        if (mode === 'tab' && !stateTrack.isStringed) return;
        if (mode === 'drums' && (!stateTrack.isPercussion || !stateTrack.isStringed)) return;

        trackDisplayModesRef.current.set(index, mode);
        updateTrack(index, { displayMode: mode });

        const api = apiRef.current;
        const score = api?.score;
        const track = score?.tracks.find(track => track.index === index);

        if (!api || !score || !track) return;

        applyDisplayMode(track, mode);

        if (showAllTracks) {
            api.renderTracks(score.tracks);
        } else {
            api.renderTracks([track]);
        }

    }

    function updateTrack(index: number, patch: Partial<Track>) {
        const currentMix = trackMixSettingsRef.current.get(index) ?? {
            volume: 1,
            muted: false,
            solo: false
        };

        trackMixSettingsRef.current.set(index, {
            volume: patch.volume ?? currentMix.volume,
            muted: patch.muted ?? currentMix.muted,
            solo: patch.solo ?? currentMix.solo
        });

        setTracks(previous =>
            previous.map(track =>
                track.index === index
                    ? { ...track, ...patch }
                    : track
            )
        );
    }

    function setTrackVolume(index: number, volume: number) {
        const api = apiRef.current;
        const track = api?.score?.tracks[index];

        if (api && track) {
            api.changeTrackVolume([track], volume);
            updateTrack(index, { volume });
        }
    }

    function setTrackMute(index: number, muted: boolean) {
        const api = apiRef.current;
        const track = api?.score?.tracks[index];

        if (api && track) {
            api.changeTrackMute([track], muted);
            updateTrack(index, { muted });
        }
    }

    function setTrackSolo(index: number, solo: boolean) {
        const api = apiRef.current;
        const track = api?.score?.tracks[index];

        if (api && track) {
            api.changeTrackSolo([track], solo);
            updateTrack(index, { solo });
        }
    }

    return {
        containerRef,
        viewportRef,
        ready,
        playing,
        metronomeMode,
        tracks,
        song,
        notationBounds,
        trackTempo,
        trackMeter,
        title,
        artist,
        error,
        position,

        loadFile,
        loadDemo,
        addTrack,
        showEditor,
        closeEditor,
        appendMeasure,
        applyTabEdit,
        setTrackTuning,
        addPedal,
        setPedalEnabled,
        setPedalIntensity,
        removePedal,
        reorderPedal,
        editableStaves,
        voiceCount,
        tabVoice,
        playPause,
        stop,
        seek,
        setTrackTempo,
        setLoop,
        setMetronomeMode,
        selectTrack,
        selectAllTracks,
        setTrackDisplayMode,
        setTrackVolume,
        setTrackMute,
        setTrackSolo
    };
}
