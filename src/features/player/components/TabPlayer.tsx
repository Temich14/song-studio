import { useState } from 'react';
import { Guitar, PanelBottom, PanelLeft, Play, Upload } from 'lucide-react';

import { AddTrackDialog } from '../../editor/AddTrackDialog';
import type { TrackInput } from '../../editor/songDocument';
import { useStaffEditor } from '../../editor/useStaffEditor';
import { useAlphaTab } from '../hooks/useAlphaTab';
import { MainPanel } from './MainPanel';
import { MetronomeControls } from './MetronomeControls';
import { PlaybackControls } from './PlaybackControls';
import { TempoControls } from './TempoControls';
import { Timeline } from './Timeline';
import { TrackPanel } from './TrackPanel';
import './TabPlayer.css';

export function TabPlayer() {
    const player = useAlphaTab();
    const [selectedTrack, setSelectedTrack] = useState(0);
    const [multipleTracksDisplayed, setMultipleTracksDisplayed] = useState(false);
    const [trackPanelVisible, setTrackPanelVisible] = useState(
        () => !window.matchMedia('(max-width: 700px)').matches
    );
    const [transportVisible, setTransportVisible] = useState(true);
    const [editorVisible, setEditorVisible] = useState(false);
    const [addTrackOpen, setAddTrackOpen] = useState(false);
    const activeTrack = player.tracks.find(track => track.index === selectedTrack) ?? player.tracks[0];
    const displayedTracks = (multipleTracksDisplayed ? player.tracks : activeTrack ? [activeTrack] : [])
        .map(track => ({ id: track.id, index: track.index, staves: player.editableStaves(track.index) }));
    const editableStaves = activeTrack ? player.editableStaves(activeTrack.index) : [];
    const activeSongTrack = activeTrack && player.song?.tracks.find(track => track.id === activeTrack.id);
    const editor = useStaffEditor({
        editorEnabled: editorVisible,
        track: editorVisible && activeTrack && editableStaves.length > 0
            ? {
                id: activeTrack.id,
                index: activeTrack.index,
                staves: editableStaves,
                tunings: activeSongTrack?.tunings
            } : undefined,
        displayedTracks,
        measures: player.song?.measures ?? [],
        bounds: player.notationBounds,
        readVoiceCount: (trackIndex, staff, measure) => player.voiceCount(trackIndex, staff, measure),
        readVoice: player.tabVoice,
        onEdit: (address, edit) => player.applyTabEdit(address, edit, false),
        onSetTuning: player.setTrackTuning,
        onAppendMeasure: () => player.appendMeasure(selectedTrack, false)
    });

    function loadDemo() {
        setSelectedTrack(0);
        setMultipleTracksDisplayed(false);
        setEditorVisible(false);
        player.loadDemo();
    }

    function addTrack(input: TrackInput) {
        const index = player.addTrack(input);
        setSelectedTrack(index);
        setMultipleTracksDisplayed(false);
        setEditorVisible(true);
    }

    return (
        <div className="studio">
            <header className="studio-header">
                <div className="brand">
                    <span className="brand-mark"><Guitar size={21} /></span>
                    <span>Riff Studio</span>
                </div>

                <div className="header-actions">
                    <button
                        className="panel-toggle"
                        aria-label="Панель дорожек"
                        title={trackPanelVisible ? 'Скрыть дорожки' : 'Показать дорожки'}
                        aria-expanded={trackPanelVisible}
                        aria-controls="studio-tracks"
                        onClick={() => setTrackPanelVisible(visible => !visible)}
                    >
                        <PanelLeft size={18} />
                        <span>Дорожки</span>
                    </button>

                    <button
                        className="panel-toggle"
                        aria-label="Панель управления"
                        title={transportVisible ? 'Скрыть плеер' : 'Показать плеер'}
                        aria-expanded={transportVisible}
                        aria-controls="studio-transport"
                        onClick={() => setTransportVisible(visible => !visible)}
                    >
                        <PanelBottom size={18} />
                        <span>Плеер</span>
                    </button>

                    <button className="demo-button" onClick={loadDemo}>
                        <Play size={14} />
                        Демо
                    </button>

                    <label className="upload-button">
                        <Upload size={16} />
                        <span>Открыть файл</span>

                        <input
                            type="file"
                            accept=".gp,.gp3,.gp4,.gp5,.gpx,.xml,.musicxml"
                            className="file-input"
                            onChange={event => {
                                const file = event.target.files?.[0];

                                if (file) {
                                    setSelectedTrack(0);
                                    setMultipleTracksDisplayed(false);
                                    setEditorVisible(false);
                                    void player.loadFile(file);
                                }

                                event.target.value = '';
                            }}
                        />
                    </label>
                </div>
            </header>

            <div className="studio-body">
                <TrackPanel
                    hidden={!trackPanelVisible}
                    tracks={player.tracks}
                    songTracks={player.song?.tracks ?? []}
                    selectedTrack={selectedTrack}
                    multipleTracksDisplayed={multipleTracksDisplayed}
                    ready={player.ready}
                    onMultipleTracksDisplayedChange={showAll => {
                        setMultipleTracksDisplayed(showAll);
                        setEditorVisible(false);

                        if (!player.closeEditor(selectedTrack, showAll)) {
                            if (showAll) player.selectAllTracks();
                            else player.selectTrack(selectedTrack);
                        }
                    }}
                    onSelectTrack={trackIndex => {
                        const editable = player.editableStaves(trackIndex).length > 0;
                        setSelectedTrack(trackIndex);
                        setMultipleTracksDisplayed(false);
                        setEditorVisible(editable);
                        if (window.matchMedia('(max-width: 700px)').matches) setTrackPanelVisible(false);
                        if (editable) player.showEditor(trackIndex);
                        else if (!player.closeEditor(trackIndex)) player.selectTrack(trackIndex);
                    }}
                    onSetTrackDisplayMode={(trackIndex, mode) => {
                        if (!multipleTracksDisplayed) {
                            setSelectedTrack(trackIndex);
                        }

                        player.setTrackDisplayMode(trackIndex, mode, multipleTracksDisplayed);
                        setEditorVisible(false);
                        player.closeEditor(trackIndex, multipleTracksDisplayed);
                    }}
                    onSetTrackMute={player.setTrackMute}
                    onSetTrackSolo={player.setTrackSolo}
                    onSetTrackVolume={player.setTrackVolume}
                    onAddPedal={player.addPedal}
                    onSetPedalEnabled={player.setPedalEnabled}
                    onSetPedalIntensity={player.setPedalIntensity}
                    onRemovePedal={player.removePedal}
                    onReorderPedal={player.reorderPedal}
                />

                <MainPanel
                    viewportRef={player.viewportRef}
                    containerRef={player.containerRef}
                    title={player.title}
                    trackCount={player.tracks.length}
                    trackName={multipleTracksDisplayed ? 'Все дорожки' : activeTrack?.name}
                    canEdit={editableStaves.length > 0}
                    onToggleEditor={() => {
                        if (!activeTrack) return;
                        setEditorVisible(!editorVisible);
                        if (editorVisible) player.closeEditor(activeTrack.index);
                        else {
                            setMultipleTracksDisplayed(false);
                            player.showEditor(activeTrack.index);
                        }
                    }}
                    onAddTrack={() => setAddTrackOpen(true)}
                    scoreOverlay={editor.overlay}
                    onScoreClick={editor.onScoreClick}
                    onLoadDemo={loadDemo}
                    error={player.error}
                />
            </div>

            <footer className="transport" id="studio-transport" hidden={!transportVisible}>
                <div className="transport-main">
                    <PlaybackControls
                        title={player.title}
                        artist={player.artist}
                        ready={player.ready}
                        playing={player.playing}
                        onPlayPause={player.playPause}
                        onStop={player.stop}
                        onSetLoop={player.setLoop}
                    />

                    <Timeline
                        position={player.position}
                        ready={player.ready}
                        onSeek={player.seek}
                    />
                </div>

                <div className="transport-settings">
                    <TempoControls
                        ready={player.ready}
                        bpm={player.trackTempo}
                        onChange={player.setTrackTempo}
                    />

                    <MetronomeControls
                        ready={player.ready}
                        playing={player.playing}
                        mode={player.metronomeMode}
                        trackMeter={player.trackMeter}
                        onSetMode={player.setMetronomeMode}
                    />
                </div>
            </footer>
            {addTrackOpen && <AddTrackDialog onAdd={addTrack} onClose={() => setAddTrackOpen(false)} />}
        </div>
    );
}
