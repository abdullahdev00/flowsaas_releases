import React, { useState } from 'react';
import { X, User, Phone, Check, Copy, MessageSquare, MapPin } from 'lucide-react';

interface DispatchOrderDetailsModalProps {
    order: any;
    onClose: () => void;
}

export const DispatchOrderDetailsModal: React.FC<DispatchOrderDetailsModalProps> = ({ order, onClose }) => {
    const contactInfo = order.contactInfo;
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const copyToClipboard = (text: string, id: string) => {
        if (!text) return;
        navigator.clipboard.writeText(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    const phone = contactInfo?.phone || contactInfo?.phoneNumber;
    const whatsapp = contactInfo?.whatsappNumber || phone;

    return (
        <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4"
            onClick={(e) => e.stopPropagation()}
        >
            <div className="absolute inset-0 bg-dark/90 backdrop-blur-md" onClick={onClose}></div>

            <div className="relative bg-surface border border-border-subtle w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.8)] animate-in zoom-in-95 duration-300">
                {/* Header */}
                <div className="p-8 pb-4 flex justify-between items-start">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Order Protocol</span>
                            <span className="text-primary font-black text-xs">#{order.orderNumber || order.id.slice(-6).toUpperCase()}</span>
                        </div>
                        <h2 className="text-2xl font-black text-text-main uppercase tracking-tighter">Delivery Intelligence</h2>
                    </div>
                    <button onClick={onClose} className="size-10 flex items-center justify-center bg-surface-light rounded-full text-text-muted hover:text-text-main transition-colors cursor-pointer">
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
                                {/* Call Button */}
                                <div className="relative group">
                                    <a
                                        href={`tel:${phone}`}
                                        className="flex flex-col items-center justify-center gap-2 bg-green-500/10 hover:bg-green-500/20 border border-green-500/20 p-5 rounded-3xl transition-all h-full"
                                    >
                                        <Phone className="size-8 text-green-500 group-hover:scale-110 transition-transform" />
                                        <span className="text-[10px] font-black text-green-500 uppercase tracking-widest">Call Now</span>
                                    </a>
                                    <button
                                        onClick={() => copyToClipboard(phone || '', 'phone')}
                                        className="absolute top-2 right-2 size-7 bg-surface backdrop-blur-md rounded-lg flex items-center justify-center text-green-500/50 hover:text-green-500 transition-colors cursor-pointer border border-border-subtle"
                                    >
                                        {copiedId === 'phone' ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                                    </button>
                                </div>

                                {/* WhatsApp Button */}
                                <div className="relative group">
                                    <a
                                        href={`https://wa.me/${whatsapp?.replace(/\D/g, '')}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex flex-col items-center justify-center gap-2 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 p-5 rounded-3xl transition-all h-full"
                                    >
                                        <MessageSquare className="size-8 text-emerald-500 group-hover:scale-110 transition-transform" />
                                        <span className="text-[10px] font-black text-emerald-500 uppercase tracking-widest">WhatsApp</span>
                                    </a>
                                    <button
                                        onClick={() => copyToClipboard(whatsapp || '', 'wa')}
                                        className="absolute top-2 right-2 size-7 bg-surface backdrop-blur-md rounded-lg flex items-center justify-center text-emerald-500/50 hover:text-emerald-500 transition-colors cursor-pointer border border-border-subtle"
                                    >
                                        {copiedId === 'wa' ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Address Card */}
                        {order.deliveryMethod === 'delivery' && (
                            <div className="bg-blue-500/5 rounded-3xl p-6 border border-blue-500/10 space-y-3">
                                <div className="flex items-center gap-2 border-b border-blue-500/10 pb-3 mb-2">
                                    <MapPin className="size-4 text-blue-500" />
                                    <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Shipping Destination</span>
                                </div>
                                <p className="text-sm text-text-main font-bold leading-relaxed italic uppercase tracking-tight">
                                    {order.shippingAddress || contactInfo?.address || 'No address provided'}
                                </p>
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
        </div>
    );
};
