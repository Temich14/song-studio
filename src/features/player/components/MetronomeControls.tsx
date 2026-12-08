import { useEffect, useRef, useState } from 'react';
import { Timer } from 'lucide-react';

type MetronomeMode = 'track' | 'practice';

interface MetronomeControlsProps {
    ready: boolean;
    playing: boolean;
    mode: MetronomeMode;
    trackMeter: string;
    onSetMode: (mode: MetronomeMode) => void;
}

const meters = [
    { label: '2/4', beats: 2 },
    { label: '3/4', beats: 3 },
    { label: '4/4', beats: 4 },
    { label: '5/4', beats: 5 },
    { label: '6/8', beats: 6 },
    { label: '7/8', beats: 7 }
];

function limitBpm(value: number) {
    return Math.min(240, Math.max(30, value));
}

export function MetronomeControls({
    ready,
    playing,
    mode,
    trackMeter,
    onSetMode
}: MetronomeControlsProps) {
    const audioContextRef = useRef<AudioContext | null>(null);
    const [practiceRunning, setPracticeRunning] = useState(false);
    const [practiceBpm, setPracticeBpm] = useState(120);
    const [meterIndex, setMeterIndex] = useState(2);
    const [accentedBeats, setAccentedBeats] = useState<number[]>([1]);

    const meter = meters[meterIndex];

    useEffect(() => {
        if (mode === 'track') {
            setPracticeRunning(false);
        }
    }, [mode]);

    useEffect(() => () => {
        void audioContextRef.current?.close();
    }, []);

    useEffect(() => {
        const audioContext = audioContextRef.current;
        if (mode !== 'practice' || !practiceRunning || !audioContext) return;

        let beat = 0;
        let nextBeatTime = audioContext.currentTime + 0.05;
        let timerId = 0;
        const beatDuration = 60 / practiceBpm;

        function playClick(when: number, accented: boolean) {
            const oscillator = audioContext!.createOscillator();
            const gain = audioContext!.createGain();

            oscillator.type = 'sine';
            oscillator.frequency.value = accented ? 1450 : 950;
            gain.gain.setValueAtTime(0.0001, when);
            gain.gain.exponentialRampToValueAtTime(accented ? 0.32 : 0.2, when + 0.003);
            gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
            oscillator.connect(gain);
            gain.connect(audioContext!.destination);
            oscillator.start(when);
            oscillator.stop(when + 0.05);
        }

        function scheduleBeats() {
            while (nextBeatTime < audioContext!.currentTime + 0.1) {
                playClick(nextBeatTime, accentedBeats.includes(beat + 1));
                beat = (beat + 1) % meter.beats;
                nextBeatTime += beatDuration;
            }

            timerId = window.setTimeout(scheduleBeats, 25);
        }

        scheduleBeats();
        return () => window.clearTimeout(timerId);
    }, [accentedBeats, meter.beats, mode, practiceBpm, practiceRunning]);

    async function togglePracticeMetronome() {
        if (practiceRunning) {
            setPracticeRunning(false);
            return;
        }

        if (!audioContextRef.current) {
            audioContextRef.current = new AudioContext();
        }

        await audioContextRef.current.resume();
        setPracticeRunning(true);
    }

    function changeMode(nextMode: MetronomeMode) {
        onSetMode(nextMode);
    }

    function updatePracticeBpm(value: number) {
        if (Number.isFinite(value)) {
            setPracticeBpm(limitBpm(value));
        }
    }

    function toggleAccent(beat: number) {
        setAccentedBeats(current =>
            current.includes(beat)
                ? current.filter(item => item !== beat)
                : [...current, beat]
        );
    }

    return (
        <details className="metronome-panel">
            <summary>
                <Timer size={16} />
                Метроном
                <span>
                    {mode === 'track'
                        ? trackMeter
                        : `${practiceBpm} BPM · ${meter.label}`}
                </span>
            </summary>

            <div className="metronome-modes" role="group" aria-label="Режим метронома">
                <button
                    className={mode === 'track' ? 'active' : ''}
                    aria-pressed={mode === 'track'}
                    onClick={() => changeMode('track')}
                >
                    С треком
                </button>
                <button
                    className={mode === 'practice' ? 'active' : ''}
                    aria-pressed={mode === 'practice'}
                    onClick={() => changeMode('practice')}
                >
                    Практика
                </button>
            </div>

            {mode === 'track' ? (
                <div className="metronome-controls">
                    <p className="metronome-note">
                        {ready
                            ? playing
                                ? `Метроном играет вместе с треком. Размер ${trackMeter} берётся из партитуры.`
                                : `Метроном включится вместе с треком. Размер ${trackMeter} берётся из партитуры.`
                            : 'Загрузи партитуру, чтобы метроном следовал её темпу и размеру.'}
                    </p>
                </div>
            ) : (
                <div className="metronome-controls">
                    <button
                        className={practiceRunning ? 'active' : ''}
                        onClick={() => void togglePracticeMetronome()}
                        aria-pressed={practiceRunning}
                    >
                        {practiceRunning ? 'Остановить' : 'Запустить'}
                    </button>

                    <label className="metronome-tempo">
                        <span>Темп</span>
                        <input
                            aria-label="BPM для практики"
                            type="range"
                            min={30}
                            max={240}
                            value={practiceBpm}
                            onChange={event => updatePracticeBpm(Number(event.target.value))}
                        />
                        <input
                            aria-label="BPM для практики числом"
                            className="bpm-number"
                            type="number"
                            min={30}
                            max={240}
                            step={1}
                            value={practiceBpm}
                            onChange={event => updatePracticeBpm(event.currentTarget.valueAsNumber)}
                        />
                        <span>BPM</span>
                    </label>

                    <label className="metronome-meter">
                        <span>Размер</span>
                        <select
                            value={meterIndex}
                            onChange={event => setMeterIndex(Number(event.target.value))}
                        >
                            {meters.map((option, index) => (
                                <option key={option.label} value={index}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </label>

                    <div className="metronome-accents" aria-label="Акцентные доли">
                        <span>Сигнал на долях</span>
                        <div>
                            {Array.from({ length: meter.beats }, (_, index) => {
                                const beat = index + 1;

                                return (
                                    <button
                                        key={beat}
                                        type="button"
                                        className={accentedBeats.includes(beat) ? 'active' : ''}
                                        aria-label={`Акцент на доле ${beat}`}
                                        aria-pressed={accentedBeats.includes(beat)}
                                        onClick={() => toggleAccent(beat)}
                                    >
                                        {beat}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </details>
    );
}
