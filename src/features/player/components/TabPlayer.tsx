import { useState } from 'react';
import { Guitar, PanelBottom, PanelLeft, Play, Upload } from 'lucide-react';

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
    const activeTrack = player.tracks.find(track => track.index === selectedTrack);

    function loadDemo() {
        setSelectedTrack(0);
        setMultipleTracksDisplayed(false);
        player.loadDemo();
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
                    selectedTrack={selectedTrack}
                    multipleTracksDisplayed={multipleTracksDisplayed}
                    ready={player.ready}
                    onMultipleTracksDisplayedChange={showAll => {
                        setMultipleTracksDisplayed(showAll);

                        if (showAll) {
                            player.selectAllTracks();
                        } else {
                            player.selectTrack(selectedTrack);
                        }
                    }}
                    onSelectTrack={trackIndex => {
                        setSelectedTrack(trackIndex);
                        setMultipleTracksDisplayed(false);
                        player.selectTrack(trackIndex);
                    }}
                    onSetTrackDisplayMode={(trackIndex, mode) => {
                        if (!multipleTracksDisplayed) {
                            setSelectedTrack(trackIndex);
                        }

                        player.setTrackDisplayMode(trackIndex, mode, multipleTracksDisplayed);
                    }}
                    onSetTrackMute={player.setTrackMute}
                    onSetTrackSolo={player.setTrackSolo}
                    onSetTrackVolume={player.setTrackVolume}
                />

                <MainPanel
                    viewportRef={player.viewportRef}
                    containerRef={player.containerRef}
                    title={player.title}
                    trackCount={player.tracks.length}
                    trackName={multipleTracksDisplayed ? 'Все дорожки' : activeTrack?.name}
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
        </div>
    );
}
