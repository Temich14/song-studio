const semitones = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const;
const pitchNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export function formatTuningPitch(pitch: number): string {
    const note = pitchNames[((pitch % 12) + 12) % 12];
    const octave = Math.floor(pitch / 12) - 1;
    return `${note}${octave}`;
}

export function parseTuningPitch(value: string, currentPitch: number): number {
    const match = /^\s*([A-Ga-g])([#b♯♭]?)(-?\d+)?\s*$/.exec(value);
    if (!match) throw new Error('Введи ноту, например E, F# или D2.');

    const letter = match[1].toUpperCase() as keyof typeof semitones;
    const accidental = match[2] === '#' || match[2] === '♯' ? 1
        : match[2] === 'b' || match[2] === '♭' ? -1 : 0;
    const octave = match[3] === undefined ? Math.floor(currentPitch / 12) - 1 : Number(match[3]);
    const pitch = (octave + 1) * 12 + semitones[letter] + accidental;
    if (!Number.isInteger(pitch) || pitch < 0 || pitch > 127) {
        throw new Error('Нота должна быть в диапазоне MIDI 0–127.');
    }
    return pitch;
}
