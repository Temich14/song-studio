import type { CSSProperties } from 'react';

interface TimelineProps {
    position: {
        current: number;
        total: number;
    };
    ready: boolean;
    onSeek: (time: number) => void;
}

function formatTime(milliseconds: number) {
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;

    return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export function Timeline({ position, ready, onSeek }: TimelineProps) {
    const progress = position.total > 0
        ? Math.min((position.current / position.total) * 100, 100)
        : 0;

    return (
        <div className="progress">
            <span>{formatTime(position.current)}</span>

            <input
                type="range"
                min={0}
                max={position.total || 1}
                value={position.current}
                disabled={!ready}
                aria-label="Позиция в треке"
                style={{ '--progress': `${progress}%` } as CSSProperties}
                onChange={event => onSeek(Number(event.target.value))}
            />

            <span>{formatTime(position.total)}</span>
        </div>
    );
}
