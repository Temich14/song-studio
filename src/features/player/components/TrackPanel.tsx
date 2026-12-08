import { useState } from 'react';
import type { Track, TrackDisplayMode } from '../types/Track';
import { ArrowDown, ArrowUp, Layers3, Plus, Power, SlidersHorizontal, Trash2 } from 'lucide-react';
import { pedalPresets, type PedalType, type SongTrack, type TrackPedal } from '../../editor/songDocument';

interface TrackPanelProps {
    hidden: boolean;
    tracks: Track[];
    songTracks: SongTrack[];
    selectedTrack: number;
    multipleTracksDisplayed: boolean;
    ready: boolean;
    onMultipleTracksDisplayedChange: (showAll: boolean) => void;
    onSelectTrack: (index: number) => void;
    onSetTrackDisplayMode: (index: number, mode: TrackDisplayMode) => void;
    onSetTrackMute: (index: number, muted: boolean) => void;
    onSetTrackSolo: (index: number, solo: boolean) => void;
    onSetTrackVolume: (index: number, volume: number) => void;
    onAddPedal: (index: number, type: PedalType) => void;
    onSetPedalEnabled: (index: number, pedalId: string, enabled: boolean) => void;
    onSetPedalIntensity: (index: number, pedalId: string, intensity: number) => void;
    onRemovePedal: (index: number, pedalId: string) => void;
    onReorderPedal: (index: number, pedalId: string, offset: -1 | 1) => void;
}



export function TrackPanel({
    hidden,
    tracks,
    songTracks,
    selectedTrack,
    multipleTracksDisplayed,
    ready,
    onMultipleTracksDisplayedChange,
    onSelectTrack,
    onSetTrackDisplayMode,
    onSetTrackMute,
    onSetTrackSolo,
    onSetTrackVolume,
    onAddPedal,
    onSetPedalEnabled,
    onSetPedalIntensity,
    onRemovePedal,
    onReorderPedal
}: TrackPanelProps) {
    const [pedalDraft, setPedalDraft] = useState<Record<number, PedalType | ''>>({});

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

            {tracks.map(track => {
                const pedals = songTracks[track.index]?.pedals ?? [];
                return (
                <div
                    key={track.id}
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
                        {track.isStringed && !track.isPercussion && (
                            <option value="tab">Табулатура (tab)</option>
                        )}
                        {track.isPercussion && track.isStringed && (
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
                    {track.isStringed && !track.isPercussion && (
                        <details className="track-pedals">
                            <summary aria-label={`Эффекты дорожки ${track.name}`}>
                                <span><SlidersHorizontal size={13} /> Педали</span>
                                <b>{pedals.length}</b>
                            </summary>
                            <div className="track-pedal-list">
                                {pedals.map((pedal, pedalIndex) => (
                                    <PedalControl key={pedal.id} pedal={pedal} index={track.index}
                                        pedalIndex={pedalIndex} count={pedals.length}
                                        onSetEnabled={onSetPedalEnabled} onSetIntensity={onSetPedalIntensity}
                                        onRemove={onRemovePedal} onMove={onReorderPedal} />
                                ))}
                                {pedals.length === 0 && <p className="track-pedal-empty">Цепочка пока пустая</p>}
                                <div className="track-pedal-add">
                                    <select aria-label={`Выбрать педаль для ${track.name}`}
                                        value={pedalDraft[track.index] ?? ''}
                                        onChange={event => setPedalDraft(current => ({
                                            ...current, [track.index]: event.target.value as PedalType | ''
                                        }))}>
                                        <option value="">Добавить эффект…</option>
                                        {Object.entries(pedalPresets).map(([type, preset]) =>
                                            <option key={type} value={type}>{preset.label}</option>)}
                                    </select>
                                    <button type="button" title="Добавить педаль" aria-label={`Добавить педаль на ${track.name}`}
                                        disabled={!pedalDraft[track.index]}
                                        onClick={() => {
                                            const type = pedalDraft[track.index];
                                            if (!type) return;
                                            onAddPedal(track.index, type);
                                            setPedalDraft(current => ({ ...current, [track.index]: '' }));
                                        }}><Plus size={14} /></button>
                                </div>
                                <p className="track-pedal-note">Настройки цепочки пока хранятся в документе; обработку звука подключим отдельно.</p>
                            </div>
                        </details>
                    )}
                </div>
                );
            })}
        </aside>
    );
}

interface PedalControlProps {
    pedal: TrackPedal;
    index: number;
    pedalIndex: number;
    count: number;
    onSetEnabled: (index: number, pedalId: string, enabled: boolean) => void;
    onSetIntensity: (index: number, pedalId: string, intensity: number) => void;
    onRemove: (index: number, pedalId: string) => void;
    onMove: (index: number, pedalId: string, offset: -1 | 1) => void;
}

function PedalControl({ pedal, index, pedalIndex, count, onSetEnabled, onSetIntensity, onRemove, onMove }: PedalControlProps) {
    const preset = pedalPresets[pedal.type];
    return (
        <div className={`track-pedal${pedal.enabled ? '' : ' bypassed'}`}>
            <header>
                <strong>{preset.label}</strong>
                <div>
                    <button type="button" className={pedal.enabled ? 'active' : ''}
                        aria-label={`${pedal.enabled ? 'Обойти' : 'Включить'} педаль ${preset.label}`}
                        aria-pressed={pedal.enabled} onClick={() => onSetEnabled(index, pedal.id, !pedal.enabled)}>
                        <Power size={12} />
                    </button>
                    <button type="button" aria-label={`Переместить ${preset.label} выше`} title="Выше"
                        disabled={pedalIndex === 0} onClick={() => onMove(index, pedal.id, -1)}><ArrowUp size={12} /></button>
                    <button type="button" aria-label={`Переместить ${preset.label} ниже`} title="Ниже"
                        disabled={pedalIndex === count - 1} onClick={() => onMove(index, pedal.id, 1)}><ArrowDown size={12} /></button>
                    <button type="button" aria-label={`Удалить педаль ${preset.label}`} title="Удалить"
                        onClick={() => onRemove(index, pedal.id)}><Trash2 size={12} /></button>
                </div>
            </header>
            <label>
                <span>{pedal.type === 'wah' ? 'Положение' : 'Интенсивность'}</span><b>{Math.round(pedal.intensity * 100)}%</b>
                <input type="range" min={0} max={1} step={0.01} value={pedal.intensity} disabled={!pedal.enabled}
                    aria-label={`Интенсивность ${preset.label}`}
                    onChange={event => onSetIntensity(index, pedal.id, Number(event.target.value))} />
            </label>
        </div>
    );
}
