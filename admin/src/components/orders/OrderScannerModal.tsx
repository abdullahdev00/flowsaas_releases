import { useState, useEffect, useRef } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { X, Search, Camera, Scan, AlertCircle, CheckCircle2 } from 'lucide-react';
import { db } from '../../firebase';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';

interface OrderScannerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onOrderFound: (order: any) => void;
}

export default function OrderScannerModal({ isOpen, onClose, onOrderFound }: OrderScannerModalProps) {
    const [scanMethod, setScanMethod] = useState<'camera' | 'manual'>('manual');
    const [manualInput, setManualInput] = useState('');
    const [isSearching, setIsSearching] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const scannerRef = useRef<Html5QrcodeScanner | null>(null);

    useEffect(() => {
        if (isOpen && scanMethod === 'manual') {
            setTimeout(() => inputRef.current?.focus(), 100);
        }

        if (isOpen && scanMethod === 'camera') {
            startCamera();
        } else {
            stopCamera();
        }

        return () => stopCamera();
    }, [isOpen, scanMethod]);

    const startCamera = () => {
        if (scannerRef.current) return;

        const scanner = new Html5QrcodeScanner(
            "reader",
            { fps: 10, qrbox: { width: 250, height: 250 } },
            /* verbose= */ false
        );

        scanner.render(onScanSuccess, onScanFailure);
        scannerRef.current = scanner;
    };

    const stopCamera = () => {
        if (scannerRef.current) {
            scannerRef.current.clear().catch(err => console.error("Failed to clear scanner", err));
            scannerRef.current = null;
        }
    };

    const onScanSuccess = (decodedText: string) => {
        handleSearch(decodedText);
    };

    const onScanFailure = () => {
        // Silently ignore failures as it scans continuously
    };

    const handleSearch = async (val: string) => {
        const cleanVal = val.trim().replace('#', '');
        if (!cleanVal) return;

        setIsSearching(true);
        setError(null);
        setSuccess(false);

        try {
            // 1. Try search by Doc ID first
            const orderDoc = await getDoc(doc(db, 'orders', cleanVal));
            if (orderDoc.exists()) {
                onOrderFound({ id: orderDoc.id, ...orderDoc.data() });
                setSuccess(true);
                playSuccessSound();
                setTimeout(onClose, 800);
                return;
            }

            // 2. Try search by Order Number
            const q = query(
                collection(db, 'orders'),
                where('orderNumber', '==', cleanVal.padStart(3, '0'))
            );
            const qNum = query(
                collection(db, 'orders'),
                where('orderNumber', '==', parseInt(cleanVal))
            );

            let snapshot = await getDocs(q);
            if (snapshot.empty) snapshot = await getDocs(qNum);

            if (!snapshot.empty) {
                const orderData = snapshot.docs[0];
                onOrderFound({ id: orderData.id, ...orderData.data() });
                setSuccess(true);
                playSuccessSound();
                setTimeout(onClose, 800);
            } else {
                setError("Order not found. Please try again or enter ID manually.");
            }
        } catch (err) {
            console.error(err);
            setError("Search failed. Check your connection.");
        } finally {
            setIsSearching(false);
            setManualInput('');
        }
    };

    const playSuccessSound = () => {
        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
        audio.play().catch(e => console.log('Audio blocked:', e));
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 md:p-6">
            <div className="absolute inset-0 bg-black/90 backdrop-blur-xl" onClick={onClose}></div>

            <div className={`relative bg-[#0a0a0a] border border-white/10 w-full max-w-xl rounded-[32px] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 ${success ? 'border-green-500/50 shadow-green-500/20' : ''}`}>

                {/* Header */}
                <div className="p-6 border-b border-white/5 flex justify-between items-center bg-surface">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                            <Scan size={20} />
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-white uppercase tracking-tighter">Order Matrix Scanner</h2>
                            <p className="text-[10px] text-gray-500 font-black uppercase tracking-widest opacity-60 italic leading-none mt-1">Real-time Doc-ID Extraction</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="size-10 flex items-center justify-center hover:bg-white/5 rounded-full text-gray-500 transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-8">
                    {/* Method Switcher */}
                    <div className="flex p-1 bg-white/5 rounded-2xl border border-white/5 mb-8">
                        <button
                            onClick={() => setScanMethod('manual')}
                            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all ${scanMethod === 'manual' ? 'bg-primary text-white shadow-xl' : 'text-gray-500 hover:text-white'}`}
                        >
                            <Search size={14} />
                            Hardware / Manual
                        </button>
                        <button
                            onClick={() => setScanMethod('camera')}
                            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all ${scanMethod === 'camera' ? 'bg-primary text-white shadow-xl' : 'text-gray-500 hover:text-white'}`}
                        >
                            <Camera size={14} />
                            Live Camera
                        </button>
                    </div>

                    <div className="min-h-[300px] flex flex-col items-center justify-center">
                        {scanMethod === 'manual' ? (
                            <div className="w-full space-y-6 text-center">
                                <div className="space-y-2">
                                    <h3 className="text-white font-black uppercase tracking-widest text-xs">Ready for Scan</h3>
                                    <p className="text-gray-500 text-[10px] max-w-[250px] mx-auto">Focus your hardware scanner or type the Document ID / Order Number below.</p>
                                </div>

                                <div className="relative group">
                                    <div className="absolute inset-0 bg-primary/20 blur-2xl opacity-0 group-focus-within:opacity-100 transition-opacity"></div>
                                    <input
                                        ref={inputRef}
                                        type="text"
                                        value={manualInput}
                                        onChange={(e) => setManualInput(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleSearch(manualInput)}
                                        placeholder="WAITING FOR SIGNAL..."
                                        className="relative w-full bg-[#111111] border border-white/10 rounded-2xl p-6 text-center text-2xl font-black tracking-tighter text-white placeholder:text-gray-800 focus:border-primary focus:outline-none transition-all uppercase"
                                    />
                                </div>

                                {isSearching && (
                                    <div className="flex items-center justify-center gap-3 py-4">
                                        <div className="size-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                                        <span className="text-[10px] font-black text-primary uppercase tracking-widest animate-pulse">Querying Database...</span>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="w-full">
                                <div id="reader" className="overflow-hidden rounded-2xl border border-white/10 bg-black"></div>
                                <p className="text-center text-[10px] text-gray-500 font-black uppercase tracking-widest mt-4 animate-pulse italic">
                                    Scanning Optical Data...
                                </p>
                            </div>
                        )}

                        {error && (
                            <div className="mt-8 flex items-center gap-3 p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-500 animate-in slide-in-from-top-2">
                                <AlertCircle size={18} className="shrink-0" />
                                <p className="text-xs font-black tracking-tight uppercase">{error}</p>
                            </div>
                        )}

                        {success && (
                            <div className="mt-8 flex flex-col items-center gap-2 text-green-500 animate-in zoom-in-90">
                                <CheckCircle2 size={48} className="animate-bounce" />
                                <p className="text-sm font-black tracking-tighter uppercase">Order Authenticated!</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer Tip */}
                <div className="p-4 bg-white/[0.02] border-t border-white/5 flex items-center justify-center gap-2">
                    <span className="text-[8px] font-black text-gray-600 uppercase tracking-widest italic">Supports Data Matrix, QR Code & Linear Barcodes</span>
                </div>

            </div>

            <style>{`
                #reader__scan_region {
                    background: transparent !important;
                }
                #reader__dashboard_section_csr button {
                    display: none !important;
                }
                #reader video {
                    width: 100% !important;
                    object-fit: cover !important;
                    border-radius: 12px;
                }
            `}</style>
        </div>
    );
}
