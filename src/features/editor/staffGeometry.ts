import type { rendering } from '@coderline/alphatab';
import { isSameCell, type EditorCell, type EditorRow, type StaffTuning } from './songDocument';

export interface StaffPosition {
    measure: number;
    staff: number;
    voice: number;
    event: number;
}

export interface TuningLabelMarker {
    position: StaffPosition;
    string: number;
    pitch: number;
    x: number;
    y: number;
}

export function createStaffPosition(measure: number, staff: number, voice = 0, event = 0): StaffPosition {
    return { measure, staff, voice, event };
}

interface StaffHit {
    position: StaffPosition;
    string?: number;
    articulation?: number;
    drumStep?: number;
}

function getBar(lookup: rendering.BoundsLookup, track: number, position: StaffPosition) {
    return lookup.findMasterBarByIndex(position.measure)?.bars.find(item =>
        item.bar.staff.track.index === track && item.bar.staff.index === position.staff);
}

export function getStaffMeasureBounds(
    lookup: rendering.BoundsLookup, track: number, position: StaffPosition
): { x: number; y: number; width: number; height: number } | undefined {
    const bounds = getBar(lookup, track, position)?.realBounds;
    return bounds ? { x: bounds.x, y: bounds.y, width: bounds.w, height: bounds.h } : undefined;
}

export function getMeasureAddMarker(
    lookup: rendering.BoundsLookup, track: number, position: StaffPosition
): { x: number; y: number } | undefined {
    const bounds = getBar(lookup, track, position)?.realBounds;
    return bounds ? { x: bounds.x + bounds.w + 10, y: bounds.y + bounds.h / 2 } : undefined;
}

export function getTuningLabelMarkers(
    lookup: rendering.BoundsLookup, track: number, staves: number[], tunings: Record<number, StaffTuning> | undefined
): TuningLabelMarker[] {
    const markers: TuningLabelMarker[] = [];
    for (const system of lookup.staffSystems) {
        for (const master of system.bars) {
            if (!master.isFirstOfLine) continue;
            for (const bar of master.bars) {
                const staff = bar.bar.staff;
                if (staff.track.index !== track || !staff.isStringed || !staves.includes(staff.index)) continue;
                const pitches = tunings?.[staff.index]?.pitches ?? staff.tuning;
                const height = bar.realBounds.h || 1;
                for (let index = 0; index < pitches.length; index++) {
                    markers.push({
                        position: createStaffPosition(bar.bar.index, staff.index),
                        string: index + 1,
                        pitch: pitches[index],
                        x: bar.realBounds.x - 10,
                        y: bar.realBounds.y + height * index / Math.max(1, pitches.length - 1)
                    });
                }
            }
        }
    }
    return markers;
}

export function hitStaff(
    lookup: rendering.BoundsLookup, track: number, x: number, y: number, preferredVoice: number
): StaffHit | undefined {
    const system = lookup.staffSystems.find(item => y >= item.realBounds.y - 12
        && y <= item.realBounds.y + item.realBounds.h + 12);
    const master = system?.findBarAtPos(x);
    if (!master) return;
    const bars = master.bars.filter(item => {
        const { bar, realBounds } = item;
        const pad = bar.staff.isPercussion ? 15 : 6;
        return bar.staff.track.index === track && (bar.staff.isStringed || bar.staff.isPercussion)
            && y >= realBounds.y - pad && y <= realBounds.y + realBounds.h + pad;
    });
    const bar = bars.sort((a, b) => {
        const distance = ({ realBounds }: rendering.BarBounds) => Math.abs(y - realBounds.y - realBounds.h / 2);
        return distance(a) - distance(b);
    })[0];
    if (!bar) return;

    const voice = bar.beats.some(item => item.beat.voice.index === preferredVoice) ? preferredVoice : 0;
    const exact = bar.beats.flatMap(item => {
        const note = item.findNoteAtPos(x, y);
        return note ? [{ item, note }] : [];
    }).sort((a, b) => Number(b.item.beat.voice.index === voice) - Number(a.item.beat.voice.index === voice))[0];
    const beats = bar.beats.filter(item => item.beat.voice.index === voice);
    const exactBeat = beats.find(item => x >= item.realBounds.x && x <= item.realBounds.x + item.realBounds.w);
    const beat = exact?.item ?? exactBeat ?? beats.findLast(item => item.realBounds.x <= x);
    if (!beat) return;

    const model = bar.bar;
    const position = createStaffPosition(model.index, model.staff.index, beat.beat.voice.index, beat.beat.index);
    const height = bar.realBounds.h || 1;
    const relativeY = (y - bar.realBounds.y) / height;
    if (model.staff.isPercussion) {
        return { position, articulation: exact?.note.percussionArticulation, drumStep: relativeY * 8 };
    }

    const count = model.staff.tuning.length;
    const string = exact?.note.isStringed
        ? count - exact.note.string + 1
        : Math.max(1, Math.min(count, Math.round(relativeY * (count - 1)) + 1));
    return { position, string };
}

export function getStaffMarker(
    lookup: rendering.BoundsLookup, track: number, position: StaffPosition, row: EditorRow
): { x: number; y: number } | undefined {
    const bar = getBar(lookup, track, position);
    const bound = bar?.beats.find(item => item.beat.voice.index === position.voice && item.beat.index === position.event);
    if (!bar || !bound) return;

    const staff = bar.bar.staff;
    const note = bound.notes?.find(({ note }) => {
        const cell: EditorCell = staff.isPercussion
            ? { kind: 'drum', articulation: note.percussionArticulation }
            : { kind: 'fretted', string: staff.tuning.length - note.string + 1 };
        return isSameCell(cell, row.cell);
    });
    if (note) {
        const box = note.noteHeadBounds;
        return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    }
    const step = row.cell.kind === 'fretted'
        ? (row.cell.string - 1) / Math.max(1, staff.tuning.length - 1)
        : (row.staffStep ?? 4) / 8;
    return { x: bound.onNotesX, y: bar.realBounds.y + bar.realBounds.h * step };
}
