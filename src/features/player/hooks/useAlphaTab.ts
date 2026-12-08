import { useEffect, useRef, useState } from 'react';
import * as alphaTab from '@coderline/alphatab';
import type { Track, TrackDisplayMode } from '../types/Track';

type TrackMixSettings = Pick<Track, 'volume' | 'muted' | 'solo'>;

export function useAlphaTab() {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewportRef = useRef<HTMLDivElement>(null);
    const apiRef = useRef<alphaTab.AlphaTabApi | null>(null);
    const trackMixSettingsRef = useRef(new Map<number, TrackMixSettings>());
    const trackDisplayModesRef = useRef(new Map<number, TrackDisplayMode>());
    const metronomeModeRef = useRef<'track' | 'practice'>('track');
    const playingRef = useRef(false);
    const sourceTempoRef = useRef(120);

    const [ready, setReady] = useState(false);
    const [playing, setPlaying] = useState(false);
    const [metronomeMode, setMetronomeModeState] = useState<'track' | 'practice'>('track');
    const [tracks, setTracks] = useState<Track[]>([]);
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
                    fontDirectory:
                        `${import.meta.env.BASE_URL}font/`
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
            setTrackTempoState(sourceTempoRef.current);

            const firstMasterBar = score.masterBars[0];
            if (firstMasterBar) {
                setTrackMeter(
                    `${firstMasterBar.timeSignatureNumerator}/${firstMasterBar.timeSignatureDenominator}`
                );
            }

            setTracks(
                score.tracks.map(track => {
                    const isStringed = track.staves.some(staff => staff.isStringed);
                    const isPercussion = track.staves.some(staff => staff.isPercussion);
                    const hasTablature = track.staves.some(staff => staff.showTablature);
                    const inferredMode: TrackDisplayMode = isPercussion
                        ? hasTablature ? 'drums' : 'score'
                        : isStringed && hasTablature ? 'tab' : 'score';
                    const displayMode = trackDisplayModesRef.current.get(track.index)
                        ?? inferredMode;
                    const mix = trackMixSettingsRef.current.get(track.index) ?? {
                        volume: 1,
                        muted: false,
                        solo: false
                    };

                    trackDisplayModesRef.current.set(track.index, displayMode);
                    trackMixSettingsRef.current.set(track.index, mix);

                    return {
                        index: track.index,
                        name: track.name,
                        isStringed,
                        isPercussion,
                        displayMode,
                        ...mix,
                        id: 'test'
                    };
                })
            );

            api.render();
        });

        api.playerReady.on(() => {
            setReady(true);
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

    async function loadFile(file: File) {
        const api = apiRef.current;

        if (!api) return;

        try {
            const buffer = await file.arrayBuffer();

            api.stop();
            api.playbackSpeed = 1;
            trackMixSettingsRef.current.clear();
            trackDisplayModesRef.current.clear();

            setReady(false);
            setError('');
            setPosition({ current: 0, total: 0 });

            if (!api.load(buffer)) {
                setError('Не удалось загрузить файл');
            }
        } catch (error) {
            setError(String(error));
        }
    }

    function loadDemo() {
        const api = apiRef.current;

        if (!api) return;

        api.stop();
        api.playbackSpeed = 1;
        trackMixSettingsRef.current.clear();
        trackDisplayModesRef.current.clear();
        setReady(false);
        setError('');

        api.tex(String.raw`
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
        `);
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
        if (mode === 'drums' && !stateTrack.isPercussion) return;

        trackDisplayModesRef.current.set(index, mode);
        updateTrack(index, { displayMode: mode });

        const api = apiRef.current;
        const score = api?.score;
        const track = score?.tracks.find(track => track.index === index);

        if (!api || !score || !track) return;

        for (const staff of track.staves) {
            if (mode === 'score') {
                staff.showStandardNotation = true;
                staff.showTablature = false;
            } else if (mode === 'tab') {
                staff.showStandardNotation = false;
                staff.showTablature = staff.isStringed;
            } else {
                staff.showStandardNotation = false;
                staff.showTablature = staff.isPercussion;
            }
        }

        if (showAllTracks) {
            api.renderTracks(score.tracks);
        } else {
            api.renderTracks([track]);
        }

        api.render();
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
        trackTempo,
        trackMeter,
        title,
        artist,
        error,
        position,

        loadFile,
        loadDemo,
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
