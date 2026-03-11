import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { useCartStore } from '../../../store/useCartStore';
import { useNavigate } from 'react-router-dom';
import { X, Loader2, CameraOff, Lightbulb, Scan } from 'lucide-react';
import { playBeep } from '../../../utils/audio_utils';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { useBranchStore } from '../../../store/useBranchStore';

interface QRScannerModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function QRScannerModal({ isOpen, onClose }: QRScannerModalProps) {
    const [error, setError] = useState<string | null>(null);
    const [isScanning, setIsScanning] = useState(false);
    const scannerRef = useRef<Html5Qrcode | null>(null);
    const navigate = useNavigate();
    const setTableNumber = useCartStore(state => state.setTableNumber);
    const setIsCounterOrder = useCartStore(state => state.setIsCounterOrder);
    const { branches, setSelectedBranch } = useBranchStore();
    const [isProcessing, setIsProcessing] = useState(false);

    useEffect(() => {
        if (isOpen) {
            startScanner();
        } else {
            stopScanner();
        }

        return () => {
            stopScanner();
        };
    }, [isOpen]);

    const stopScanner = async () => {
        if (scannerRef.current && scannerRef.current.isScanning) {
            try {
                await scannerRef.current.stop();
                setIsScanning(false);
            } catch (err) {
                console.error("Failed to stop scanner", err);
            }
        }
    };

    const startScanner = async () => {
        setError(null);
        try {
            const scanner = new Html5Qrcode("qr-reader");
            scannerRef.current = scanner;
            setIsScanning(true);

            await scanner.start(
                { facingMode: "environment" },
                {
                    fps: 10,
                    qrbox: { width: 250, height: 250 },
                },
                onScanSuccess,
                onScanFailure
            );
        } catch (err: any) {
            console.error("Scanner Error:", err);
            setError("Could not access camera. Please check permissions.");
            setIsScanning(false);
        }
    };

    const onScanSuccess = async (decodedText: string) => {
        if (isProcessing) return;
        playBeep();
        setIsProcessing(true);
        try {
            // Check if it's a URL
            let url: URL;
            try {
                url = new URL(decodedText);
            } catch {
                // Not a direct URL? might be just the token string
                await handleToken(decodedText);
                setIsProcessing(false);
                return;
            }

            const params = new URLSearchParams(url.search);
            const tableToken = params.get('t');
            const kioskToken = params.get('kiosk');

            if (tableToken) {
                const decoded = atob(tableToken);
                if (decoded.startsWith('hs-table-')) {
                    const withoutPrefix = decoded.replace('hs-table-', '');
                    let tableNum = withoutPrefix;
                    let tokenBranchId: string | null = null;
                    const branchIndex = withoutPrefix.indexOf('-branch-');
                    if (branchIndex !== -1) {
                        tableNum = withoutPrefix.substring(0, branchIndex);
                        tokenBranchId = withoutPrefix.substring(branchIndex + '-branch-'.length);
                    }

                    useBranchStore.getState().setIsBranchLocked(true);

                    // Branch Detection Logic
                    try {
                        if (tokenBranchId) {
                            const branch = branches.find(b => b.id === tokenBranchId);
                            if (branch) setSelectedBranch(branch);
                        } else {
                            const q = query(collection(db, 'tables'), where('number', '==', tableNum), limit(1));
                            const snapshot = await getDocs(q);
                            if (!snapshot.empty) {
                                const tableData = snapshot.docs[0].data();
                                const tableBranchId = tableData.branchId;
                                if (tableBranchId) {
                                    const branch = branches.find(b => b.id === tableBranchId);
                                    if (branch) setSelectedBranch(branch);
                                }
                            }
                        }
                    } catch (err) {
                        console.error("Branch detection failed:", err);
                    }

                    setTableNumber(tableNum);
                    setIsCounterOrder(false);
                    onClose();
                    navigate('/menu');
                }
            } else if (kioskToken) {
                const decoded = atob(kioskToken);
                if (decoded === 'hs-counter') {
                    setTableNumber('Counter');
                    setIsCounterOrder(true);
                    onClose();
                    navigate('/menu');
                }
            } else {
                setError("Invalid QR Code. Please scan a restaurant table QR.");
            }
        } catch (err) {
            console.error("Parse Error:", err);
            setError("Invalid QR format.");
        } finally {
            setIsProcessing(false);
        }
    };

    const handleToken = async (token: string) => {
        // Fallback for direct tokens if they don't contain a URL
        try {
            const decoded = atob(token);
            if (decoded.startsWith('hs-table-')) {
                const withoutPrefix = decoded.replace('hs-table-', '');
                let tableNum = withoutPrefix;
                let tokenBranchId: string | null = null;
                const branchIndex = withoutPrefix.indexOf('-branch-');
                if (branchIndex !== -1) {
                    tableNum = withoutPrefix.substring(0, branchIndex);
                    tokenBranchId = withoutPrefix.substring(branchIndex + '-branch-'.length);
                }

                useBranchStore.getState().setIsBranchLocked(true);

                // Branch Detection Logic
                try {
                    if (tokenBranchId) {
                        const branch = branches.find(b => b.id === tokenBranchId);
                        if (branch) setSelectedBranch(branch);
                    } else {
                        const q = query(collection(db, 'tables'), where('number', '==', tableNum), limit(1));
                        const snapshot = await getDocs(q);
                        if (!snapshot.empty) {
                            const tableData = snapshot.docs[0].data();
                            const tableBranchId = tableData.branchId;
                            if (tableBranchId) {
                                const branch = branches.find(b => b.id === tableBranchId);
                                if (branch) setSelectedBranch(branch);
                            }
                        }
                    }
                } catch (err) {
                    console.error("Branch detection failed:", err);
                }

                setTableNumber(tableNum);
                setIsCounterOrder(false);
                onClose();
                navigate('/menu');
            } else if (decoded === 'hs-counter') {
                setTableNumber('Counter');
                setIsCounterOrder(true);
                onClose();
                navigate('/menu');
            } else {
                setError("Invalid QR Code content.");
            }
        } catch {
            setError("Could not read QR. Please try again.");
        }
    }

    const onScanFailure = () => {
        // We ignore continuous failures as they happen every frame where no QR is detected
    };

    if (!isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-hidden">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-darker/90 backdrop-blur-2xl animate-in fade-in duration-500"
                onClick={onClose}
            />

            {/* Modal Container */}
            <div className="relative w-full max-w-lg bg-surface border border-white/5 rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh]">
                {/* Header - Fixed at top of modal */}
                <div className="flex items-center justify-between p-6 sm:p-8 border-b border-white/5 bg-darker/50 shrink-0">
                    <div className="flex flex-col">
                        <h2 className="text-xl sm:text-2xl font-bold text-main leading-none uppercase tracking-tight">Scan Table QR</h2>
                        <p className="text-xs sm:text-sm text-muted mt-2">Point camera at the table sticker</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="size-10 sm:size-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-muted hover:text-main hover:bg-white/10 transition-all cursor-pointer group"
                    >
                        <X className="group-hover:rotate-90 transition-transform" />
                    </button>
                </div>

                {/* Scrollable Content Area */}
                <div className="flex-1 overflow-y-auto custom-scrollbar">
                    {/* Scanner Area */}
                    <div className="relative aspect-square sm:aspect-video flex items-center justify-center bg-black overflow-hidden group">
                        <div id="qr-reader" className="w-full h-full [&>video]:object-cover [&>video]:w-full [&>video]:h-full" />

                        {/* Loading State */}
                        {!isScanning && !error && (
                            <div className="absolute inset-0 bg-darker flex flex-col items-center justify-center animate-pulse">
                                <Loader2 className="text-primary animate-spin" size={48} />
                                <p className="text-muted text-[10px] sm:text-xs mt-4 font-black tracking-widest uppercase">Initializing Camera...</p>
                            </div>
                        )}

                        {/* Animated Overlay Frame */}
                        {isScanning && !error && (
                            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                                <div className="size-[200px] sm:size-[250px] relative">
                                    {/* Corners */}
                                    <div className="absolute top-0 left-0 size-8 border-t-4 border-l-4 border-primary rounded-tl-2xl"></div>
                                    <div className="absolute top-0 right-0 size-8 border-t-4 border-r-4 border-primary rounded-tr-2xl"></div>
                                    <div className="absolute bottom-0 left-0 size-8 border-b-4 border-l-4 border-primary rounded-bl-2xl"></div>
                                    <div className="absolute bottom-0 right-0 size-8 border-b-4 border-r-4 border-primary rounded-br-2xl"></div>

                                    {/* Scan Line Animation */}
                                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent shadow-[0_0_15px_rgba(212,175,55,0.8)] animate-scan"></div>
                                </div>
                            </div>
                        )}

                        {error && (
                            <div className="absolute inset-0 bg-darker/80 flex flex-col items-center justify-center p-8 text-center animate-in fade-in">
                                <CameraOff size={60} className="text-red-500 mb-4" />
                                <p className="text-main font-bold text-lg mb-2">{error}</p>
                                <button
                                    onClick={startScanner}
                                    className="mt-4 px-6 py-2 bg-primary text-white rounded-full font-bold hover:bg-primary-light transition-all shadow-lg cursor-pointer"
                                >
                                    Retry Camera
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Footer / Instructions */}
                    <div className="p-6 sm:p-8 bg-darker/50 flex flex-col gap-6">
                        <div className="flex items-center gap-4 text-[10px] font-black uppercase tracking-[0.2em] text-primary/60">
                            <div className="flex-1 h-px bg-white/5"></div>
                            <span>Quick Help</span>
                            <div className="flex-1 h-px bg-white/5"></div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="flex items-start gap-3 p-4 rounded-2xl bg-white/5 border border-white/10">
                                <Lightbulb className="text-primary" size={18} />
                                <p className="text-[11px] text-muted leading-relaxed">Ensure the area is well lit for better results.</p>
                            </div>
                            <div className="flex items-start gap-3 p-4 rounded-2xl bg-white/5 border border-white/10">
                                <Scan className="text-primary" size={18} />
                                <p className="text-[11px] text-muted leading-relaxed">Center the QR code inside the frame.</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
