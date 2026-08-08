import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, User, Phone, Check, Copy, MessageSquare, MapPin } from 'lucide-react';
import { useConfig } from '../../context/ConfigContext';
import LocationPickerModal from './LocationPickerModal';

interface DispatchOrderDetailsModalProps {
    order: any;
    onClose: () => void;
    onToggleItemServed?: (orderId: string, itemIdx: number) => Promise<void>;
    onUpdateCustomerLocation?: (orderId: string, customerUid: string | undefined, customerPhone: string | undefined, coordinates: { lat: number; lng: number }) => Promise<void>;
}

export const DispatchOrderDetailsModal: React.FC<DispatchOrderDetailsModalProps> = ({ order, onClose, onToggleItemServed, onUpdateCustomerLocation }) => {
    const { features } = useConfig();
    const [isMapOpen, setIsMapOpen] = useState(false);
    
    const contactInfo = order.contactInfo;
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [loadingItems, setLoadingItems] = useState<Record<number, boolean>>({});

    const copyToClipboard = (text: string, id: string) => {
        if (!text) return;
        navigator.clipboard.writeText(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    const phone = contactInfo?.phone || contactInfo?.phoneNumber;
    const whatsapp = contactInfo?.whatsappNumber || phone;

    return createPortal(
        <div
            className="fixed inset-0 z-[1000] flex items-center justify-center p-4"
            onClick={(e) => e.stopPropagation()}
        >
            <div className="absolute inset-0 bg-dark/90 backdrop-blur-md" onClick={onClose}></div>

            <div className="relative bg-surface border border-border-subtle w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.8)] animate-in zoom-in-95 duration-300">
                {/* Header - Simplified */}
                <div className="p-8 pb-4 flex justify-between items-center border-b border-border-subtle/50">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                            <span className="text-xs font-black">#</span>
                        </div>
                        <h2 className="text-2xl font-black text-text-main tracking-tighter">
                            {order.orderNumber || order.id.slice(-6).toUpperCase()}
                        </h2>
                    </div>
                    <button onClick={onClose} className="size-10 flex items-center justify-center bg-surface-light rounded-full text-text-muted hover:text-text-main transition-colors cursor-pointer border border-border-subtle">
                        <X className="size-5" />
                    </button>
                </div>

                <div className="max-h-[70vh] overflow-y-auto no-scrollbar scroll-smooth">
                    <div className="p-8 pt-4 space-y-6">
                        {/* Customer Info Card */}
                        <div className="bg-surface-light rounded-3xl p-6 border border-border-subtle space-y-6">
                            <div className="flex items-center gap-4">
                                <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                                    <User className="size-6" />
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-xs font-black text-text-muted uppercase tracking-widest leading-none mb-1">Customer Name</span>
                                    <span className="text-lg font-black text-text-main uppercase tracking-tight">{contactInfo?.fullName || 'Guest Customer'}</span>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                {/* Call Button - Resized */}
                                <div className="relative group">
                                    <a
                                        href={`tel:${phone}`}
                                        className="flex items-center gap-3 bg-green-500/10 hover:bg-green-500/20 border border-green-500/20 p-4 rounded-2xl transition-all"
                                    >
                                        <div className="size-8 rounded-xl bg-green-500 flex items-center justify-center text-white shadow-lg shadow-green-500/20">
                                            <Phone className="size-4" />
                                        </div>
                                        <span className="text-[10px] font-black text-green-500 uppercase tracking-widest">Call</span>
                                    </a>
                                    <button
                                        onClick={() => copyToClipboard(phone || '', 'phone')}
                                        className="absolute top-2 right-2 size-6 bg-surface/50 backdrop-blur-md rounded-lg flex items-center justify-center text-green-500/50 hover:text-green-500 transition-colors cursor-pointer border border-border-subtle"
                                    >
                                        {copiedId === 'phone' ? <Check className="size-3" /> : <Copy className="size-3" />}
                                    </button>
                                </div>

                                {/* WhatsApp Button - Resized */}
                                <div className="relative group">
                                    <a
                                        href={`https://wa.me/${whatsapp?.replace(/\D/g, '')}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-3 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 p-4 rounded-2xl transition-all"
                                    >
                                        <div className="size-8 rounded-xl bg-emerald-500 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20">
                                            <MessageSquare className="size-4" />
                                        </div>
                                        <span className="text-[10px] font-black text-emerald-500 uppercase tracking-widest">Chat</span>
                                    </a>
                                    <button
                                        onClick={() => copyToClipboard(whatsapp || '', 'wa')}
                                        className="absolute top-2 right-2 size-6 bg-surface/50 backdrop-blur-md rounded-lg flex items-center justify-center text-emerald-500/50 hover:text-emerald-500 transition-colors cursor-pointer border border-border-subtle"
                                    >
                                        {copiedId === 'wa' ? <Check className="size-3" /> : <Copy className="size-3" />}
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Address Card */}
                        {order.deliveryMethod === 'delivery' && (
                            <div className="bg-blue-500/5 rounded-3xl p-6 border border-blue-500/10 space-y-4">
                                <div className="flex items-center justify-between border-b border-blue-500/10 pb-3 mb-2">
                                    <div className="flex items-center gap-2">
                                        <MapPin className="size-4 text-blue-500" />
                                        <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Shipping Destination</span>
                                    </div>
                                    {features.riderLocationPinning && (
                                        <button
                                            onClick={() => setIsMapOpen(true)}
                                            className="px-2.5 py-1 bg-surface-lighter hover:bg-surface-light border border-border-subtle rounded-lg text-[9px] font-black uppercase tracking-wider text-primary cursor-pointer transition-all flex items-center gap-1"
                                        >
                                            <MapPin className="size-3" />
                                            {order.coordinates ? 'Re-pin' : 'Pin GPS'}
                                        </button>
                                    )}
                                </div>
                                <p className="text-sm text-text-main font-bold leading-relaxed italic uppercase tracking-tight">
                                    {order.shippingAddress || contactInfo?.address || 'No address provided'}
                                </p>
                                {order.coordinates && (
                                    <div className="flex items-center justify-between gap-2 p-3 bg-surface/50 border border-border-subtle rounded-2xl">
                                        <span className="text-[9px] text-text-muted font-bold tracking-widest font-mono uppercase truncate">
                                            Coords: {order.coordinates.lat.toFixed(6)}, {order.coordinates.lng.toFixed(6)}
                                        </span>
                                        <button
                                            onClick={() => {
                                                window.open(`https://www.google.com/maps/dir/?api=1&destination=${order.coordinates.lat},${order.coordinates.lng}`, '_blank');
                                            }}
                                            className="px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-[9px] font-black uppercase tracking-widest cursor-pointer transition-all flex items-center gap-1 shadow-md shadow-blue-500/10"
                                        >
                                            Map
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Quick Stats */}
                        <div className="grid grid-cols-3 gap-3">
                            <div className="bg-surface-light p-3 rounded-2xl border border-border-subtle text-center">
                                <span className="text-[8px] text-text-muted font-black uppercase tracking-widest block mb-1">Items</span>
                                <span className="text-xs font-black text-text-main">{order.items.reduce((acc: number, item: any) => acc + item.quantity, 0)}</span>
                            </div>
                            <div className="bg-surface-light p-3 rounded-2xl border border-border-subtle text-center">
                                <span className="text-[8px] text-text-muted font-black uppercase tracking-widest block mb-1">Total</span>
                                <span className="text-xs font-black text-primary">{order.total.toFixed(0)}</span>
                            </div>
                            <div className="bg-surface-light p-3 rounded-2xl border border-border-subtle text-center">
                                <span className="text-[8px] text-text-muted font-black uppercase tracking-widest block mb-1">Type</span>
                                <span className="text-[9px] font-black text-text-main uppercase tracking-tighter">{order.deliveryMethod}</span>
                            </div>
                        </div>

                        {/* Items Intelligence - Serve Tracking */}
                        <div className="space-y-4">
                            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                                <span className="text-[10px] font-black text-text-muted uppercase tracking-[0.2em]">Assembly Manifest</span>
                                <span className="text-[9px] font-black text-primary uppercase tracking-widest animate-pulse">Live Tracking</span>
                            </div>

                            <div className="space-y-2">
                                {order.items.map((item: any, idx: number) => (
                                    <div
                                        key={idx}
                                        className={`p-4 rounded-3xl border transition-all flex items-center justify-between gap-4 ${item.isServed
                                            ? 'bg-green-500/5 border-green-500/20 shadow-[0_0_20px_rgba(34,197,94,0.05)]'
                                            : item.isReady
                                                ? 'bg-primary/5 border-primary/20'
                                                : 'bg-surface-light border-border-subtle'
                                            }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className={`size-8 rounded-xl flex items-center justify-center font-black text-xs border ${item.isServed
                                                ? 'bg-green-500 border-green-600 text-white'
                                                : 'bg-surface border-border-subtle text-text-main'
                                                }`}>
                                                {item.servedQuantity && item.servedQuantity < item.quantity
                                                    ? `${item.servedQuantity} / ${item.quantity}`
                                                    : `${item.quantity}x`
                                                }
                                            </div>
                                            <div className="flex flex-col">
                                                <span className={`text-xs font-black uppercase tracking-tight ${item.isServed ? 'text-green-500' : 'text-text-main'}`}>
                                                    {item.title}
                                                </span>
                                                {item.selectedVariant && (
                                                    <span className="text-[8px] font-black text-primary/80 uppercase tracking-widest">
                                                        {item.selectedVariant.label}
                                                    </span>
                                                )}
                                                {item.selectedFlavor && (
                                                    <span className="text-[8px] font-black text-indigo-400 uppercase tracking-widest">
                                                        {item.selectedFlavor.label}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <button
                                            disabled={!item.isReady || loadingItems[idx] || !order.riderId}
                                            onClick={async (e) => {
                                                e.stopPropagation();
                                                setLoadingItems(prev => ({ ...prev, [idx]: true }));
                                                try {
                                                    await onToggleItemServed?.(order.id, idx);
                                                } finally {
                                                    setLoadingItems(prev => ({ ...prev, [idx]: false }));
                                                }
                                            }}
                                            className={`px-4 py-2 rounded-xl text-[8px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center min-w-[100px] ${item.isServed
                                                ? 'bg-green-500 text-white shadow-lg shadow-green-500/20'
                                                : (item.isReady && order.riderId)
                                                    ? 'bg-primary text-black hover:scale-105 active:scale-95 shadow-lg shadow-primary/20'
                                                    : 'bg-surface-lighter text-text-muted opacity-50 cursor-not-allowed'
                                                } ${loadingItems[idx] ? 'animate-pulse' : ''}`}
                                        >
                                            {loadingItems[idx] ? (
                                                <div className="size-3 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                                            ) : item.isServed ? (
                                                'Served'
                                            ) : !order.riderId ? (
                                                'Claim Order First'
                                            ) : item.isReady ? (
                                                (item.servedQuantity || 0) > 0 ? 'Deliver Next' : 'Deliver Now'
                                            ) : (
                                                'Cooking...'
                                            )}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="p-8 pt-0">
                    <button
                        onClick={onClose}
                        className="w-full py-4 bg-surface-light hover:bg-surface-lighter text-text-muted font-black uppercase text-[10px] tracking-widest rounded-2xl transition-all border border-border-subtle cursor-pointer"
                    >
                        Close Portal
                    </button>
                </div>
            </div>

            {isMapOpen && (
                <LocationPickerModal
                    isOpen={isMapOpen}
                    onClose={() => setIsMapOpen(false)}
                    initialCoords={order.coordinates}
                    onConfirm={async (coords) => {
                        if (onUpdateCustomerLocation) {
                            await onUpdateCustomerLocation(order.id, order.uid, phone, coords);
                        }
                    }}
                />
            )}
        </div>,
        document.body
    );
};
