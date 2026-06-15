import { useEffect } from 'react';
import type { RefObject } from 'react';

interface UseGridNavigationProps {
    containerRef: RefObject<HTMLElement | null>;
    itemSelector: string;
}

export const useGridNavigation = ({ containerRef, itemSelector }: UseGridNavigationProps) => {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const container = containerRef.current;
            if (!container) return;

            const active = document.activeElement;
            if (!active || !container.contains(active)) return;

            // Don't trigger if user is typing inside an input field
            const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName);
            if (isInput) return;

            const items = Array.from(container.querySelectorAll(itemSelector)) as HTMLElement[];
            if (items.length === 0) return;

            const currentIndex = items.indexOf(active as HTMLElement);
            if (currentIndex === -1) return;

            // Calculate columns dynamically based on layout
            const gridStyle = window.getComputedStyle(container);
            const columnsStr = gridStyle.gridTemplateColumns;
            
            // For CSS grids, split by spaces to count columns. Fallback to 1 if not grid layout.
            let columns = 1;
            if (columnsStr && columnsStr !== 'none') {
                columns = columnsStr.trim().split(/\s+/).length;
            }

            let nextIndex = -1;

            switch (e.key) {
                case 'ArrowLeft':
                    e.preventDefault();
                    nextIndex = currentIndex - 1;
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    nextIndex = currentIndex + 1;
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    nextIndex = currentIndex - columns;
                    break;
                case 'ArrowDown':
                    e.preventDefault();
                    nextIndex = currentIndex + columns;
                    break;
                default:
                    return;
            }

            if (nextIndex >= 0 && nextIndex < items.length) {
                items[nextIndex].focus();
                items[nextIndex].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [containerRef, itemSelector]);
};
