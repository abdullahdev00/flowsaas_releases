import { useState, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { MockupConfig } from './types';

interface QRDesignModalProps {
    onClose: () => void;
    config: MockupConfig | null;
    onSave: (newConfig: MockupConfig) => Promise<void>;
}

export default function QRDesignModal({ onClose, config, onSave }: QRDesignModalProps) {
    const [mockup, setMockup] = useState(config?.imageUrl || '');
    const [qrSize, setQrSize] = useState(config?.qrSize || 20);
    const [pos, setPos] = useState({ x: config?.qrX || 50, y: config?.qrY || 50 });
    const [isDragging, setIsDragging] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const imgRef = useRef<HTMLImageElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => setMockup(e.target?.result as string);
            reader.readAsDataURL(file);
        }
    };

    const updatePosition = (clientX: number, clientY: number) => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();

        let x = ((clientX - rect.left) / rect.width) * 100;
        let y = ((clientY - rect.top) / rect.height) * 100;

        const halfW = qrSize / 2;
        const halfHPixels = (qrSize / 100) * rect.width / 2;
        const halfHPercent = (halfHPixels / rect.height) * 100;

        x = Math.max(halfW, Math.min(100 - halfW, x));
        y = Math.max(halfHPercent, Math.min(100 - halfHPercent, y));

        setPos({ x, y });
    };

    const handleMouseDown = (e: React.MouseEvent) => {
        setIsDragging(true);
        updatePosition(e.clientX, e.clientY);
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        if (isDragging) {
            updatePosition(e.clientX, e.clientY);
        }
    };

    const handleMouseUp = () => {
        setIsDragging(false);
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await onSave({ imageUrl: mockup, qrSize, qrX: pos.x, qrY: pos.y });
            onClose();
        } catch (err) {
            console.error(err);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4" onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}>
            <div className="absolute inset-0 bg-black/98 backdrop-blur-3xl" onClick={onClose}></div>
            <div className="relative bg-[#050505] border border-white/10 w-full max-w-7xl rounded-[2rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
                <div className="flex flex-col lg:flex-row h-[90vh]">
                    {/* Preview Area */}
                    <div className="flex-1 bg-[#000] overflow-auto relative p-10 flex items-start justify-center cursor-crosshair">
                        {mockup ? (
                            <div
                                ref={containerRef}
                                className="relative select-none shadow-[0_0_100px_rgba(0,0,0,0.8)] border border-white/10 inline-block"
                                onMouseDown={handleMouseDown}
                                onMouseMove={handleMouseMove}
                            >
                                <img
                                    ref={imgRef}
                                    src={mockup}
                                    alt="Mockup"
                                    className="block max-w-none pointer-events-none"
                                />

                                <div
                                    className={`absolute flex flex-col items-center justify-center pointer-events-none transform -translate-x-1/2 -translate-y-1/2 overflow-hidden transition-all duration-200 ${isDragging ? 'ring-4 ring-primary bg-white shadow-2xl scale-105' : 'ring-2 ring-primary/50 bg-white shadow-xl'
                                        }`}
                                    style={{
                                        left: `${pos.x}%`,
                                        top: `${pos.y}%`,
                                        width: `${qrSize}%`,
                                        aspectRatio: '1/1'
                                    }}
                                >
                                    <div className="w-full h-full p-[10%] flex flex-col items-center justify-center bg-white shadow-inner">
                                        <div className="w-full h-full text-black">
                                            <QRCodeSVG
                                                value="https://hafizsons.com"
                                                size={1024}
                                                level="H"
                                                className="w-full h-full"
                                            />
                                        </div>
                                    </div>

                                    <div className={`absolute inset-0 bg-primary/30 flex items-center justify-center transition-opacity ${isDragging ? 'opacity-100' : 'opacity-0'}`}>
                                        <div className="bg-black text-white px-3 py-1.5 rounded-full text-[10px] font-black font-mono shadow-2xl">
                                            {Math.round(pos.x)}%, {Math.round(pos.y)}%
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="h-full flex flex-col items-center justify-center gap-6 text-gray-700">
                                <span className="material-symbols-outlined text-9xl animate-pulse">landscape</span>
                                <div className="text-center">
                                    <p className="text-xl font-black text-white uppercase tracking-[0.2em] mb-2">Editor Ready</p>
                                    <p className="text-sm font-medium text-gray-500">Upload high-res design to start branding</p>
                                </div>
                            </div>
                        )}

                        <div className="fixed lg:absolute top-8 left-8 flex items-center gap-4 bg-black/60 backdrop-blur-2xl p-4 rounded-2xl border border-white/10 shadow-2xl z-10">
                            <div className="size-10 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/30">
                                <span className="material-symbols-outlined text-primary text-xl">zoom_out_map</span>
                            </div>
                            <div>
                                <p className="text-[10px] font-black text-white uppercase tracking-widest">Real-Size Canvas</p>
                                <p className="text-[9px] font-bold text-gray-400">Scroll to explore large designs</p>
                            </div>
                        </div>
                    </div>

                    {/* Controls */}
                    <div className="w-full lg:w-[400px] bg-[#0a0a0a] border-l border-white/5 h-full flex flex-col shadow-2xl z-20">
                        <div className="p-10 border-b border-white/5">
                            <h3 className="text-2xl font-black text-white uppercase tracking-tighter mb-1">Branding Studio</h3>
                            <p className="text-gray-500 text-[10px] font-bold uppercase tracking-widest">Global Table Configuration</p>
                        </div>

                        <div className="flex-1 overflow-y-auto p-10 space-y-12 custom-scrollbar">
                            <div className="space-y-4">
                                <div className="flex items-center gap-3">
                                    <span className="size-6 rounded-full bg-primary text-black text-[10px] font-black flex items-center justify-center">1</span>
                                    <span className="text-xs font-black text-gray-400 uppercase tracking-widest">Mockup Upload</span>
                                </div>
                                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" id="mockup-file" />
                                <label
                                    htmlFor="mockup-file"
                                    className="w-full h-24 bg-black border-2 border-dashed border-white/10 rounded-3xl flex flex-col items-center justify-center cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-all group"
                                >
                                    <div className="flex items-center gap-3">
                                        <span className="material-symbols-outlined text-primary group-hover:scale-110 transition-transform">add_a_photo</span>
                                        <span className="text-sm font-bold text-gray-300 group-hover:text-white">
                                            {mockup ? 'Change Design' : 'Select File'}
                                        </span>
                                    </div>
                                </label>
                            </div>

                            <div className="space-y-8">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <span className="size-6 rounded-full bg-primary text-black text-[10px] font-black flex items-center justify-center">2</span>
                                        <span className="text-xs font-black text-gray-400 uppercase tracking-widest">QR Size Control</span>
                                    </div>
                                    <span className="px-3 py-1.5 bg-primary/10 text-primary border border-primary/20 rounded-xl text-xs font-black">{qrSize}%</span>
                                </div>
                                <div className="space-y-4">
                                    <input
                                        type="range"
                                        min="2"
                                        max="60"
                                        step="0.1"
                                        value={qrSize}
                                        onChange={(e) => setQrSize(Number(e.target.value))}
                                        className="w-full accent-primary h-1 bg-black rounded-lg appearance-none cursor-pointer"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="p-10 bg-[#080808] border-t border-white/5 flex flex-col gap-3">
                            <button
                                onClick={onClose}
                                className="w-full py-4 text-gray-400 rounded-2xl font-black uppercase tracking-widest text-xs hover:text-white transition-all cursor-pointer"
                            >
                                Cancel Design
                            </button>
                            <button
                                disabled={!mockup || isSaving}
                                onClick={handleSave}
                                className="w-full py-5 bg-primary text-black rounded-2xl font-black uppercase tracking-widest text-xs hover:scale-[1.03] active:scale-95 transition-all cursor-pointer shadow-[0_15px_40px_rgba(var(--primary-rgb),0.3)] disabled:opacity-20 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                            >
                                {isSaving ? (
                                    <>
                                        <div className="size-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                                        <span>WAIT...</span>
                                    </>
                                ) : (
                                    'Apply Configuration'
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
