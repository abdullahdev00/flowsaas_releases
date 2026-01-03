import { useState } from 'react';
import QRScannerModal from './QRScannerModal';

export default function QRFloatingButton() {
    const [isScannerOpen, setIsScannerOpen] = useState(false);

    return (
        <>
            <button
                onClick={() => setIsScannerOpen(true)}
                className="fixed bottom-24 right-4 md:bottom-10 md:right-10 z-[60] flex items-center justify-center size-14 md:size-16 rounded-full bg-primary text-black shadow-2xl shadow-primary/40 hover:scale-110 active:scale-95 transition-all cursor-pointer border-4 border-surface group"
                title="Scan Table QR"
            >
                <span className="material-symbols-outlined text-2xl md:text-3xl font-bold">qr_code_scanner</span>

                {/* Tooltip for desktop */}
                <div className="absolute right-full mr-4 px-3 py-1.5 rounded-xl bg-surface border border-white/5 text-[10px] font-black uppercase tracking-widest text-text-main whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none hidden md:block">
                    Scan Table QR
                </div>
            </button>
            <QRScannerModal isOpen={isScannerOpen} onClose={() => setIsScannerOpen(false)} />
        </>
    );
}
