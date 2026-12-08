import type { MouseEvent, ReactNode, RefObject } from 'react';
import { Music2, Pencil, Play, Plus } from 'lucide-react';

interface MainPanelProps {
    viewportRef: RefObject<HTMLDivElement | null>;
    containerRef: RefObject<HTMLDivElement | null>;
    title: string;
    trackCount: number;
    trackName?: string;
    scoreOverlay?: ReactNode;
    onScoreClick?: (event: MouseEvent<HTMLDivElement>) => void;
    canEdit: boolean;
    onToggleEditor: () => void;
    onAddTrack: () => void;
    onLoadDemo: () => void;
    error: string;
}

export function MainPanel({
    viewportRef,
    containerRef,
    title,
    trackCount,
    trackName,
    scoreOverlay,
    onScoreClick,
    canEdit,
    onToggleEditor,
    onAddTrack,
    onLoadDemo,
    error
}: MainPanelProps) {
    return (
        <main className="score-workspace">
            <header className="score-toolbar">
                <h1><Music2 size={16} /> Партитура</h1>
                <div className="score-toolbar-actions">
                    {trackName && <span title={trackName}>{trackName}</span>}
                    {trackCount > 0 && (
                        <button type="button" disabled={!canEdit}
                            title={canEdit ? undefined : 'Редактирование доступно для струнных и ударных дорожек'}
                            aria-expanded={!!onScoreClick} onClick={onToggleEditor}>
                            <Pencil size={14} /> Редактировать
                        </button>
                    )}
                    <button type="button" onClick={onAddTrack}>
                        <Plus size={16} /> Дорожка
                    </button>
                </div>
            </header>
            <div className="score-viewport" ref={viewportRef}>
                {!title && trackCount === 0 && (
                    <div className="empty-state">
                        <div className="empty-staff" aria-hidden="true"><Music2 size={42} /></div>
                        <h2>Открой партитуру</h2>
                        <p>Добавь дорожку или открой готовую партитуру.</p>
                        <div className="empty-score-actions">
                            <button className="empty-demo" onClick={onAddTrack}>
                                <Plus size={16} /> Добавить дорожку
                            </button>
                            <button className="empty-demo" onClick={onLoadDemo}>
                                <Play size={16} /> Открыть демо
                            </button>
                        </div>
                    </div>
                )}

                {error && <p className="error" role="alert">{error}</p>}

                <div className="score-container">
                    <div className="score-notation" data-editing={!!onScoreClick} onClick={onScoreClick}
                        onMouseDownCapture={onScoreClick ? event => event.stopPropagation() : undefined}>
                        <div ref={containerRef} />
                        {scoreOverlay}
                    </div>
                </div>
            </div>
        </main>
    );
}
