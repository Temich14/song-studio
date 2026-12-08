import { model, type Settings } from '@coderline/alphatab';
import {
    createImportedTrack, createMeasure, createRest, createRests, createSongDocument, getVoiceEdit,
    drumSounds, instrumentPresets, isSameCell, tuningPresets,
    type BeatEffects, type EditorRow, type Measure, type NoteEffects, type SongDocument, type SongTrack, type TabEvent, type TabVoice, type VoiceAddress
} from './songDocument';

export function importSongDocument(score: model.Score): SongDocument {
    return {
        ...createSongDocument(score.title, score.artist, score.tempo || undefined),
        measures: score.masterBars.map(bar => createMeasure(
            bar.timeSignatureNumerator, bar.timeSignatureDenominator, bar.calculateDuration(), bar.isAnacrusis
        )),
        tracks: score.tracks.map(track => createImportedTrack(track.name, track.index,
            Object.fromEntries(track.staves.flatMap((staff, index) =>
                staff.isStringed ? [[index, [...staff.tuning]]] : []))))
    };
}

export function getEditableStaves(track: SongTrack, source: model.Score | undefined): number[] {
    if (!('sourceIndex' in track)) return [0];
    return source?.tracks[track.sourceIndex]?.staves.flatMap((staff, index) =>
        staff.isStringed || staff.isPercussion ? [index] : []
    ) ?? [];
}

function isLinked(note: model.Note): boolean {
    return note.isTieOrigin || note.isTieDestination || note.isHammerPullOrigin
        || !!note.hammerPullOrigin || !!note.slideOrigin || !!note.slideTarget;
}

function readNote(note: model.Note, drum: boolean, strings: number): TabEvent['notes'][number] | undefined {
    const locked = isLinked(note);
    const effects: NoteEffects = {
        palmMute: note.isPalmMute,
        staccato: note.isStaccato,
        ghost: note.isGhost,
        dead: note.isDead,
        letRing: note.isLetRing,
        vibrato: note.vibrato === model.VibratoType.Wide ? 'wide'
            : note.vibrato === model.VibratoType.Slight ? 'slight' : undefined,
        accent: note.accentuated === model.AccentuationType.Normal ? 'normal'
            : note.accentuated === model.AccentuationType.Heavy ? 'heavy'
                : note.accentuated === model.AccentuationType.Tenuto ? 'tenuto' : undefined,
        harmonic: note.harmonicType === model.HarmonicType.Natural ? 'natural'
            : note.harmonicType === model.HarmonicType.Artificial ? 'artificial'
                : note.harmonicType === model.HarmonicType.Pinch ? 'pinch'
                    : note.harmonicType === model.HarmonicType.Tap ? 'tap'
                        : note.harmonicType === model.HarmonicType.Semi ? 'semi'
                            : note.harmonicType === model.HarmonicType.Feedback ? 'feedback' : undefined,
        slideIn: note.slideInType === model.SlideInType.IntoFromBelow ? 'below'
            : note.slideInType === model.SlideInType.IntoFromAbove ? 'above' : undefined,
        slideOut: note.slideOutType === model.SlideOutType.OutUp ? 'up'
            : note.slideOutType === model.SlideOutType.OutDown ? 'down' : undefined,
        trill: note.isTrill
    };
    if (drum) {
        return note.isPercussion ? { kind: 'drum', articulation: note.percussionArticulation, locked, effects } : undefined;
    }
    return note.isStringed
        ? { kind: 'fretted', string: strings - note.string + 1, fret: note.fret, locked, effects }
        : undefined;
}

function readBeat(beat: model.Beat, sourceIndex: number, drum: boolean, strings: number): TabEvent {
    const notes = beat.notes.map(note => readNote(note, drum, strings)).filter(note => note !== undefined);
    const locked = beat.graceType !== model.GraceType.None || beat.deadSlapped || notes.length !== beat.notes.length;
    return {
        sourceIndex,
        duration: beat.duration,
        dots: beat.dots,
        tuplet: beat.hasTuplet ? [beat.tupletNumerator, beat.tupletDenominator] : undefined,
        ticks: beat.displayDuration,
        notes,
        beatEffects: readBeatEffects(beat),
        lyrics: beat.lyrics?.length ? [...beat.lyrics] : undefined,
        annotation: beat.text ?? undefined,
        locked,
        resizeLocked: locked || beat.hasTuplet || !!beat.fermata
            || beat.overrideDisplayDuration !== undefined || notes.some(note => note.locked),
        keepPosition: !!beat.text || !!beat.lyrics?.length || !!beat.chordId || beat.automations.length > 0
    };
}

function readBeatEffects(beat: model.Beat): BeatEffects {
    return {
        vibrato: beat.vibrato === model.VibratoType.Wide ? 'wide'
            : beat.vibrato === model.VibratoType.Slight ? 'slight' : undefined,
        tremoloPickingMarks: beat.tremoloPicking?.marks,
        wahPedal: beat.wahPedal === model.WahPedal.Open ? 'open'
            : beat.wahPedal === model.WahPedal.Closed ? 'closed' : undefined
    };
}

function getDrumRows(articulations: model.InstrumentArticulation[], events: TabEvent[]): EditorRow[] {
    const rows = new Map<number, EditorRow>();
    function add(articulation: number, label: string, staffStep?: number) {
        if (!rows.has(articulation)) rows.set(articulation, { cell: { kind: 'drum', articulation }, label, staffStep });
    }
    for (const sound of drumSounds) {
        const preferred = [sound.articulation, ...sound.alternatives];
        const index = preferred.map(pitch => articulations.findIndex(item => item.outputMidiNumber === pitch))
            .find(item => item >= 0);
        if (index !== undefined || sound.articulation >= articulations.length) {
            add(index ?? sound.articulation, sound.label, index !== undefined ? articulations[index].staffLine : sound.step);
        }
    }
    articulations.forEach((item, index) => add(index, `${item.elementType || 'Удар'} · ${index + 1}`, item.staffLine));
    for (const event of events) {
        for (const note of event.notes) {
            if (note.kind !== 'drum') continue;
            const sound = drumSounds.find(item => item.articulation === note.articulation || item.alternatives.includes(note.articulation));
            const label = sound ? `${sound.label} · ${note.articulation}` : `Удар ${note.articulation}`;
            add(note.articulation, label, sound?.step);
        }
    }
    return [...rows.values()];
}

export function readTabVoice(
    song: SongDocument, source: model.Score | undefined, address: VoiceAddress
): TabVoice | undefined {
    const track = song.tracks.find(item => item.id === address.trackId);
    const measureIndex = song.measures.findIndex(item => item.id === address.measureId);
    if (!track || measureIndex < 0 || !getEditableStaves(track, source).includes(address.staff)) return;

    const measure = song.measures[measureIndex];
    const staff = 'sourceIndex' in track ? source?.tracks[track.sourceIndex]?.staves[address.staff] : undefined;
    const sourceBar = staff?.bars[measureIndex];
    if (address.voice >= (sourceBar?.voices.length || 1)) return;

    const pitches = track.tunings?.[address.staff]?.pitches
        ?? staff?.tuning ?? ('tuning' in track ? [...tuningPresets[track.tuning].pitches] : []);
    const drum = staff?.isPercussion ?? ('instrument' in track && track.instrument === 'drums');
    const beats = sourceBar?.voices[address.voice]?.beats ?? [];
    const original = beats.map((beat, index) => readBeat(beat, index, drum, pitches.length));
    const isBlank = beats.length === 0 || (beats.length === 1
        && (beats[0].isEmpty || beats[0].isFullBarRest) && !original[0].resizeLocked);
    const deadSpace = measure.ticks - original.reduce((ticks, event) => ticks + event.ticks, 0);
    const gridDenominator = Math.min(16, Math.max(measure.denominator, drum ? 8 : 4));
    const blank = isBlank ? createRests(measure.ticks, gridDenominator) : undefined;
    const trailing = !isBlank && !measure.pickup ? createRests(deadSpace) : undefined;

    if (blank?.length && original[0]) {
        blank[0].sourceIndex = 0;
        blank[0].keepPosition = original[0].keepPosition;
        blank[0].lyrics = original[0].lyrics ? [...original[0].lyrics] : undefined;
        blank[0].annotation = original[0].annotation;
    }
    const editedEvents = getVoiceEdit(song, address);
    const events = editedEvents ?? blank ?? [...original, ...(trailing ?? [])];
    const rows: EditorRow[] = drum
        ? getDrumRows(staff?.track.percussionArticulations ?? [], [...original, ...events])
        : pitches.map((pitch, index) => ({
            cell: { kind: 'fretted', string: index + 1 },
            label: `${index + 1} ${model.Tuning.getTextForTuning(pitch, false)}`
        }));
    return {
        mode: drum ? 'drum' : 'fretted',
        rows,
        events,
        isMaterialized: !!editedEvents,
        resizeLocked: measure.pickup || events.some(event => event.locked || event.ticks === 0),
        expectedTicks: measure.ticks,
        differenceTicks: events.reduce((ticks, event) => ticks + event.ticks, 0) - measure.ticks
    };
}

export function getVoiceCount(track: SongTrack, source: model.Score | undefined, staff: number, measure: number): number {
    return ('sourceIndex' in track ? source?.tracks[track.sourceIndex]?.staves[staff]?.bars[measure]?.voices.length : 0) || 1;
}

function createAlphaNote(note: TabEvent['notes'][number], strings: number, tuning?: number[]): model.Note {
    const result = new model.Note();
    let trillTarget: number | undefined;
    if (note.kind === 'drum') {
        result.percussionArticulation = note.articulation;
    } else {
        result.string = strings - note.string + 1;
        result.fret = note.fret;
        const openPitch = tuning?.[note.string - 1];
        if (openPitch !== undefined) trillTarget = openPitch + note.fret + 1;
    }
    applyNoteEffects(result, note.effects, trillTarget);
    return result;
}

function applyNoteEffects(note: model.Note, effects: NoteEffects | undefined, trillTarget?: number) {
    if (!effects) return;
    note.isPalmMute = !!effects.palmMute;
    note.isStaccato = !!effects.staccato;
    note.isGhost = !!effects.ghost;
    note.isDead = !!effects.dead;
    note.isLetRing = !!effects.letRing;
    note.vibrato = effects.vibrato === 'wide' ? model.VibratoType.Wide
        : effects.vibrato === 'slight' ? model.VibratoType.Slight : model.VibratoType.None;
    const accents = { normal: model.AccentuationType.Normal, heavy: model.AccentuationType.Heavy, tenuto: model.AccentuationType.Tenuto };
    note.accentuated = effects.accent ? accents[effects.accent] : model.AccentuationType.None;
    const harmonics = {
        natural: model.HarmonicType.Natural,
        artificial: model.HarmonicType.Artificial,
        pinch: model.HarmonicType.Pinch,
        tap: model.HarmonicType.Tap,
        semi: model.HarmonicType.Semi,
        feedback: model.HarmonicType.Feedback
    };
    note.harmonicType = effects.harmonic ? harmonics[effects.harmonic] : model.HarmonicType.None;
    note.slideInType = effects.slideIn === 'below' ? model.SlideInType.IntoFromBelow
        : effects.slideIn === 'above' ? model.SlideInType.IntoFromAbove : model.SlideInType.None;
    note.slideOutType = effects.slideOut === 'up' ? model.SlideOutType.OutUp
        : effects.slideOut === 'down' ? model.SlideOutType.OutDown : model.SlideOutType.None;
    note.trillValue = effects.trill ? (trillTarget ?? note.realValue + 1) : -1;
    if (effects.trill) note.trillSpeed = model.Duration.ThirtySecond;
}

function materializeBeat(
    event: TabEvent, beat: model.Beat | undefined, strings: number, drum = false,
    drumLines?: Map<number, number>, tuning?: number[]
): model.Beat {
    beat ??= new model.Beat();
    // Lyrics are drawn in the tablature overlay so each syllable sits beneath its beat.
    beat.lyrics = null;
    if (event.locked) return beat;
    beat.isEmpty = false;
    beat.duration = event.duration;
    beat.dots = event.dots;
    beat.tupletNumerator = event.tuplet?.[0] ?? -1;
    beat.tupletDenominator = event.tuplet?.[1] ?? -1;
    beat.text = event.annotation || null;
    const beatEffects = event.beatEffects;
    beat.vibrato = beatEffects?.vibrato === 'wide' ? model.VibratoType.Wide
        : beatEffects?.vibrato === 'slight' ? model.VibratoType.Slight : model.VibratoType.None;
    beat.wahPedal = beatEffects?.wahPedal === 'open' ? model.WahPedal.Open
        : beatEffects?.wahPedal === 'closed' ? model.WahPedal.Closed : model.WahPedal.None;
    if (beatEffects?.tremoloPickingMarks) {
        const tremolo = new model.TremoloPickingEffect();
        tremolo.marks = beatEffects.tremoloPickingMarks;
        beat.tremoloPicking = tremolo;
    } else beat.tremoloPicking = undefined;

    const originals = [...beat.notes];
    const placed = new Set(beat.notes.map(note => note.string));
    for (const note of event.notes) {
        const index = originals.findIndex(candidate => {
            const cell = readNote(candidate, drum, strings);
            return cell && isSameCell(cell, note);
        });
        if (index < 0) {
            const result = createAlphaNote(note, strings, tuning);
            if (note.kind === 'drum' && strings > 0) {
                const preferred = drumLines?.get(note.articulation) ?? strings;
                const nearestFree = Array.from({ length: strings }, (_, index) => index + 1)
                    .sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred))
                    .find(line => !placed.has(line));
                result.string = nearestFree ?? preferred;
                placed.add(result.string);
            }
            beat.addNote(result);
        } else {
            const [original] = originals.splice(index, 1);
            if (note.kind === 'fretted') original.fret = note.fret;
            const openPitch = note.kind === 'fretted' ? tuning?.[note.string - 1] : undefined;
            applyNoteEffects(original, note.effects,
                openPitch !== undefined && note.kind === 'fretted' ? openPitch + note.fret + 1 : undefined);
        }
    }
    for (const original of originals) beat.removeNote(original);
    return beat;
}

function getDrumLines(staff: model.Staff): Map<number, number> {
    const lines = new Map<number, number>();
    for (const bar of staff.bars) {
        for (const voice of bar.voices) {
            for (const beat of voice.beats) {
                for (const note of beat.notes) {
                    if (note.isPercussion && note.string >= 1 && note.string <= staff.tuning.length) {
                        lines.set(note.percussionArticulation, note.string);
                    }
                }
            }
        }
    }
    return lines;
}

function createAlphaBar(measure: Measure, previous: model.Bar | undefined, voiceCount: number, drum: boolean): model.Bar {
    const bar = new model.Bar();
    if (drum) bar.clef = model.Clef.Neutral;
    if (previous) {
        bar.clef = previous.clef;
        bar.keySignature = previous.keySignature;
        bar.keySignatureType = previous.keySignatureType;
    }
    for (let index = 0; index < voiceCount; index++) {
        const voice = new model.Voice();
        const beat = materializeBeat(createRest(1), undefined, 0);
        beat.isEmpty = index > 0 || measure.pickup;
        voice.addBeat(beat);
        bar.addVoice(voice);
    }
    return bar;
}

function appendAlphaTrack(score: model.Score, track: Extract<SongTrack, { instrument: string }>): void {
    const usedChannels = new Set(score.tracks.flatMap(item =>
        [item.playbackInfo.primaryChannel, item.playbackInfo.secondaryChannel]));
    const available: number[] = [];
    for (let channel = 0; available.length < 2; channel++) {
        if (channel % 16 !== 9 && !usedChannels.has(channel)) available.push(channel);
    }

    const result = new model.Track();
    result.name = track.name;
    result.shortName = track.name;
    result.ensureStaveCount(1);
    const staff = result.staves[0];
    if (track.instrument === 'drums') {
        result.playbackInfo.primaryChannel = 9;
        result.playbackInfo.secondaryChannel = 9;
        staff.isPercussion = true;
        staff.showStandardNotation = true;
        staff.showTablature = false;
    } else {
        result.playbackInfo.program = instrumentPresets[track.instrument].program;
        result.playbackInfo.primaryChannel = available[0];
        result.playbackInfo.secondaryChannel = available[1];
        const tuning = tuningPresets[track.tuning];
        staff.stringTuning = new model.Tuning(tuning.label.split(' · ')[0], [...tuning.pitches]);
        staff.showTablature = true;
        staff.showStandardNotation = false;
    }
    score.addTrack(result);
}

export function renderableScore(
    song: SongDocument, source: model.Score | undefined, settings: Settings,
    editor?: { trackIndex: number; original?: model.Score }
): model.Score {
    const score = source ?? new model.Score();
    score.title = song.title;
    score.artist = song.artist;
    const firstNewMeasure = score.masterBars.length;
    song.measures.slice(firstNewMeasure).forEach(measure => {
        const bar = new model.MasterBar();
        bar.timeSignatureNumerator = measure.numerator;
        bar.timeSignatureDenominator = measure.denominator;
        score.addMasterBar(bar);
    });
    if (firstNewMeasure === 0 && score.masterBars[0]) {
        score.masterBars[0].tempoAutomations.push(model.Automation.buildTempoAutomation(false, 0, song.tempo, 2));
    }

    for (const track of song.tracks) {
        if ('instrument' in track) appendAlphaTrack(score, track);
    }
    for (const track of score.tracks) {
        for (const staff of track.staves) {
            const voiceCount = Math.max(1, ...staff.bars.map(bar => bar.voices.length));
            const previous = staff.bars.at(-1);
            for (const measure of song.measures.slice(staff.bars.length)) {
                staff.addBar(createAlphaBar(measure, previous, voiceCount, staff.isPercussion));
            }
        }
    }

    song.tracks.forEach((track, trackIndex) => {
        for (const [staffIndex, tuning] of Object.entries(track.tunings ?? {})) {
            const staff = score.tracks[trackIndex]?.staves[Number(staffIndex)];
            if (!staff?.isStringed) continue;
            staff.stringTuning = model.Tuning.findTuning(tuning.pitches)
                ?? new model.Tuning('Custom', [...tuning.pitches]);
        }
    });

    const trackIndexes = new Map(song.tracks.map((track, index) => [track.id, index]));
    const measureIndexes = new Map(song.measures.map((measure, index) => [measure.id, index]));
    const drumLines = new Map<model.Staff, Map<number, number>>();
    const edits = [...song.voiceEdits];
    if (editor) {
        const track = song.tracks[editor.trackIndex];
        const trackModel = score.tracks[editor.trackIndex];
        if (track && trackModel) {
            for (const staffIndex of getEditableStaves(track, editor.original)) {
                const staff = trackModel.staves[staffIndex];
                staff.showTablature = !staff.isPercussion;
                staff.showStandardNotation = staff.isPercussion;
                staff.showSlash = false;
                staff.showNumbered = false;
                for (const bar of staff.bars) {
                    for (const voice of bar.voices) {
                        if (voice.index > 0 && voice.isEmpty) continue;
                        const address = { trackId: track.id, measureId: song.measures[bar.index].id, staff: staffIndex, voice: voice.index };
                        if (getVoiceEdit(song, address)) continue;
                        const projected = readTabVoice(song, editor.original, address);
                        if (projected?.events.some(event => event.sourceIndex === undefined)) {
                            edits.push({ ...address, events: projected.events });
                        }
                    }
                }
            }
        }
        score.stylesheet.perTrackMultiBarRest = null;
        score.stylesheet.multiTrackMultiBarRest = false;
    }

    for (const edit of edits) {
        const trackIndex = trackIndexes.get(edit.trackId);
        const measureIndex = measureIndexes.get(edit.measureId);
        if (trackIndex === undefined || measureIndex === undefined) continue;
        const staff = score.tracks[trackIndex]?.staves[edit.staff];
        const voice = staff?.bars[measureIndex]?.voices[edit.voice];
        if (!voice) continue;
        if (staff.isPercussion && staff.isStringed && !drumLines.has(staff)) {
            drumLines.set(staff, getDrumLines(staff));
        }
        const originals = voice.beats;
        voice.beats = [];
        for (const event of edit.events) {
            const original = event.sourceIndex === undefined ? undefined : originals[event.sourceIndex];
            voice.addBeat(materializeBeat(event, original, staff.tuning.length, staff.isPercussion, drumLines.get(staff), staff.tuning));
        }
    }

    if (editor) {
        const track = song.tracks[editor.trackIndex];
        const trackModel = score.tracks[editor.trackIndex];
        if (track && trackModel) {
            for (const staffIndex of getEditableStaves(track, editor.original)) {
                const staff = trackModel.staves[staffIndex];
                for (const bar of staff.bars) {
                    const measure = song.measures[bar.index];
                    if (!measure) continue;
                    const voices = bar.voices.map(item => readTabVoice(song, editor.original, {
                        trackId: track.id, measureId: measure.id, staff: staffIndex, voice: item.index
                    })).filter((voice): voice is TabVoice => !!voice);
                    const overflowing = voices.filter(voice => voice.differenceTicks > 0);
                    if (overflowing.length) {
                        bar.displayScale = Math.max(...overflowing.map(voice =>
                            voice.events.reduce((ticks, event) => ticks + event.ticks, 0) / voice.expectedTicks));
                    }
                }
            }
        }
    }

    for (const track of score.tracks) {
        for (const staff of track.staves) {
            for (const bar of staff.bars) {
                for (const voice of bar.voices) {
                    for (const beat of voice.beats) {
                        beat.nextBeat = null;
                        beat.previousBeat = null;
                    }
                }
            }
        }
    }
    score.finish(settings);
    return score;
}
