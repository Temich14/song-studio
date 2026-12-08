import { useState } from 'react';
import { Pause, Play, Repeat, Square } from 'lucide-react';

interface PlaybackControlsProps {
    title: string;
    artist: string;
    ready: boolean;
    playing: boolean;
    onPlayPause: () => void;
    onStop: () => void;
    onSetLoop: (enabled: boolean) => void;
}

export function PlaybackControls({
    title,
    artist,
    ready,
    playing,
    onPlayPause,
    onStop,
    onSetLoop
}: PlaybackControlsProps) {
    const [loop, setLoop] = useState(false);

    return (
        <>
            <div className="song-info">
                <strong title={title}>{title || 'Трек не загружен'}</strong>
                {artist && <span title={artist}>{artist}</span>}
            </div>

            <div className="playback-controls">
                <button
                    className="play-toggle"
                    disabled={!ready}
                    onClick={onPlayPause}
                    aria-label={playing ? 'Пауза' : 'Воспроизвести'}
                    title={playing ? 'Пауза' : 'Воспроизвести'}
                >
                    {playing ? <Pause /> : <Play />}
                </button>

                <button
                    disabled={!ready}
                    onClick={onStop}
                    aria-label="Остановить"
                    title="Остановить"
                >
                    <Square size={18} />
                </button>

                <button
                    className={loop ? 'active' : ''}
                    onClick={() => {
                        const enabled = !loop;
                        setLoop(enabled);
                        onSetLoop(enabled);
                    }}
                    aria-label="Повтор"
                    aria-pressed={loop}
                    title="Повтор"
                >
                    <Repeat size={20} />
                </button>
            </div>
        </>
    );
}
