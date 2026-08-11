import { useState, useEffect } from 'react';
import { getCurrentWebview } from '@tauri-apps/api/webview';

export function getAppZoom(): number {
    const saved = localStorage.getItem('app_zoom_level');
    return saved ? parseFloat(saved) : 1.0;
}

export function setAppZoom(zoomLevel: number): number {
    const clamped = Math.min(Math.max(zoomLevel, 0.6), 1.8);
    const rounded = Math.round(clamped * 100) / 100;

    let tauriSuccess = false;
    try {
        const webview = getCurrentWebview();
        if (webview && typeof webview.setZoom === 'function') {
            webview.setZoom(rounded);
            tauriSuccess = true;
        }
    } catch (_) {
        tauriSuccess = false;
    }

    if (!tauriSuccess) {
        try {
            document.documentElement.style.fontSize = `${16 * rounded}px`;
            (document.documentElement.style as any).zoom = rounded;
            (document.body.style as any).zoom = rounded;
        } catch (e) {
            console.warn('Failed to apply fallback web zoom:', e);
        }
    }

    window.dispatchEvent(new CustomEvent('app_zoom_changed', { detail: rounded }));
    window.dispatchEvent(new Event('resize'));
    localStorage.setItem('app_zoom_level', rounded.toString());
    return rounded;
}

export function useZoomControls() {
    const [zoom, setZoomState] = useState<number>(() => getAppZoom());

    useEffect(() => {
        const handleZoomChange = (e: any) => {
            if (e.detail !== undefined) {
                setZoomState(e.detail);
            }
        };
        window.addEventListener('app_zoom_changed', handleZoomChange);
        return () => window.removeEventListener('app_zoom_changed', handleZoomChange);
    }, []);

    const zoomIn = () => setZoomState(setAppZoom(zoom + 0.05));
    const zoomOut = () => setZoomState(setAppZoom(zoom - 0.05));
    const resetZoom = () => setZoomState(setAppZoom(1.0));
    const setZoom = (level: number) => setZoomState(setAppZoom(level));

    return { zoom, zoomIn, zoomOut, resetZoom, setZoom };
}

/**
 * Global Window Zoom Controller Hook:
 * - Ctrl + Plus / Ctrl + Equal: Zoom In (+5%)
 * - Ctrl + Minus: Zoom Out (-5%)
 * - Ctrl + 0: Reset Zoom (100%)
 * - Ctrl + Mouse Wheel: Smooth Zoom In / Out
 * - Triggers true CSS media queries & Tailwind responsiveness
 * - Persists chosen zoom level in localStorage
 */
export function useWindowZoom() {
    useEffect(() => {
        const currentZoom = getAppZoom();
        if (currentZoom !== 1.0) {
            setAppZoom(currentZoom);
        }

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey) {
                const nowZoom = getAppZoom();
                // Ctrl + Equal / Plus (+)
                if (e.key === '=' || e.key === '+' || e.code === 'NumpadAdd') {
                    e.preventDefault();
                    setAppZoom(nowZoom + 0.05);
                }
                // Ctrl + Minus (-)
                else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
                    e.preventDefault();
                    setAppZoom(nowZoom - 0.05);
                }
                // Ctrl + 0 (Reset)
                else if (e.key === '0' || e.code === 'Numpad0') {
                    e.preventDefault();
                    setAppZoom(1.0);
                }
            }
        };

        const handleWheel = (e: WheelEvent) => {
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                const nowZoom = getAppZoom();
                if (e.deltaY < 0) {
                    setAppZoom(nowZoom + 0.05);
                } else if (e.deltaY > 0) {
                    setAppZoom(nowZoom - 0.05);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown, { capture: true });
        window.addEventListener('wheel', handleWheel, { passive: false, capture: true });

        return () => {
            window.removeEventListener('keydown', handleKeyDown, { capture: true } as any);
            window.removeEventListener('wheel', handleWheel, { capture: true } as any);
        };
    }, []);
}

export function WindowZoomWatcher() {
    useWindowZoom();
    return null;
}
