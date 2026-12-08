export type TrackDisplayMode = 'score' | 'tab' | 'drums';

export interface Track {
    index: number;
    name: string;
    volume: number;
    muted: boolean;
    solo: boolean;
    id: string;
    isStringed: boolean;
    isPercussion: boolean;
    displayMode: TrackDisplayMode;
}
