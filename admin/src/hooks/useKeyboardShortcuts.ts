import { useEffect } from 'react';

interface UseKeyboardShortcutsProps {
    [key: string]: () => void;
}

export const useKeyboardShortcuts = (actions: UseKeyboardShortcutsProps) => {
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            // Don't trigger shortcuts when typing in inputs, unless it's a combo like Ctrl+Enter
            const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement).tagName);

            let key = (event.key || '').toLowerCase();
            const isLetter = event.key && event.key.length === 1 && /[a-z]/i.test(event.key);

            let keyParts = [];
            if (event.ctrlKey) keyParts.push('ctrl');
            if (event.altKey) keyParts.push('alt');
            // Only add "shift+" for letters (e.g., ctrl+shift+a)
            // For symbols like "?", the key itself is already "?" so "shift+?" is redundant
            if (event.shiftKey && isLetter) keyParts.push('shift');
            keyParts.push(key);

            const finalKey = keyParts.join('+');

            // List of specific combinations that ARE allowed in inputs (e.g., Ctrl+Enter)
            const allowedInInput = ['ctrl+enter', 'escape', 'alt+1', 'alt+2', 'alt+3', 'alt+k', 'alt+o', 'alt+i', 'alt+j', 'alt+y', 'alt+p', 'alt+c'];

            if (isInput && !allowedInInput.includes(finalKey)) {
                return;
            }

            if (actions[finalKey]) {
                event.preventDefault();
                actions[finalKey]();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [actions]);
};
