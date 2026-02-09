import { useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, Camera } from 'lucide-react';

import { playBeep } from '../../utils/audio_utils';

interface QRScannerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onScan: (data: string) => void;
}

export default function QRScannerModal({ isOpen, onClose, onScan }: QRScannerModalProps) {
    const scannerRef = useRef<Html5Qrcode | null>(null);
    const scannerId = "qr-reader";

    useEffect(() => {
        if (isOpen) {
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
                        fps: 10,
                        qrbox: { width: 250, height: 250 },
                        aspectRatio: 1.0
                    };

                    await html5QrCode.start(
                        { facingMode: "environment" },
                        config,
                        (decodedText) => {
                            playBeep(); // Feedback sound
                            onScan(decodedText);
                            handleClose();
                        },
                        undefined
                    );
                } catch (err) {
                    console.error("Scanner error:", err);
                }
            };

            // Minimal timeout to ensure ID is in DOM
            const timeoutId = setTimeout(startScanner, 300);

            // Listen for Escape key
            const handleKeyDown = (e: KeyboardEvent) => {
                if (e.key === 'Escape') {
                    handleClose();
                }
            };
            window.addEventListener('keydown', handleKeyDown);

            return () => {
                clearTimeout(timeoutId);
                window.removeEventListener('keydown', handleKeyDown);
            };
        } else {
            handleClose();
        }
    }, [isOpen]);

    const handleClose = async () => {
        if (scannerRef.current && scannerRef.current.isScanning) {
            try {
                await scannerRef.current.stop();
                scannerRef.current = null;
            } catch (err) {
                // console.error("Stop error:", err);
            }
        }
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-dark/60 backdrop-blur-sm" onClick={handleClose}></div>
            <div className="relative w-full max-w-sm bg-surface rounded-[32px] border border-border-subtle overflow-hidden animate-in zoom-in duration-300 shadow-2xl">
                <div className="p-6 border-b border-border-subtle flex items-center justify-between bg-primary/5">
                    <div className="flex items-center gap-3">
                        <Camera className="text-primary" size={20} />
                        <h2 className="text-xs font-black text-text-main uppercase tracking-widest">Order QR Scanner</h2>
                    </div>
                    <button
                        onClick={handleClose}
                        className="p-2 text-text-muted hover:text-text-main hover:bg-surface-lighter rounded-xl transition-all cursor-pointer"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="p-6">
                    <div className="aspect-square w-full bg-dark rounded-2xl overflow-hidden relative border border-border-subtle shadow-inner">
                        <div id={scannerId} className="w-full h-full"></div>
                        <div className="absolute inset-0 pointer-events-none border-2 border-primary/20 m-12 rounded-2xl border-dashed"></div>
                    </div>

                    <div className="flex flex-col items-center gap-2 mt-6">
                        <p className="text-[10px] text-text-main font-black uppercase tracking-widest text-center">
                            Scan Receipt / Screen
                        </p>
                        <p className="text-[9px] text-text-muted font-bold uppercase tracking-widest text-center italic opacity-60">
                            The scanned ID will be searched automatically
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
