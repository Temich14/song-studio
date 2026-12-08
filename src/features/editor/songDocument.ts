export const instrumentPresets = {
    guitar: { label: 'Электрогитара', program: 27, tunings: ['standard', 'dropD'] },
    acoustic: { label: 'Акустическая гитара', program: 25, tunings: ['standard', 'dropD'] },
    bass: { label: 'Бас-гитара', program: 34, tunings: ['bassStandard', 'bassDropD'] }
} as const;

export const tuningPresets = {
    standard: { label: 'Стандартный · E A D G B E', pitches: [64, 59, 55, 50, 45, 40] },
    dropD: { label: 'Drop D · D A D G B E', pitches: [64, 59, 55, 50, 45, 38] },
    bassStandard: { label: 'Стандартный · E A D G', pitches: [43, 38, 33, 28] },
    bassDropD: { label: 'Drop D · D A D G', pitches: [43, 38, 33, 26] }
} as const;

export type Instrument = keyof typeof instrumentPresets;
export type Tuning = keyof typeof tuningPresets;
export interface StaffTuning {
    pitches: number[];
}
export type TuningByStaff = Record<number, StaffTuning>;
export type TrackInput = { name: string } & (
    { instrument: Instrument; tuning: Tuning } | { instrument: 'drums' }
);

export const drumSounds = [
    { articulation: 42, alternatives: [], label: 'Закрытый хай-хэт', step: -1 },
    { articulation: 46, alternatives: [], label: 'Открытый хай-хэт', step: -1 },
    { articulation: 49, alternatives: [], label: 'Крэш', step: -2 },
    { articulation: 51, alternatives: [], label: 'Райд', step: 0 },
    { articulation: 48, alternatives: [50], label: 'Высокий том', step: 2 },
    { articulation: 45, alternatives: [47], label: 'Средний том', step: 5 },
    { articulation: 43, alternatives: [41], label: 'Низкий том', step: 6 },
    { articulation: 38, alternatives: [40], label: 'Малый барабан', step: 3 },
    { articulation: 36, alternatives: [35], label: 'Бочка', step: 7 }
];

export const durations = [1, 2, 4, 8, 16, 32, 64] as const;
export const tupletRatios = [
    { label: 'Триоль 3:2', numerator: 3, denominator: 2 },
    { label: 'Квинтоль 5:4', numerator: 5, denominator: 4 }
] as const;

export const pedalPresets = {
    overdrive: { label: 'Overdrive', defaultIntensity: 0.48 },
    distortion: { label: 'Distortion', defaultIntensity: 0.58 },
    fuzz: { label: 'Fuzz', defaultIntensity: 0.62 },
    compressor: { label: 'Compressor', defaultIntensity: 0.5 },
    chorus: { label: 'Chorus', defaultIntensity: 0.38 },
    flanger: { label: 'Flanger', defaultIntensity: 0.35 },
    phaser: { label: 'Phaser', defaultIntensity: 0.36 },
    delay: { label: 'Delay', defaultIntensity: 0.32 },
    reverb: { label: 'Reverb', defaultIntensity: 0.3 },
    wah: { label: 'Wah', defaultIntensity: 0.5 }
} as const;

export type PedalType = keyof typeof pedalPresets;
export type TupletRatio = [number, number];

export interface TrackPedal {
    id: string;
    type: PedalType;
    enabled: boolean;
    intensity: number;
}

export const initialTempo = 120;
const wholeNoteTicks = 3840;

export interface Measure {
    id: string;
    numerator: number;
    denominator: number;
    ticks: number;
    pickup: boolean;
}

export type FrettedCell = { kind: 'fretted'; string: number };
export type DrumCell = { kind: 'drum'; articulation: number };
export type EditorCell = FrettedCell | DrumCell;
export interface NoteEffects {
    palmMute?: boolean;
    staccato?: boolean;
    ghost?: boolean;
    dead?: boolean;
    letRing?: boolean;
    vibrato?: 'slight' | 'wide';
    accent?: 'normal' | 'heavy' | 'tenuto';
    harmonic?: 'natural' | 'artificial' | 'pinch' | 'tap' | 'semi' | 'feedback';
    slideIn?: 'below' | 'above';
    slideOut?: 'up' | 'down';
    trill?: boolean;
}

export interface BeatEffects {
    vibrato?: 'slight' | 'wide';
    tremoloPickingMarks?: number;
    wahPedal?: 'open' | 'closed';
}
type TabNote = ((FrettedCell & { fret: number }) | DrumCell) & { locked?: boolean; effects?: NoteEffects };
export type EditorRow = { cell: EditorCell; label: string; staffStep?: number };

export interface TabEvent {
    sourceIndex?: number;
    duration: number;
    dots: number;
    tuplet?: [number, number];
    ticks: number;
    notes: TabNote[];
    beatEffects?: BeatEffects;
    lyrics?: string[];
    annotation?: string;
    locked?: boolean;
    resizeLocked?: boolean;
    keepPosition?: boolean;
}

export interface VoiceAddress {
    trackId: string;
    measureId: string;
    staff: number;
    voice: number;
}

export interface TabVoice {
    events: TabEvent[];
    isMaterialized: boolean;
    mode: 'fretted' | 'drum';
    rows: EditorRow[];
    resizeLocked: boolean;
    expectedTicks: number;
    differenceTicks: number;
}

interface VoiceEdit extends VoiceAddress {
    events: TabEvent[];
}

export type SongTrack =
    | { id: string; name: string; sourceIndex: number; tunings?: TuningByStaff; pedals?: TrackPedal[] }
    | ({ id: string; tunings?: TuningByStaff; pedals?: TrackPedal[] } & TrackInput);

export interface SongDocument {
    schemaVersion: 1;
    id: string;
    title: string;
    artist: string;
    tempo: number;
    measures: Measure[];
    tracks: SongTrack[];
    // Imported voices use source positions to retain notation outside the editor's scope.
    voiceEdits: VoiceEdit[];
}

export type EventEdit =
    | { type: 'setFret'; event: number; cell: FrettedCell; fret: number; effects?: NoteEffects }
    | { type: 'removeNote'; event: number; cell: FrettedCell }
    | { type: 'removeRest'; event: number }
    | { type: 'toggleDrum'; event: number; cell: DrumCell; effects?: NoteEffects }
    | { type: 'setEffects'; event: number; cell: EditorCell; effects: NoteEffects }
    | { type: 'setBeatEffects'; event: number; effects: Partial<BeatEffects> }
    | { type: 'setBeatText'; event: number; kind: 'lyrics' | 'annotation'; value: string; verse?: number }
    | { type: 'setDuration'; event: number; duration: number }
    | { type: 'setTuplet'; event: number; ratio?: TupletRatio };

function createId(): string {
    return crypto.randomUUID();
}

export function createMeasure(numerator = 4, denominator = 4, ticks = wholeNoteTicks * numerator / denominator, pickup = false): Measure {
    return { id: createId(), numerator, denominator, ticks, pickup };
}

export function createSongDocument(title = 'Новая песня', artist = '', tempo = initialTempo): SongDocument {
    return { schemaVersion: 1, id: createId(), title, artist, tempo, measures: [], tracks: [], voiceEdits: [] };
}

export function createStaffTuning(pitches: number[]): StaffTuning {
    if (!pitches.length || pitches.some(pitch => !Number.isInteger(pitch) || pitch < 0 || pitch > 127)) {
        throw new Error('В строе должны быть указаны ноты от MIDI 0 до 127.');
    }
    return { pitches: [...pitches] };
}

export function createTupletRatio(numerator: number, denominator: number): TupletRatio {
    const ratio = tupletRatios.find(item => item.numerator === numerator && item.denominator === denominator);
    if (!ratio) throw new Error('Этот размер группировки пока не поддерживается.');
    return [ratio.numerator, ratio.denominator];
}

export function createTrackPedal(type: PedalType): TrackPedal {
    const preset = pedalPresets[type];
    if (!preset) throw new Error('Неизвестный тип педали.');
    return { id: createId(), type, enabled: true, intensity: preset.defaultIntensity };
}

export function createImportedTrack(
    name: string, sourceIndex: number, staffTunings: Record<number, number[]> = {}
): SongTrack {
    const tunings = Object.fromEntries(Object.entries(staffTunings).map(([staff, pitches]) =>
        [staff, createStaffTuning(pitches)]));
    return { id: createId(), name, sourceIndex, tunings, pedals: [] };
}

export function createTrack(input: TrackInput): SongTrack {
    const name = input.name.trim() || (input.instrument === 'drums' ? 'Барабаны' : instrumentPresets[input.instrument].label);
    if (input.instrument === 'drums') return { ...input, id: createId(), name, pedals: [] };
    return {
        ...input,
        id: createId(),
        name,
        pedals: [],
        tunings: { 0: createStaffTuning([...tuningPresets[input.tuning].pitches]) }
    };
}

function updateTrackInSong(song: SongDocument, trackId: string, update: (track: SongTrack) => SongTrack): SongDocument {
    const index = song.tracks.findIndex(track => track.id === trackId);
    if (index < 0) return song;
    return { ...song, tracks: song.tracks.map((track, trackIndex) => trackIndex === index ? update(track) : track) };
}

export function addTrackPedal(song: SongDocument, trackId: string, type: PedalType): SongDocument {
    const pedal = createTrackPedal(type);
    return updateTrackInSong(song, trackId, track => ({ ...track, pedals: [...(track.pedals ?? []), pedal] }));
}

export function updateTrackPedal(
    song: SongDocument, trackId: string, pedalId: string, patch: Partial<Pick<TrackPedal, 'enabled' | 'intensity'>>
): SongDocument {
    if (patch.intensity !== undefined && (!Number.isFinite(patch.intensity) || patch.intensity < 0 || patch.intensity > 1)) {
        throw new Error('Интенсивность педали должна быть от 0 до 100%.');
    }
    return updateTrackInSong(song, trackId, track => ({
        ...track,
        pedals: (track.pedals ?? []).map(pedal => pedal.id === pedalId ? { ...pedal, ...patch } : pedal)
    }));
}

export function removeTrackPedal(song: SongDocument, trackId: string, pedalId: string): SongDocument {
    return updateTrackInSong(song, trackId, track => ({
        ...track,
        pedals: (track.pedals ?? []).filter(pedal => pedal.id !== pedalId)
    }));
}

export function moveTrackPedal(song: SongDocument, trackId: string, pedalId: string, offset: -1 | 1): SongDocument {
    return updateTrackInSong(song, trackId, track => {
        const pedals = [...(track.pedals ?? [])];
        const index = pedals.findIndex(pedal => pedal.id === pedalId);
        const target = index + offset;
        if (index < 0 || target < 0 || target >= pedals.length) return track;
        [pedals[index], pedals[target]] = [pedals[target], pedals[index]];
        return { ...track, pedals };
    });
}

export function updateSongTuning(
    song: SongDocument, trackId: string, staff: number, string: number, pitch: number
): SongDocument {
    if (!Number.isInteger(pitch) || pitch < 0 || pitch > 127) throw new Error('Нота должна быть в диапазоне MIDI 0–127.');
    const index = song.tracks.findIndex(track => track.id === trackId);
    const track = song.tracks[index];
    const tuning = track?.tunings?.[staff];
    if (!track || !tuning || !Number.isInteger(string) || string < 1 || string > tuning.pitches.length) {
        throw new Error('Не удалось определить струну для настройки.');
    }
    const pitches = [...tuning.pitches];
    pitches[string - 1] = pitch;
    const next = {
        ...track,
        tunings: { ...track.tunings, [staff]: createStaffTuning(pitches) }
    } as SongTrack;
    return { ...song, tracks: song.tracks.map((item, trackIndex) => trackIndex === index ? next : item) };
}

export function createRest(duration: number): TabEvent {
    return { duration, dots: 0, ticks: wholeNoteTicks / duration, notes: [] };
}

export function createRests(ticks: number, smallestDenominator = 1): TabEvent[] | undefined {
    if (!Number.isInteger(ticks) || ticks < 0 || ticks % (wholeNoteTicks / 256) !== 0) return;
    const events: TabEvent[] = [];
    for (const duration of [...durations, 128, 256].filter(value => value >= smallestDenominator)) {
        while (ticks >= wholeNoteTicks / duration) {
            const event = createRest(duration);
            events.push(event);
            ticks -= event.ticks;
        }
    }
    return events;
}

function isSameVoice(first: VoiceAddress, second: VoiceAddress): boolean {
    return first.trackId === second.trackId && first.measureId === second.measureId
        && first.staff === second.staff && first.voice === second.voice;
}

export function getVoiceEdit(song: SongDocument, address: VoiceAddress): TabEvent[] | undefined {
    return song.voiceEdits.find(edit => isSameVoice(edit, address))?.events;
}

export function updateSongVoice(song: SongDocument, address: VoiceAddress, events: TabEvent[]): SongDocument {
    return {
        ...song,
        voiceEdits: [...song.voiceEdits.filter(edit => !isSameVoice(edit, address)), { ...address, events }]
    };
}

function canConsumeRest(event: TabEvent): boolean {
    return !event.locked && !event.resizeLocked && !event.keepPosition && !event.annotation
        && !event.lyrics?.some(Boolean) && event.notes.length === 0;
}

export function isSameCell(first: EditorCell, second: EditorCell): boolean {
    if (first.kind === 'fretted') return second.kind === 'fretted' && first.string === second.string;
    return second.kind === 'drum' && first.articulation === second.articulation;
}

function resizeEvent(events: TabEvent[], index: number, duration: number): TabEvent[] {
    const event = events[index];
    if (!durations.some(value => value === duration)) throw new Error('Некорректная длительность.');
    if (event.duration === duration && event.dots === 0 && !event.tuplet) return events;
    const resized = { ...event, duration, dots: 0, tuplet: undefined, ticks: wholeNoteTicks / duration };
    let remainingTicks = resized.ticks - event.ticks;
    let next = index + 1;

    while (remainingTicks > 0) {
        const rest = events[next];
        if (!rest || !canConsumeRest(rest)) break;
        remainingTicks -= rest.ticks;
        next++;
    }

    // Keep later notes when the new duration does not fit. The voice will
    // report the overrun so the user can correct the measure explicitly.
    if (remainingTicks > 0) return [...events.slice(0, index), resized, ...events.slice(next)];

    const remainder = createRests(-remainingTicks);
    if (!remainder) throw new Error('Остаток такта нельзя записать обычными паузами.');
    return [...events.slice(0, index), resized, ...remainder, ...events.slice(next)];
}

function eventBaseTicks(event: TabEvent): number {
    const denominator = event.duration < 0 ? 1 / -event.duration : event.duration;
    const ticks = wholeNoteTicks / denominator;
    if (event.dots === 2) return ticks + Math.floor(ticks / 4) * 3;
    if (event.dots === 1) return ticks + Math.floor(ticks / 2);
    return ticks;
}

function setTupletGroup(events: TabEvent[], index: number, ratio: TupletRatio | undefined): TabEvent[] {
    const selected = events[index];
    if (!selected || selected.locked || selected.notes.some(note => note.locked)
        || (selected.resizeLocked && !selected.tuplet)) throw new Error('Эта позиция защищена от правок.');
    const targetRatio = ratio ? createTupletRatio(...ratio) : undefined;
    let groupSize = targetRatio?.[0] ?? selected.tuplet?.[0];
    if (!groupSize) throw new Error('Выбери длительность группировки.');

    if (selected.tuplet) {
        const [currentNumerator, currentDenominator] = selected.tuplet;
        if (ratio && (ratio[0] !== currentNumerator || ratio[1] !== currentDenominator)) {
            throw new Error('Сначала сними текущую группировку.');
        }
        const isSameTuplet = (event: TabEvent | undefined) => event?.tuplet?.[0] === currentNumerator
            && event.tuplet[1] === currentDenominator && event.duration === selected.duration && event.dots === selected.dots;
        let runStart = index;
        while (runStart > 0 && isSameTuplet(events[runStart - 1])) runStart--;
        const groupOffset = (index - runStart) % groupSize;
        if (groupOffset !== 0) throw new Error('Выбери первую ноту группы, чтобы снять её целиком.');
        if (!Array.from({ length: groupSize }, (_, offset) => isSameTuplet(events[index + offset])).every(Boolean)) {
            throw new Error('Группа неполная: нужны все ноты той же длительности.');
        }
        groupSize = currentNumerator;
    } else if (events.slice(index, index + groupSize).some(event => event?.tuplet)) {
        throw new Error('Сначала сними соседнюю группировку.');
    }

    const group = events.slice(index, index + groupSize);
    if (group.length !== groupSize || group.some(event => event.locked || event.notes.some(note => note.locked)
        || (event.resizeLocked && !event.tuplet) || event.duration !== selected.duration || event.dots !== selected.dots)) {
        throw new Error(`Для группы нужны ${groupSize} соседних событий одинаковой длительности.`);
    }

    const clearing = !!selected.tuplet;
    const baseTicks = eventBaseTicks(selected);
    const ratioDenominator = clearing ? selected.tuplet![1] : targetRatio![1];
    const groupedEventTicks = clearing ? baseTicks : Math.floor(baseTicks * ratioDenominator / groupSize);
    const deltaTicks = groupSize * (baseTicks - (clearing ? selected.ticks : groupedEventTicks));
    const updatedGroup = group.map(event => ({
        ...event,
        tuplet: clearing ? undefined : [...targetRatio!] as [number, number],
        ticks: clearing ? baseTicks : groupedEventTicks
    }));
    let tail = events.slice(index + groupSize);

    if (clearing && deltaTicks > 0) {
        let remainingTicks = deltaTicks;
        let consumed = 0;
        while (remainingTicks > 0 && consumed < tail.length && canConsumeRest(tail[consumed])) {
            remainingTicks -= tail[consumed].ticks;
            consumed++;
        }
        tail = [...(remainingTicks < 0 ? createRests(-remainingTicks) ?? [] : []), ...tail.slice(consumed)];
    } else if (!clearing && deltaTicks > 0) {
        const compensation = createRests(deltaTicks);
        if (!compensation) throw new Error('Для этой длительности нельзя точно подобрать компенсирующую паузу.');
        tail = [...compensation, ...tail];
    }

    return [...events.slice(0, index), ...updatedGroup, ...tail];
}

export function editTabVoice(voice: TabVoice, edit: EventEdit): TabEvent[] {
    const { events } = voice;
    if (edit.type === 'removeRest') {
        const rest = events[edit.event];
        if (!rest || rest.locked || rest.notes.length > 0) {
            throw new Error('В этой позиции нет доступной паузы.');
        }
        if (rest.annotation || rest.lyrics?.some(Boolean)) {
            throw new Error('Сначала убери текст с паузы, затем её можно удалить.');
        }
        return events.filter((_, index) => index !== edit.event);
    }
    const event = events[edit.event];
    if (!event || event.locked) throw new Error('Эта позиция защищена от правок.');
    if (edit.type === 'setDuration') {
        if (voice.resizeLocked || event.resizeLocked) throw new Error('Длительность этой позиции защищена.');
        return resizeEvent(events, edit.event, edit.duration);
    }
    if (edit.type === 'setTuplet') return setTupletGroup(events, edit.event, edit.ratio);
    if (edit.type === 'setBeatEffects') {
        return events.map((item, index) => index === edit.event
            ? { ...item, beatEffects: { ...item.beatEffects, ...edit.effects } }
            : item);
    }
    if (edit.type === 'setBeatText') {
        const value = edit.value.trim();
        const limit = edit.kind === 'lyrics' ? 160 : 500;
        if (value.length > limit) throw new Error(`Текст не должен быть длиннее ${limit} символов.`);
        if (edit.kind === 'annotation') {
            return events.map((item, index) => index === edit.event
                ? { ...item, annotation: value || undefined }
                : item);
        }
        const verse = edit.verse ?? 0;
        if (!Number.isInteger(verse) || verse < 0 || verse > 7) throw new Error('Некорректный номер куплета.');
        const lyrics = [...(event.lyrics ?? [])];
        lyrics[verse] = value;
        while (lyrics.length && !lyrics[lyrics.length - 1]) lyrics.pop();
        return events.map((item, index) => index === edit.event
            ? { ...item, lyrics: lyrics.length ? lyrics : undefined }
            : item);
    }

    if (!voice.rows.some(row => isSameCell(row.cell, edit.cell))) {
        throw new Error('Эта ячейка недоступна на дорожке.');
    }
    const previous = event.notes.find(note => isSameCell(note, edit.cell));
    if (previous?.locked) throw new Error('Эта нота связана с другой позицией.');

    let notes = event.notes;
    if (edit.type === 'setFret') {
        if (!Number.isInteger(edit.fret) || edit.fret < 0 || edit.fret > 36) {
            throw new Error('Введи целый номер лада от 0 до 36.');
        }
        if (previous?.kind === 'fretted' && previous.fret === edit.fret) return events;
        if (!previous) {
            notes = [...notes, { ...edit.cell, fret: edit.fret, effects: edit.effects }];
        } else {
            notes = notes.map(note => note === previous && note.kind === 'fretted'
                ? { ...note, fret: edit.fret, effects: { ...note.effects, ...edit.effects } } : note);
        }
    } else if (edit.type === 'setEffects') {
        if (!previous) throw new Error('Сначала поставь ноту.');
        notes = notes.map(note => note === previous ? { ...note, effects: { ...note.effects, ...edit.effects } } : note);
    } else if (edit.type === 'toggleDrum') {
        notes = previous ? notes.filter(note => !isSameCell(note, edit.cell))
            : [...notes, { ...edit.cell, effects: edit.effects }];
    } else {
        if (!previous) return events;
        notes = notes.filter(note => note !== previous);
    }

    return events.map((item, index) => index === edit.event ? { ...item, notes } : item);
}
