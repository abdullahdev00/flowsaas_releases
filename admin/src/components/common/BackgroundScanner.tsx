import { useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { playBeep } from '../../utils/audio_utils';

interface BackgroundScannerProps {
    onScan: (data: string) => void;
    enabled: boolean;
}

export default function BackgroundScanner({ onScan, enabled }: BackgroundScannerProps) {
    const scannerRef = useRef<Html5Qrcode | null>(null);
    const scannerId = "bg-qr-reader";

    useEffect(() => {
        if (enabled) {
            const startScanner = async () => {
                try {
                    // Clean up any existing instances
                    if (scannerRef.current) {
                        try {
                            await scannerRef.current.stop();
                        } catch (e) { /* ignore */ }
                    }

                    const html5QrCode = new Html5Qrcode(scannerId);
                    scannerRef.current = html5QrCode;

                    const config = {
                        fps: 20, // Faster for ultra-fast mode
                        qrbox: { width: 400, height: 400 }, // Larger box for faster detection
                        aspectRatio: 1.0
                    };

                    await html5QrCode.start(
                        { facingMode: "environment" },
                        config,
                        (decodedText) => {
                            // Provide feedback via sound or vibration if possible, 
                            // but mainly just update the search
                            playBeep();
                            onScan(decodedText);

                            // Visual feedback via a temporary glow or something in the parent?
                            // For now just scan.
                        },
                        undefined
                    );
                } catch (err) {
                    console.error("Background Scanner error:", err);
                }
            };

            const timeoutId = setTimeout(startScanner, 500);

            return () => {
                clearTimeout(timeoutId);
                if (scannerRef.current && scannerRef.current.isScanning) {
                    scannerRef.current.stop().catch(console.error);
                }
            };
        }
    }, [enabled]);

    return (
        <div
            id={scannerId}
            className="fixed -top-[1000px] -left-[1000px] size-[100px] pointer-events-none opacity-0 overflow-hidden"
        ></div>
    );
}
