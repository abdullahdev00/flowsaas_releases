import { useEffect, useRef } from 'react';

/**
 * A hook that listens to global keyboard events to intercept hardware barcode scanners.
 * Hardware scanners emulate keyboard inputs typing extremely fast (<30-50ms per key)
 * and ending with an 'Enter' key.
 */
export const useBarcodeScanner = (onScan: (barcode: string) => void, enabled = true) => {
    const bufferRef = useRef<string>('');
    const lastKeyTimeRef = useRef<number>(0);

    useEffect(() => {
        if (!enabled) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            // Ignore control keys/modifiers
            if (event.key === 'Control' || event.key === 'Alt' || event.key === 'Shift' || event.key === 'Meta') {
                return;
            }

            const now = Date.now();
            const timeDiff = now - lastKeyTimeRef.current;
            lastKeyTimeRef.current = now;

            // Check if focus is in an input where we want to write raw scanner text directly (like MenuModal barcode input)
            // If they are focusing on input, they might be scanning directly into it.
            const target = event.target;
            const isScannerInputField = target instanceof HTMLInputElement && (
                target.placeholder?.toLowerCase().includes('barcode') ||
                target.placeholder?.toLowerCase().includes('qr') ||
                target.id?.toLowerCase().includes('barcode') ||
                target.id?.toLowerCase().includes('qr')
            );

            if (event.key === 'Enter') {
                // If they are scanning into a designated barcode/QR input, let the browser handle it (but prevent form submit)
                if (isScannerInputField) {
                    event.preventDefault();
                    return;
                }

                if (bufferRef.current.length >= 3) {
                    const scannedRaw = bufferRef.current;
                    bufferRef.current = '';

                    // Clean and extract order reference if it's a UPI URL
                    let cleanedValue = scannedRaw.trim();
                    if (cleanedValue.startsWith('upi://')) {
                        try {
                            const urlObj = new URL(cleanedValue);
                            const tn = urlObj.searchParams.get('tn');
                            if (tn) {
                                const decoded = decodeURIComponent(tn);
                                const hashIndex = decoded.indexOf('#');
                                if (hashIndex !== -1) {
                                    cleanedValue = decoded.substring(hashIndex + 1).trim();
                                } else {
                                    cleanedValue = decoded.trim();
                                }
                            }
                        } catch (e) {
                            const hashIndex = cleanedValue.indexOf('%23');
                            if (hashIndex !== -1) {
                                cleanedValue = decodeURIComponent(cleanedValue.substring(hashIndex + 3).split('&')[0]).trim();
                            }
                        }
                    }

                    onScan(cleanedValue);
                    event.preventDefault();
                    event.stopPropagation();
                } else {
                    bufferRef.current = '';
                }
                return;
            }

            // Only capture single characters (letters, numbers, symbols)
            if (event.key.length === 1) {
                // If the user is typing in a standard input (not scanner-specific) and the speed is slow (> 50ms),
                // clear the buffer so manual typing doesn't compile into a fake scan.
                if (timeDiff > 50) {
                    bufferRef.current = event.key;
                } else {
                    bufferRef.current += event.key;
                }
            }
        };

        // Use capture phase to intercept the keys before other element handlers
        window.addEventListener('keydown', handleKeyDown, true);
        return () => {
            window.removeEventListener('keydown', handleKeyDown, true);
        };
    }, [onScan, enabled]);
};
