import { useState } from 'react';

interface TempoControlsProps {
    ready: boolean;
    bpm: number;
    onChange: (bpm: number) => void;
}

export function TempoControls({ ready, bpm, onChange }: TempoControlsProps) {
    const [bpmDraft, setBpmDraft] = useState<string | null>(null);

    function updateBpm(value: number) {
        if (Number.isFinite(value)) {
            onChange(Math.min(240, Math.max(30, value)));
        }
    }

    return (
        <details className="tempo-controls">
            <summary>
                Темп песни
                <span>{ready ? `${bpm} BPM` : '—'}</span>
            </summary>
            <div className="tempo-control">
                <input
                    aria-label="BPM песни"
                    type="range"
                    min={30}
                    max={240}
                    value={bpm}
                    disabled={!ready}
                    onChange={event => updateBpm(Number(event.target.value))}
                />
                <input
                    aria-label="BPM песни числом"
                    className="bpm-number"
                    type="number"
                    min={30}
                    max={240}
                    step={1}
                    value={bpmDraft ?? bpm}
                    disabled={!ready}
                    onChange={event => setBpmDraft(event.currentTarget.value)}
                    onBlur={event => {
                        if (bpmDraft !== null) updateBpm(event.currentTarget.valueAsNumber);
                        setBpmDraft(null);
                    }}
                    onKeyDown={event => {
                        if (event.key === 'Enter') event.currentTarget.blur();
                    }}
                />
                <span>BPM</span>
            </div>
        </details>
    );
}
