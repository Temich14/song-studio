import type { RefObject } from 'react';
import { Music2, Play } from 'lucide-react';

interface MainPanelProps {
    viewportRef: RefObject<HTMLDivElement | null>;
    containerRef: RefObject<HTMLDivElement | null>;
    title: string;
    trackCount: number;
    trackName?: string;
    onLoadDemo: () => void;
    error: string;
}

export function MainPanel({
    viewportRef,
    containerRef,
    title,
    trackCount,
    trackName,
    onLoadDemo,
    error
}: MainPanelProps) {
    return (
        <main className="score-workspace">
            <header className="score-toolbar">
                <h1><Music2 size={16} /> Партитура</h1>
                {trackName && <span title={trackName}>{trackName}</span>}
            </header>
            <div className="score-viewport" ref={viewportRef}>
                {!title && trackCount === 0 && (
                    <div className="empty-state">
                        <div className="empty-staff" aria-hidden="true"><Music2 size={42} /></div>
                        <h2>Открой партитуру</h2>
                        <p>Выбери файл Guitar Pro или загрузи демо.</p>
                        <button className="empty-demo" onClick={onLoadDemo}>
                            <Play size={16} /> Открыть демо
                        </button>
                    </div>
                )}

                {error && <p className="error" role="alert">{error}</p>}

                <div className="score-container" ref={containerRef} />
            </div>
        </main>
    );
}
