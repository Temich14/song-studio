import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { instrumentPresets, tuningPresets, type Instrument, type TrackInput, type Tuning } from './songDocument';

interface AddTrackDialogProps {
    onAdd: (input: TrackInput) => void;
    onClose: () => void;
}

export function AddTrackDialog({ onAdd, onClose }: AddTrackDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [instrument, setInstrument] = useState<Instrument | 'drums'>('guitar');
    const [tuning, setTuning] = useState<Tuning>('standard');
    const [error, setError] = useState('');
    const preset = instrument === 'drums' ? undefined : instrumentPresets[instrument];

    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog && !dialog.open) {
            dialog.showModal();
            dialog.querySelector('input')?.focus();
        }
    }, []);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const name = String(new FormData(event.currentTarget).get('name') ?? '');
        try {
            onAdd(instrument === 'drums' ? { name, instrument } : { name, instrument, tuning });
            dialogRef.current?.close();
        } catch (problem) {
            setError(problem instanceof Error ? problem.message : String(problem));
        }
    }

    return (
        <dialog ref={dialogRef} className="editor-dialog" onClose={onClose} aria-labelledby="add-track-title">
            <form onSubmit={submit}>
                <header className="editor-dialog-heading">
                    <h2 id="add-track-title">Новая дорожка</h2>
                    <button type="button" aria-label="Закрыть" onClick={() => dialogRef.current?.close()}>
                        <X size={18} />
                    </button>
                </header>
                <label>
                    Название
                    <input name="name" maxLength={70} placeholder={preset?.label ?? 'Барабаны'} />
                </label>
                <label>
                    Инструмент
                    <select value={instrument} onChange={event => {
                        const next = event.target.value as Instrument | 'drums';
                        setInstrument(next);
                        if (next !== 'drums') setTuning(instrumentPresets[next].tunings[0]);
                    }}>
                        {Object.entries(instrumentPresets).map(([id, value]) => (
                            <option key={id} value={id}>{value.label}</option>
                        ))}
                        <option value="drums">Барабаны</option>
                    </select>
                </label>
                {preset && (
                    <label>
                        Строй
                        <select value={tuning} onChange={event => setTuning(event.target.value as Tuning)}>
                            {preset.tunings.map(id => <option key={id} value={id}>{tuningPresets[id].label}</option>)}
                        </select>
                    </label>
                )}
                {error && <p className="editor-error" role="alert">{error}</p>}
                <button className="editor-primary" type="submit"><Plus size={16} /> Создать дорожку</button>
            </form>
        </dialog>
    );
}
