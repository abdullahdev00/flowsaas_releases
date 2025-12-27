import React from 'react';

interface DispatchOrderDetailsModalProps {
    order: any;
    onClose: () => void;
}

export const DispatchOrderDetailsModal: React.FC<DispatchOrderDetailsModalProps> = ({ order, onClose }) => {
    const contactInfo = order.contactInfo;
    const [copiedId, setCopiedId] = React.useState<string | null>(null);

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
            <div className="absolute inset-0 bg-black/90 backdrop-blur-md" onClick={onClose}></div>

            <div className="relative bg-[#111111] border border-white/10 w-full max-w-md rounded-[2.5rem] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.8)] animate-in zoom-in-95 duration-300">
                {/* Header */}
                <div className="p-8 pb-4 flex justify-between items-start">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Order Protocol</span>
                            <span className="text-primary font-black text-xs">#{order.orderNumber || order.id.slice(-6).toUpperCase()}</span>
                        </div>
                        <h2 className="text-2xl font-black text-white uppercase tracking-tighter">Delivery Intelligence</h2>
                    </div>
                    <button onClick={onClose} className="size-10 flex items-center justify-center bg-white/5 rounded-full text-gray-500 hover:text-white transition-colors cursor-pointer">
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>

                <div className="p-8 pt-4 space-y-6">
                    {/* Customer Info Card */}
                    <div className="bg-white/5 rounded-3xl p-6 border border-white/5 space-y-5">
                        <div className="flex items-center gap-4">
                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                                <span className="material-symbols-outlined text-2xl">person</span>
                            </div>
                            <div className="flex flex-col">
                                <span className="text-xs font-black text-gray-500 uppercase tracking-widest leading-none mb-1">Customer Name</span>
                                <span className="text-lg font-black text-white uppercase tracking-tight">{contactInfo?.fullName || 'Guest Customer'}</span>
                            </div>
                        </div>

                        {phone && (
                            <div className="flex items-center justify-between p-3 bg-black/20 rounded-2xl border border-white/5">
                                <div className="flex items-center gap-3">
                                    <span className="material-symbols-outlined text-gray-500 text-sm">call</span>
                                    <span className="text-xs font-bold text-gray-300 tracking-widest">{phone}</span>
                                </div>
                                <button
                                    onClick={() => copyToClipboard(phone, 'phone')}
                                    className="size-8 flex items-center justify-center bg-white/5 rounded-lg text-gray-400 hover:text-primary transition-colors cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-sm">
                                        {copiedId === 'phone' ? 'check' : 'content_copy'}
                                    </span>
                                </button>
                            </div>
                        )}

                        {contactInfo?.whatsappNumber && (
                            <div className="flex items-center justify-between p-3 bg-black/20 rounded-2xl border border-white/5">
                                <div className="flex items-center gap-3">
                                    <span className="material-symbols-outlined text-gray-500 text-sm">chat</span>
                                    <span className="text-xs font-bold text-gray-300 tracking-widest">{contactInfo.whatsappNumber}</span>
                                </div>
                                <button
                                    onClick={() => copyToClipboard(contactInfo.whatsappNumber, 'wa')}
                                    className="size-8 flex items-center justify-center bg-white/5 rounded-lg text-gray-400 hover:text-primary transition-colors cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-sm">
                                        {copiedId === 'wa' ? 'check' : 'content_copy'}
                                    </span>
                                </button>
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-3">
                            {/* Call Button */}
                            <a
                                href={`tel:${phone}`}
                                className="flex flex-col items-center justify-center gap-2 bg-green-500/10 hover:bg-green-500/20 border border-green-500/20 p-4 rounded-2xl transition-all group"
                            >
                                <span className="material-symbols-outlined text-green-500 text-2xl group-hover:scale-110 transition-transform">call</span>
                                <span className="text-[9px] font-black text-green-500 uppercase tracking-widest">Call Now</span>
                            </a>

                            {/* WhatsApp Button */}
                            <a
                                href={`https://wa.me/${whatsapp?.replace(/\D/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex flex-col items-center justify-center gap-2 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 p-4 rounded-2xl transition-all group"
                            >
                                <span className="material-symbols-outlined text-emerald-500 text-2xl group-hover:scale-110 transition-transform">chat</span>
                                <span className="text-[9px] font-black text-emerald-500 uppercase tracking-widest">WhatsApp</span>
                            </a>
                        </div>
                    </div>

                    {/* Address Card */}
                    {order.deliveryMethod === 'delivery' && (
                        <div className="bg-blue-500/5 rounded-3xl p-6 border border-blue-500/10 space-y-3">
                            <div className="flex items-center gap-2 border-b border-blue-500/10 pb-3 mb-2">
                                <span className="material-symbols-outlined text-blue-500 text-sm">location_on</span>
                                <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Shipping Destination</span>
                            </div>
                            <p className="text-sm text-gray-300 font-bold leading-relaxed italic uppercase tracking-tight">
                                {order.shippingAddress || contactInfo?.address || 'No address provided'}
                            </p>
                        </div>
                    )}

                    {/* Quick Stats */}
                    <div className="grid grid-cols-3 gap-3">
                        <div className="bg-black/40 p-3 rounded-2xl border border-white/5 text-center">
                            <span className="text-[8px] text-gray-600 font-black uppercase tracking-widest block mb-1">Items</span>
                            <span className="text-xs font-black text-white">{order.items.reduce((acc: number, item: any) => acc + item.quantity, 0)}</span>
                        </div>
                        <div className="bg-black/40 p-3 rounded-2xl border border-white/5 text-center">
                            <span className="text-[8px] text-gray-600 font-black uppercase tracking-widest block mb-1">Total</span>
                            <span className="text-xs font-black text-primary">{order.total.toFixed(0)}</span>
                        </div>
                        <div className="bg-black/40 p-3 rounded-2xl border border-white/5 text-center">
                            <span className="text-[8px] text-gray-600 font-black uppercase tracking-widest block mb-1">Type</span>
                            <span className="text-[9px] font-black text-white uppercase tracking-tighter">{order.deliveryMethod}</span>
                        </div>
                    </div>
                </div>

                <div className="p-8 pt-0">
                    <button
                        onClick={onClose}
                        className="w-full py-4 bg-white/5 hover:bg-white/10 text-gray-500 font-black uppercase text-[10px] tracking-widest rounded-2xl transition-all border border-white/5 cursor-pointer"
                    >
                        Close Portal
                    </button>
                </div>
            </div>
        </div>
    );
};
