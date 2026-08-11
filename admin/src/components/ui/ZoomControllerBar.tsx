import { useState, useEffect } from 'react';
import { Minus, Plus, Maximize, Minimize, RotateCcw } from 'lucide-react';
import { useZoomControls } from '../../hooks/useWindowZoom';

export default function ZoomControllerBar() {
    const { zoom, zoomIn, zoomOut, resetZoom } = useZoomControls();
    const [isFullscreen, setIsFullscreen] = useState(false);

    useEffect(() => {
        const handleFsChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener('fullscreenchange', handleFsChange);
        return () => document.removeEventListener('fullscreenchange', handleFsChange);
    }, []);

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(err => console.warn(err));
        } else {
            if (document.exitFullscreen) {
                document.exitFullscreen().catch(err => console.warn(err));
            }
        }
    };

    const zoomPercent = Math.round(zoom * 100);

    return (
        <div className="flex items-center gap-1.5 p-1 bg-surface-lighter/60 border border-border-subtle rounded-2xl shadow-inner select-none">
            <span className="text-[9px] font-black uppercase text-text-muted px-2 tracking-widest hidden sm:inline">
                Zoom
            </span>

            {/* Zoom Out Button */}
            <button
                type="button"
                onClick={zoomOut}
                disabled={zoom <= 0.6}
                className="size-7 rounded-xl bg-dark/40 hover:bg-primary/20 text-text-muted hover:text-primary disabled:opacity-30 disabled:hover:bg-dark/40 flex items-center justify-center transition-all cursor-pointer border border-border-subtle/50 active:scale-95"
                title="Zoom Out (Ctrl -)"
            >
                <Minus size={14} />
            </button>

            {/* Zoom Percentage Display / Reset */}
            <button
                type="button"
                onClick={resetZoom}
                className="px-2.5 py-1 rounded-xl bg-dark/60 hover:bg-primary/10 text-[10px] font-black text-primary hover:text-primary-light transition-all cursor-pointer border border-primary/20 flex items-center gap-1"
                title="Click to Reset Zoom to 100% (Ctrl 0)"
            >
                <span>{zoomPercent}%</span>
                {zoomPercent !== 100 && <RotateCcw size={10} className="opacity-70" />}
            </button>

            {/* Zoom In Button */}
            <button
                type="button"
                onClick={zoomIn}
                disabled={zoom >= 1.8}
                className="size-7 rounded-xl bg-dark/40 hover:bg-primary/20 text-text-muted hover:text-primary disabled:opacity-30 disabled:hover:bg-dark/40 flex items-center justify-center transition-all cursor-pointer border border-border-subtle/50 active:scale-95"
                title="Zoom In (Ctrl +)"
            >
                <Plus size={14} />
            </button>

            {/* Fullscreen Button */}
            <button
                type="button"
                onClick={toggleFullscreen}
                className="size-7 rounded-xl bg-dark/40 hover:bg-primary/20 text-text-muted hover:text-primary flex items-center justify-center transition-all cursor-pointer border border-border-subtle/50 active:scale-95 ml-1"
                title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
            >
                {isFullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
            </button>
        </div>
    );
}
