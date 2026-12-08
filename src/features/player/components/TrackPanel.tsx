import type { Track, TrackDisplayMode } from '../types/Track';
import { Layers3, SlidersHorizontal } from 'lucide-react';

interface TrackPanelProps {
    hidden: boolean;
    tracks: Track[];
    selectedTrack: number;
    multipleTracksDisplayed: boolean;
    ready: boolean;
    onMultipleTracksDisplayedChange: (showAll: boolean) => void;
    onSelectTrack: (index: number) => void;
    onSetTrackDisplayMode: (index: number, mode: TrackDisplayMode) => void;
    onSetTrackMute: (index: number, muted: boolean) => void;
    onSetTrackSolo: (index: number, solo: boolean) => void;
    onSetTrackVolume: (index: number, volume: number) => void;
}



export function TrackPanel({
    hidden,
    tracks,
    selectedTrack,
    multipleTracksDisplayed,
    ready,
    onMultipleTracksDisplayedChange,
    onSelectTrack,
    onSetTrackDisplayMode,
    onSetTrackMute,
    onSetTrackSolo,
    onSetTrackVolume
}: TrackPanelProps) {
    return (
        <aside className="track-panel" id="studio-tracks" hidden={hidden} aria-label="Дорожки">
            <header className="track-panel-heading">
                <h2><SlidersHorizontal size={15} /> Дорожки</h2>
                {tracks.length > 0 && <span aria-label={`Дорожек: ${tracks.length}`}>{tracks.length}</span>}
            </header>

            <button
                className={`track-mode${multipleTracksDisplayed ? ' active' : ''}`}
                disabled={tracks.length === 0}
                aria-pressed={multipleTracksDisplayed}
                onClick={() =>
                    onMultipleTracksDisplayedChange(!multipleTracksDisplayed)
                }
            >
                <Layers3 size={15} /> Все дорожки
            </button>

            {tracks.map(track => (
                <div
                    key={track.index}
                    className={
                        !multipleTracksDisplayed && selectedTrack === track.index
                            ? 'track selected'
                            : 'track'
                    }
                >
                    <button
                        className="track-name"
                        aria-pressed={!multipleTracksDisplayed && selectedTrack === track.index}
                        title={track.name}
                        onClick={() => onSelectTrack(track.index)}
                    >
                        <span className="track-index" aria-hidden="true">{String(track.index + 1).padStart(2, '0')}</span>
                        <span className="track-title">{track.name}</span>
                    </button>

                    <select
                        className="track-view"
                        value={track.displayMode}
                        aria-label={`Вид отображения для ${track.name}`}
                        onChange={event =>
                            onSetTrackDisplayMode(
                                track.index,
                                event.target.value as TrackDisplayMode
                            )
                        }
                    >
                        <option value="score">Партитура (score)</option>
                        {track.isStringed && (
                            <option value="tab">Табулатура (tab)</option>
                        )}
                        {track.isPercussion && (
                            <option value="drums">Барабаны (drums)</option>
                        )}
                    </select>

                    <div className="track-controls">
                        <button
                            disabled={!ready}
                            className={track.muted ? 'active' : ''}
                            onClick={() =>
                                onSetTrackMute(track.index, !track.muted)
                            }
                            aria-label={`Toggle mute for ${track.name}`}
                            aria-pressed={track.muted}
                        >
                            M
                        </button>

                        <button
                            disabled={!ready}
                            className={track.solo ? 'active' : ''}
                            onClick={() =>
                                onSetTrackSolo(track.index, !track.solo)
                            }
                            aria-label={`Toggle solo for ${track.name}`}
                            aria-pressed={track.solo}
                        >
                            S
                        </button>

                        <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={track.volume}
                            disabled={!ready}
                            aria-label={`Volume for ${track.name}`}
                            onChange={event =>
                                onSetTrackVolume(
                                    track.index,
                                    Number(event.target.value)
                                )
                            }
                        />
                    </div>
                </div>
            ))}
        </aside>
    );
}
