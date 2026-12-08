import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { AlignLeft, Check, Minus, Music2, Plus, Trash2, X } from 'lucide-react';
import type { rendering } from '@coderline/alphatab';
import {
    durations, isSameCell, tupletRatios, type BeatEffects, type EditorCell, type EditorRow, type EventEdit, type Measure,
    type NoteEffects, type TabVoice, type TuningByStaff, type VoiceAddress
} from './songDocument';
import {
    createStaffPosition, getMeasureAddMarker, getStaffMarker, getStaffMeasureBounds, getTuningLabelMarkers, hitStaff,
    type StaffPosition, type TuningLabelMarker
} from './staffGeometry';
import { formatTuningPitch, parseTuningPitch } from './tuning';

interface EditorTrack {
    id: string;
    index: number;
    staves: number[];
    tunings?: TuningByStaff;
}

interface StaffEditorProps {
    track?: EditorTrack;
    editorEnabled: boolean;
    displayedTracks: EditorTrack[];
    measures: Measure[];
    bounds: rendering.BoundsLookup | null;
    readVoiceCount: (trackIndex: number, staff: number, measure: number) => number;
    readVoice: (address: VoiceAddress) => TabVoice | undefined;
    onEdit: (address: VoiceAddress, edit: EventEdit) => void;
    onSetTuning: (trackId: string, staff: number, string: number, pitch: number) => void;
    onAppendMeasure: () => void;
}

export interface StaffEditorParts {
    overlay?: ReactNode;
    onScoreClick?: (event: MouseEvent<HTMLDivElement>) => void;
}

interface Selection {
    trackId: string;
    position: StaffPosition;
    cell?: EditorCell;
}

interface TuningSelection {
    trackId: string;
    position: StaffPosition;
    string: number;
}

function createSelection(trackId: string, position: StaffPosition, cell?: EditorCell): Selection {
    return { trackId, position, cell };
}

function closestDrumRow(rows: EditorRow[], step: number | undefined, previous: EditorCell | undefined) {
    let best: EditorRow | undefined;
    let distance = Infinity;
    if (step === undefined) return;
    for (const row of rows) {
        if (row.staffStep === undefined) continue;
        const next = Math.abs(row.staffStep - step);
        if (next < distance || (next === distance && previous && isSameCell(previous, row.cell))) {
            distance = next;
            best = row;
        }
    }
    return best;
}

function formatTickAmount(ticks: number): string {
    const wholeNoteTicks = 3840;
    let a = Math.abs(ticks);
    let b = wholeNoteTicks;
    while (b) [a, b] = [b, a % b];
    const numerator = Math.abs(ticks) / a;
    const denominator = wholeNoteTicks / a;
    return numerator === 1 ? `1/${denominator}` : `${numerator}/${denominator}`;
}

const harmonicLabels = {
    natural: 'Натуральный',
    artificial: 'Искусственный',
    pinch: 'Пинч',
    tap: 'Тэп',
    semi: 'Полуфлажолет',
    feedback: 'Feedback'
} as const;

export function useStaffEditor({
    track, editorEnabled, displayedTracks, measures, bounds, readVoiceCount, readVoice, onEdit, onSetTuning, onAppendMeasure
}: StaffEditorProps): StaffEditorParts {
    const [selection, setSelection] = useState<Selection>();
    const [error, setError] = useState('');
    const [fretOpen, setFretOpen] = useState(false);
    const [draftFret, setDraftFret] = useState<string | null>(null);
    const [draftEffects, setDraftEffects] = useState<NoteEffects>({});
    const [menuSide, setMenuSide] = useState<'left' | 'right'>('right');
    const [textKind, setTextKind] = useState<'lyrics' | 'annotation'>();
    const [textDraft, setTextDraft] = useState('');
    const [tuningSelection, setTuningSelection] = useState<TuningSelection>();
    const [tuningDraft, setTuningDraft] = useState('');
    const fretInput = useRef<HTMLInputElement>(null);
    const tuningInput = useRef<HTMLInputElement>(null);
    const markerRef = useRef<HTMLDivElement>(null);
    const fretCommitTimer = useRef<number | undefined>(undefined);
    const draftEffectsRef = useRef(draftEffects);
    draftEffectsRef.current = draftEffects;
    const focusRequested = useRef(false);
    const tuningFocusRequested = useRef(false);
    const scrollRequested = useRef(false);
    const selected = selection?.trackId === track?.id ? selection : undefined;
    const position = selected?.position ?? createStaffPosition(0, track?.staves[0] ?? 0);

    function getAddress(at: StaffPosition): VoiceAddress | undefined {
        const measure = measures[at.measure];
        if (track && measure) return { trackId: track.id, measureId: measure.id, staff: at.staff, voice: at.voice };
    }

    const address = getAddress(position);
    const voice = address && readVoice(address);
    const rows = voice?.rows ?? [];
    const rowIndex = rows.findIndex(row => selected?.cell && isSameCell(row.cell, selected.cell));
    const row = rows[Math.max(0, rowIndex)];
    const current = voice?.events[position.event];
    const note = current?.notes.find(note => row && isSameCell(row.cell, note));
    const canEdit = !!selected && !!current && !current.locked && !note?.locked;
    const canResize = !!selected && !!current && !current.locked && !current.resizeLocked && !voice?.resizeLocked;
    const canRemovePause = canEdit && current?.notes.length === 0 && !current.annotation && !current.lyrics?.some(Boolean);
    const isDrum = voice?.mode === 'drum';
    const activeEffects = note?.effects ?? draftEffects;
    const activeBeatEffects = current?.beatEffects ?? {};
    const marker = selected && bounds && track && row && getStaffMarker(bounds, track.index, position, row);
    const measureAddMarker = bounds && track && measures.length
        ? getMeasureAddMarker(bounds, track.index, createStaffPosition(measures.length - 1, position.staff))
        : undefined;
    const measureBounds = selected && bounds && track && voice?.differenceTicks
        ? getStaffMeasureBounds(bounds, track.index, position) : undefined;
    const tuningMarkers = bounds && track
        ? getTuningLabelMarkers(bounds, track.index, track.staves, track.tunings) : [];
    const selectedTuning = tuningSelection?.trackId === track?.id ? tuningSelection : undefined;
    const tuningMarker = selectedTuning && tuningMarkers.find(item =>
        item.position.measure === selectedTuning.position.measure
        && item.position.staff === selectedTuning.position.staff && item.string === selectedTuning.string);
    const fretted = row?.cell.kind === 'fretted' ? row.cell : undefined;
    const drum = row?.cell.kind === 'drum' ? row.cell : undefined;
    const fret = note?.kind === 'fretted' ? note.fret : undefined;
    const lookup = bounds;
    const lyricMarkers = lookup ? displayedTracks.flatMap(displayedTrack => measures.flatMap((measure, measureIndex) =>
        displayedTrack.staves.flatMap(staff => Array.from(
            { length: readVoiceCount(displayedTrack.index, staff, measureIndex) },
            (_, voiceIndex) => {
                const address = { trackId: displayedTrack.id, measureId: measure.id, staff, voice: voiceIndex };
                const voice = readVoice(address);
                const projectedForEditor = editorEnabled && !!voice?.events.some(event => event.sourceIndex === undefined);
                if (!voice || (!voice.isMaterialized && !projectedForEditor)) return [];
                const anchorRow = voice.mode === 'fretted'
                    ? [...voice.rows].reverse().find(item => item.cell.kind === 'fretted')
                    : voice.rows.reduce<EditorRow | undefined>((lowest, item) => {
                        if (item.staffStep === undefined) return lowest;
                        return !lowest || lowest.staffStep === undefined || item.staffStep > lowest.staffStep ? item : lowest;
                    }, undefined);
                if (!anchorRow) return [];
                return voice.events.flatMap((event, eventIndex) => {
                    if (!event.lyrics?.length) return [];
                    const marker = getStaffMarker(lookup, displayedTrack.index,
                        createStaffPosition(measureIndex, staff, voiceIndex, eventIndex), anchorRow);
                    if (!marker) return [];
                    return event.lyrics.flatMap((text, verseIndex) => text.trim() ? [{
                        key: `${displayedTrack.id}-${measureIndex}-${staff}-${voiceIndex}-${eventIndex}-${verseIndex}`,
                        text,
                        x: marker.x,
                        y: marker.y + 21 + verseIndex * 15
                    }] : []);
                });
            }
        ).flat())
    )) : [];
    const lyricOverlay = (
        <>
            {lyricMarkers.map(marker => (
                <span key={marker.key} className="staff-lyric-marker" style={{ left: marker.x, top: marker.y }}>
                    {marker.text}
                </span>
            ))}
        </>
    );

    useLayoutEffect(() => {
        if (!markerRef.current) return;
        const scoreWidth = markerRef.current.parentElement?.clientWidth ?? 0;
        const nextSide = markerRef.current.offsetLeft < scoreWidth * 0.52 ? 'right' : 'left';
        setMenuSide(current => current === nextSide ? current : nextSide);
        if (scrollRequested.current) {
            markerRef.current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            scrollRequested.current = false;
        }
        if (focusRequested.current) {
            fretInput.current?.focus({ preventScroll: true });
            fretInput.current?.select();
            focusRequested.current = false;
        }
        if (tuningFocusRequested.current) {
            tuningInput.current?.focus({ preventScroll: true });
            tuningInput.current?.select();
            tuningFocusRequested.current = false;
        }
    });

    useEffect(() => () => {
        if (fretCommitTimer.current !== undefined) window.clearTimeout(fretCommitTimer.current);
    }, [track?.id]);

    function select(at: StaffPosition, cell = row?.cell, scroll = false) {
        if (!track) return;
        if (fretCommitTimer.current !== undefined) window.clearTimeout(fretCommitTimer.current);
        fretCommitTimer.current = undefined;
        setTuningSelection(undefined);
        scrollRequested.current = scroll;
        setSelection(createSelection(track.id, at, cell));
        focusRequested.current = cell?.kind === 'fretted';
        setFretOpen(cell?.kind === 'fretted');
        setDraftFret(null);
        setDraftEffects({});
        setTextKind(undefined);
        setError('');
    }

    function clickStaff(event: MouseEvent<HTMLDivElement>) {
        if (!track || !bounds || event.button !== 0) return;
        const surface = event.currentTarget.getBoundingClientRect();
        const hit = hitStaff(bounds, track.index, event.clientX - surface.left, event.clientY - surface.top, position.voice);
        if (!hit) return;
        const address = getAddress(hit.position);
        const picked = address && readVoice(address);
        if (!picked?.events[hit.position.event]) return;

        const row = picked.mode === 'fretted'
            ? picked.rows.find(({ cell }) => cell.kind === 'fretted' && cell.string === hit.string)
            : picked.rows.find(({ cell }) => cell.kind === 'drum' && cell.articulation === hit.articulation)
                ?? closestDrumRow(picked.rows, hit.drumStep, selected?.cell);
        if (!row) return;
        focusRequested.current = row.cell.kind === 'fretted';
        select(hit.position, row.cell);
    }

    function openTuning(marker: TuningLabelMarker) {
        if (!track) return;
        if (fretCommitTimer.current !== undefined) window.clearTimeout(fretCommitTimer.current);
        fretCommitTimer.current = undefined;
        setSelection(undefined);
        setFretOpen(false);
        setTuningSelection({ trackId: track.id, position: marker.position, string: marker.string });
        setTuningDraft(formatTuningPitch(marker.pitch));
        setError('');
        tuningFocusRequested.current = true;
    }

    function run(action: () => void): boolean {
        try {
            action();
            setError('');
            return true;
        } catch (problem) {
            setError(problem instanceof Error ? problem.message : String(problem));
            return false;
        }
    }

    function edit(command: EventEdit): boolean {
        return address ? run(() => onEdit(address, command)) : false;
    }

    function changeEffects(patch: NoteEffects) {
        if (!row) return;
        if (note) edit({ type: 'setEffects', event: position.event, cell: row.cell, effects: patch });
        else setDraftEffects(current => ({ ...current, ...patch }));
    }

    function toggleEffect(key: keyof NoteEffects) {
        if (!row || !canEdit) return;
        const currentEffects = note?.effects ?? draftEffects;
        const active = !!currentEffects[key];
        const patch = key === 'accent'
            ? { accent: active ? undefined : 'normal' }
            : key === 'vibrato'
                ? { vibrato: active ? undefined : 'slight' }
                : key === 'harmonic'
                    ? { harmonic: active ? undefined : 'natural' }
                    : key === 'slideIn'
                        ? { slideIn: active ? undefined : 'below' }
                        : key === 'slideOut'
                            ? { slideOut: active ? undefined : 'up' }
                : { [key]: !active };
        changeEffects(patch as NoteEffects);
    }

    function cycleTechnique(key: 'harmonic' | 'slideIn' | 'slideOut', choices: readonly string[]) {
        if (!row || !canEdit) return;
        const currentEffects = note?.effects ?? draftEffects;
        const currentValue = currentEffects[key];
        const index = choices.indexOf(String(currentValue));
        const value = index < 0 ? choices[0] : index === choices.length - 1 ? undefined : choices[index + 1];
        changeEffects({ [key]: value } as NoteEffects);
    }

    function setBeatEffect(patch: Partial<BeatEffects>) {
        if (!canEdit) return;
        edit({ type: 'setBeatEffects', event: position.event, effects: patch });
    }

    function toggleTremoloPicking(marks: number) {
        setBeatEffect({ tremoloPickingMarks: activeBeatEffects.tremoloPickingMarks === marks ? undefined : marks });
    }

    function commitFret(value: string) {
        if (!address || !fretted || value.trim() === '') return;
        if (fretCommitTimer.current !== undefined) window.clearTimeout(fretCommitTimer.current);
        fretCommitTimer.current = undefined;
        const fret = Number(value);
        if (!Number.isInteger(fret) || fret < 0 || fret > 36) {
            setError('Введи целый номер лада от 0 до 36.');
            return;
        }
        if (run(() => onEdit(address, {
            type: 'setFret', event: position.event, cell: fretted, fret, effects: draftEffectsRef.current
        }))) {
            setDraftFret(null);
            setDraftEffects({});
            setFretOpen(true);
            focusRequested.current = true;
        }
    }

    function submitFret(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const value = new FormData(event.currentTarget).get('fret');
        if (typeof value === 'string') commitFret(value);
    }

    function openText(kind: 'lyrics' | 'annotation') {
        setTextKind(kind);
        setTextDraft(kind === 'lyrics' ? current?.lyrics?.[0] ?? '' : current?.annotation ?? '');
    }

    function submitText(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!current || !textKind) return;
        if (edit({ type: 'setBeatText', event: position.event, kind: textKind, value: textDraft })) {
            setTextKind(undefined);
        }
    }

    function removePause() {
        if (!address || !voice || !current) return;
        run(() => {
            onEdit(address, { type: 'removeRest', event: position.event });
            select({ ...position, event: Math.max(0, Math.min(position.event, voice.events.length - 2)) }, row?.cell);
        });
    }

    function submitTuning(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!track || !selectedTuning) return;
        const currentPitch = track.tunings?.[selectedTuning.position.staff]?.pitches[selectedTuning.string - 1];
        if (currentPitch === undefined) return;
        run(() => {
            const pitch = parseTuningPitch(tuningDraft, currentPitch);
            onSetTuning(track.id, selectedTuning.position.staff, selectedTuning.string, pitch);
            setTuningSelection(undefined);
            setTuningDraft('');
        });
    }

    if (!track) return { overlay: lyricOverlay };

    const overlay = (
        <>
            {lyricOverlay}
            {measureAddMarker && <button type="button" className="staff-add-measure"
                style={{ left: measureAddMarker.x, top: measureAddMarker.y }}
                title="Добавить следующий такт" aria-label="Добавить следующий такт"
                onClick={event => {
                    event.stopPropagation();
                    run(() => {
                        onAppendMeasure();
                        select(createStaffPosition(measures.length, position.staff), row?.cell, true);
                    });
                }}><Plus size={16} /></button>}
            {tuningMarkers.map(item => (
                <button type="button" key={`${item.position.measure}-${item.position.staff}-${item.string}`}
                    className="staff-tuning-hit-target" style={{ left: item.x, top: item.y }}
                    title={`Изменить строй струны ${item.string}: ${formatTuningPitch(item.pitch)}`}
                    aria-label={`Изменить строй струны ${item.string}: ${formatTuningPitch(item.pitch)}`}
                    onClick={event => {
                        event.stopPropagation();
                        openTuning(item);
                    }} />
            ))}
            {tuningMarker && selectedTuning && (
                <form onSubmit={submitTuning} className="staff-tuning-entry"
                    style={{ left: tuningMarker.x, top: tuningMarker.y }}
                    onClick={event => event.stopPropagation()}>
                    <input ref={tuningInput} type="text" inputMode="text" autoComplete="off" maxLength={5}
                        aria-label={`Нота струны ${selectedTuning.string}`}
                        value={tuningDraft} onChange={event => setTuningDraft(event.target.value)}
                        onKeyDown={event => {
                            if (event.key === 'Escape') {
                                event.preventDefault();
                                setTuningSelection(undefined);
                                setTuningDraft('');
                            }
                        }} />
                    <button type="submit" aria-label="Применить строй"><Check size={12} /></button>
                    <button type="button" aria-label="Отменить настройку строя" onClick={() => {
                        setTuningSelection(undefined);
                        setTuningDraft('');
                    }}><X size={12} /></button>
                </form>
            )}
            {measureBounds && (
                <div className="staff-measure-warning" aria-hidden="true" style={{
                    left: measureBounds.x, top: measureBounds.y, width: measureBounds.width, height: measureBounds.height
                }} />
            )}
            {marker && (
                <div ref={markerRef} className="staff-note-marker" style={{ left: marker.x, top: marker.y }}
                    onClick={event => event.stopPropagation()}>
                    {fretted && fretOpen && (
                        <form onSubmit={submitFret} className="staff-fret-entry">
                            <input ref={fretInput} name="fret" type="text" inputMode="numeric" autoComplete="off" maxLength={2} required
                                aria-label={`Лад на струне ${fretted.string}`}
                                placeholder="–" value={draftFret ?? fret ?? ''} disabled={!canEdit}
                                onChange={event => {
                                    const value = event.target.value.replace(/\D/g, '').slice(0, 2);
                                    setDraftFret(value);
                                    setError('');
                                    if (fretCommitTimer.current !== undefined) window.clearTimeout(fretCommitTimer.current);
                                    if (value) fretCommitTimer.current = window.setTimeout(() => commitFret(value), 650);
                                }}
                                onKeyDown={event => {
                                    if (event.key === 'Enter') {
                                        event.preventDefault();
                                        commitFret(draftFret ?? String(fret ?? ''));
                                    }
                                    if (event.key === 'Escape') {
                                        event.preventDefault();
                                        if (fretCommitTimer.current !== undefined) window.clearTimeout(fretCommitTimer.current);
                                        fretCommitTimer.current = undefined;
                                        setDraftFret(null);
                                        setFretOpen(false);
                                    }
                                }} />
                            <button type="submit" aria-label="Вписать лад" disabled={!canEdit}><Check size={14} /></button>
                        </form>
                    )}
                    {fretted && !fretOpen && (
                        <button type="button" className="staff-note-outline" aria-label={`Изменить лад на струне ${fretted.string}`}
                            onClick={() => {
                                focusRequested.current = true;
                                setFretOpen(true);
                            }}>{fret ?? ' '}</button>
                    )}
                    {selected && row && (
                        <aside className={`staff-context-menu staff-context-menu-${menuSide}`} aria-label="Контекстное меню ноты">
                            <div className="staff-context-heading">
                                <div>
                                    <span>НОТНАЯ ПОЗИЦИЯ</span>
                                    <strong>{isDrum ? row.label : `Струна ${fretted?.string ?? ''}`} · такт {position.measure + 1}</strong>
                                </div>
                                <button type="button" title="Закрыть редактор" aria-label="Закрыть редактор ноты" onClick={() => {
                                    if (fretCommitTimer.current !== undefined) window.clearTimeout(fretCommitTimer.current);
                                    fretCommitTimer.current = undefined;
                                    setSelection(undefined);
                                    setTextKind(undefined);
                                    setFretOpen(false);
                                }}><X size={15} /></button>
                            </div>
                            <div className="staff-context-group">
                                <span className="staff-context-label">ПОЗИЦИЯ</span>
                                <div className="staff-context-position-grid">
                                    <label>
                                        Такт
                                        <select aria-label="Такт" value={position.measure} onChange={event => {
                                            select(createStaffPosition(Number(event.target.value), position.staff), row?.cell, true);
                                        }}>
                                            {measures.map((item, index) => (
                                                <option key={item.id} value={index}>{index + 1} · {item.numerator}/{item.denominator}</option>
                                            ))}
                                        </select>
                                    </label>
                                    {track.staves.length > 1 && <label>
                                        Стан
                                        <select aria-label="Стан" value={position.staff} onChange={event => {
                                            select(createStaffPosition(position.measure, Number(event.target.value)), row?.cell, true);
                                        }}>
                                            {track.staves.map(index => <option key={index} value={index}>{index + 1}</option>)}
                                        </select>
                                    </label>}
                                    {readVoiceCount(track.index, position.staff, position.measure) > 1 && <label>
                                        Голос
                                        <select aria-label="Голос" value={position.voice} onChange={event => {
                                            select(createStaffPosition(position.measure, position.staff, Number(event.target.value)), row?.cell, true);
                                        }}>
                                            {Array.from({ length: readVoiceCount(track.index, position.staff, position.measure) }, (_, index) => (
                                                <option key={index} value={index}>{index + 1}</option>
                                            ))}
                                        </select>
                                    </label>}
                                    <label>
                                        Событие
                                        <select aria-label="Позиция" value={position.event} onChange={event => {
                                            select({ ...position, event: Number(event.target.value) }, row?.cell, true);
                                        }}>
                                            {voice?.events.map((_, index) => <option key={index} value={index}>{index + 1}</option>)}
                                        </select>
                                    </label>
                                    {rows.length > 0 && <label>
                                        {isDrum ? 'Удар' : 'Струна'}
                                        <select aria-label={isDrum ? 'Удар' : 'Струна'} value={Math.max(0, rowIndex)} onChange={event => {
                                            select(position, rows[Number(event.target.value)].cell, true);
                                        }}>
                                            {rows.map((item, index) => <option key={index} value={index}>{item.label}</option>)}
                                        </select>
                                    </label>}
                                </div>
                                {!!voice?.differenceTicks && <p className="staff-context-warning" role="status" aria-live="polite">
                                    {voice.differenceTicks > 0
                                        ? `Такт переполнен на ${formatTickAmount(voice.differenceTicks)}`
                                        : `В такте не хватает ${formatTickAmount(voice.differenceTicks)}`}
                                </p>}
                            </div>
                            <div className="staff-context-group">
                                <span className="staff-context-label">ДЛИТЕЛЬНОСТЬ</span>
                                <div className="staff-duration-grid">
                                    {durations.map(value => (
                                        <button type="button" key={value} aria-label={`Длительность 1/${value}`}
                                            aria-pressed={current?.duration === value && current.dots === 0 && !current.tuplet}
                                            disabled={!canResize}
                                            onClick={() => edit({ type: 'setDuration', event: position.event, duration: value })}>
                                            <span>{`1/${value}`}</span>
                                            <i aria-hidden="true">{value <= 4 ? '●' : value <= 16 ? '◉' : '⠿'}</i>
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="staff-context-group">
                                <span className="staff-context-label">ПАУЗА И НОТА</span>
                                <div className="staff-context-actions">
                                    {current?.notes.length === 0 ? (
                                        <button type="button" disabled={!canRemovePause} onClick={removePause}>
                                            <Trash2 size={14} /> Убрать паузу
                                        </button>
                                    ) : note && (
                                        <button type="button" disabled={!canEdit} onClick={() => {
                                            if (fretted) edit({ type: 'removeNote', event: position.event, cell: fretted });
                                            else if (drum) edit({ type: 'toggleDrum', event: position.event, cell: drum });
                                        }}>
                                            <Minus size={14} /> {current?.notes.length === 1 ? 'Сделать паузой' : 'Убрать ноту из аккорда'}
                                        </button>
                                    )}
                                    {drum && !note && (
                                        <button type="button" disabled={!canEdit}
                                            onClick={() => edit({ type: 'toggleDrum', event: position.event, cell: drum, effects: draftEffects })}>
                                            <Plus size={14} /> Поставить удар
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div className="staff-context-group">
                                <span className="staff-context-label">ЭФФЕКТЫ</span>
                                <div className="staff-effect-grid">
                                    <button type="button" aria-pressed={!!activeEffects.accent} disabled={!canEdit}
                                        onClick={() => toggleEffect('accent')}>Акцент</button>
                                    <button type="button" aria-pressed={!!activeEffects.staccato} disabled={!canEdit}
                                        onClick={() => toggleEffect('staccato')}>Стаккато</button>
                                    {!isDrum && <>
                                        <button type="button" aria-pressed={!!activeEffects.palmMute} disabled={!canEdit}
                                            onClick={() => toggleEffect('palmMute')}>Palm mute</button>
                                        <button type="button" aria-pressed={!!activeEffects.vibrato} disabled={!canEdit}
                                            onClick={() => toggleEffect('vibrato')}>Вибрато</button>
                                        <button type="button" aria-pressed={!!activeEffects.ghost} disabled={!canEdit}
                                            onClick={() => toggleEffect('ghost')}>Ghost</button>
                                        <button type="button" aria-pressed={!!activeEffects.dead} disabled={!canEdit}
                                            onClick={() => toggleEffect('dead')}>Dead note</button>
                                        <button type="button" aria-pressed={!!activeEffects.letRing} disabled={!canEdit}
                                            onClick={() => toggleEffect('letRing')}>Let ring</button>
                                        <button type="button" aria-pressed={!!activeEffects.harmonic} disabled={!canEdit}
                                            title={activeEffects.harmonic ? `Флажолет: ${harmonicLabels[activeEffects.harmonic]}` : 'Выбрать тип флажолета'}
                                            onClick={() => cycleTechnique('harmonic', ['natural', 'artificial', 'pinch', 'tap', 'semi', 'feedback'])}>
                                            {activeEffects.harmonic ? `Флажолет · ${harmonicLabels[activeEffects.harmonic]}` : 'Флажолет'}
                                        </button>
                                        <button type="button" aria-pressed={!!activeEffects.slideIn} disabled={!canEdit}
                                            onClick={() => cycleTechnique('slideIn', ['below', 'above'])}>
                                            {activeEffects.slideIn === 'above' ? 'Slide in ↑' : 'Slide in ↓'}
                                        </button>
                                        <button type="button" aria-pressed={!!activeEffects.slideOut} disabled={!canEdit}
                                            onClick={() => cycleTechnique('slideOut', ['up', 'down'])}>
                                            {activeEffects.slideOut === 'down' ? 'Slide out ↓' : 'Slide out ↑'}
                                        </button>
                                        <button type="button" aria-pressed={!!activeEffects.trill} disabled={!canEdit}
                                            onClick={() => toggleEffect('trill')}>Трель</button>
                                    </>}
                                </div>
                            </div>
                            {!isDrum && <div className="staff-context-group">
                                <span className="staff-context-label">РИТМИЧЕСКАЯ ГРУППА</span>
                                <div className="staff-effect-grid staff-tuplet-grid">
                                    {tupletRatios.map(ratio => {
                                        const active = !!current?.tuplet && current.tuplet[0] === ratio.numerator
                                            && current.tuplet[1] === ratio.denominator;
                                        return <button type="button" key={`${ratio.numerator}:${ratio.denominator}`}
                                            aria-pressed={active} disabled={!canEdit}
                                            onClick={() => edit({ type: 'setTuplet', event: position.event,
                                                ratio: active ? undefined : [ratio.numerator, ratio.denominator] })}>
                                            {ratio.label}
                                        </button>;
                                    })}
                                    {current?.tuplet && !tupletRatios.some(ratio =>
                                        ratio.numerator === current.tuplet?.[0] && ratio.denominator === current.tuplet?.[1]
                                    ) && <button type="button" disabled={!canEdit}
                                        onClick={() => edit({ type: 'setTuplet', event: position.event })}>
                                        Снять {current.tuplet[0]}:{current.tuplet[1]}
                                    </button>}
                                </div>
                                <small className="staff-context-hint">Группа начинается с выбранной позиции и занимает столько нот, сколько указано в отношении.</small>
                            </div>}
                            <div className="staff-context-group">
                                <span className="staff-context-label">АРТИКУЛЯЦИЯ ДОЛИ</span>
                                <div className="staff-effect-grid">
                                    <button type="button" aria-pressed={activeBeatEffects.tremoloPickingMarks === 1} disabled={!canEdit}
                                        title="Один штрих" onClick={() => toggleTremoloPicking(1)}>Тремоло · 1 штрих</button>
                                    <button type="button" aria-pressed={activeBeatEffects.tremoloPickingMarks === 2} disabled={!canEdit}
                                        title="Два штриха" onClick={() => toggleTremoloPicking(2)}>Тремоло · 2 штриха</button>
                                    <button type="button" aria-pressed={activeBeatEffects.tremoloPickingMarks === 3} disabled={!canEdit}
                                        title="Три штриха" onClick={() => toggleTremoloPicking(3)}>Тремоло · 3 штриха</button>
                                    <button type="button" aria-pressed={activeBeatEffects.vibrato === 'slight'} disabled={!canEdit}
                                        onClick={() => setBeatEffect({ vibrato: activeBeatEffects.vibrato === 'slight' ? undefined : 'slight' })}>Вибрато доли</button>
                                    {!isDrum && <>
                                        <button type="button" aria-pressed={activeBeatEffects.wahPedal === 'open'} disabled={!canEdit}
                                            onClick={() => setBeatEffect({ wahPedal: activeBeatEffects.wahPedal === 'open' ? undefined : 'open' })}>Wah open</button>
                                        <button type="button" aria-pressed={activeBeatEffects.wahPedal === 'closed'} disabled={!canEdit}
                                            onClick={() => setBeatEffect({ wahPedal: activeBeatEffects.wahPedal === 'closed' ? undefined : 'closed' })}>Wah close</button>
                                    </>}
                                </div>
                            </div>
                            <div className="staff-context-group">
                                <span className="staff-context-label">ТЕКСТ</span>
                                <div className="staff-context-actions">
                                    <button type="button" disabled={!canEdit} onClick={() => openText('lyrics')}>
                                        <Music2 size={14} /> Текст песни
                                    </button>
                                    <button type="button" disabled={!canEdit} onClick={() => openText('annotation')}>
                                        <AlignLeft size={14} /> Аннотация
                                    </button>
                                </div>
                                {textKind && (
                                    <form className="staff-context-text" onSubmit={submitText}>
                                        <label htmlFor="staff-beat-text">
                                            {textKind === 'lyrics' ? 'Слог песни' : 'Текст над нотой'}
                                        </label>
                                        <textarea id="staff-beat-text" autoFocus maxLength={textKind === 'lyrics' ? 160 : 500}
                                            rows={2} value={textDraft} onChange={event => setTextDraft(event.target.value)}
                                            placeholder={textKind === 'lyrics' ? 'Слог для этой позиции' : 'Аннотация к позиции'} />
                                        <div>
                                            <button type="button" onClick={() => setTextKind(undefined)}>Отмена</button>
                                            <button type="submit"><Check size={13} /> Применить</button>
                                        </div>
                                    </form>
                                )}
                            </div>
                            {!canEdit && current && <p className="staff-context-warning">Позиция защищена исходной нотацией.</p>}
                            {error && <p className="staff-context-error" role="alert">{error}</p>}
                        </aside>
                    )}
                    {drum && (
                        <button type="button" className="staff-drum-entry" title={row.label} disabled={!canEdit}
                            aria-label={`${note ? 'Убрать' : 'Поставить'} удар: ${row.label}`}
                            onClick={() => edit({ type: 'toggleDrum', event: position.event, cell: drum, effects: draftEffects })}>
                            {note ? <Minus size={15} /> : <Plus size={15} />}
                        </button>
                    )}
                </div>
            )}
        </>
    );
    return { overlay, onScoreClick: clickStaff };
}
