import { Link } from 'react-router-dom';
import { useConfig } from '../../../context/ConfigContext';

interface OrderSuccessProps {
    orderId: string;
    orderNumber?: string;
    deliveryMethod: string;
    tableNumber?: string | null;
    isCounterOrder?: boolean;
}

export default function OrderSuccess({ orderId, orderNumber, deliveryMethod, tableNumber, isCounterOrder }: OrderSuccessProps) {
    const { branding } = useConfig();
    return (
        <div className="w-full flex flex-col items-center justify-center py-12 animate-in fade-in zoom-in duration-500">
            <div className="relative mb-8">
                <div className="size-24 bg-primary/20 rounded-full flex items-center justify-center animate-pulse">
                    <div className="size-16 bg-primary rounded-full flex items-center justify-center shadow-lg shadow-primary/40">
                        <span className="material-symbols-outlined text-white text-4xl font-bold">check</span>
                    </div>
                </div>
                <div className="absolute top-0 right-[-10px] size-6 bg-[#25D366] rounded-full border-4 border-dark flex items-center justify-center animate-bounce">
                    <span className="material-symbols-outlined text-[10px] text-white font-bold">chat</span>
                </div>
            </div>

            <h1 className="text-4xl md:text-5xl font-black text-main mb-2 tracking-tighter text-center uppercase">
                Order <span className="text-primary">Secured!</span>
            </h1>

            {orderNumber && (
                <div className="flex flex-col items-center mb-6">
                    <span className="text-[10px] font-black text-muted uppercase tracking-[0.3em] mb-1">Your Order Number</span>
                    <span className="text-5xl font-black text-white bg-white/5 border border-white/10 px-6 py-2 rounded-2xl shadow-xl">
                        #{orderNumber}
                    </span>
                </div>
            )}

            <p className="text-muted text-lg text-center max-w-md mb-8 leading-relaxed">
                {isCounterOrder
                    ? 'Aap ka order mehfooz kar liya gaya hai. Baraye meharbani Counter par ja kar payment karein taake aap ka order Kitchen mein bheja ja sakay.'
                    : deliveryMethod === 'dine-in'
                        ? `Brilliant! Your order is being prioritized for Table ${tableNumber}. Relax while our chefs work their magic.`
                        : 'We’ve received your order and started preparing your fresh meal. You will receive updates shortly.'}
            </p>

            <div className="w-full max-w-md bg-surface border border-dark/10 rounded-3xl p-6 shadow-xl mb-10 overflow-hidden relative">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary/0 via-primary to-primary/0"></div>
                <div className="flex flex-col gap-4">
                    <div className="flex justify-between items-center border-b border-dark/5 pb-3">
                        <span className="text-[10px] font-black text-muted uppercase tracking-[0.2em]">Transaction ID</span>
                        <span className="text-xs font-mono font-bold text-main">#{orderId.slice(-8).toUpperCase()}</span>
                    </div>
                    <div className="flex justify-between items-center">
                        <span className="text-[10px] font-black text-muted uppercase tracking-[0.2em]">Protocol</span>
                        <div className="flex items-center gap-1.5 bg-primary/10 px-2.5 py-1 rounded-full border border-primary/20">
                            <span className="material-symbols-outlined text-primary text-[14px]">
                                {deliveryMethod === 'dine-in' ? 'chair_alt' :
                                    deliveryMethod === 'kiosk' ? 'payments' :
                                        deliveryMethod === 'pickup' ? 'storefront' : 'local_shipping'}
                            </span>
                            <span className="text-[10px] font-black text-primary uppercase tracking-widest">
                                {deliveryMethod === 'kiosk' ? 'Counter Kiosk' : deliveryMethod}
                            </span>
                        </div>
                    </div>
                    {isCounterOrder && (
                        <div className="flex justify-between items-center border-t border-dark/5 pt-3">
                            <span className="text-[10px] font-black text-blue-400 uppercase tracking-[0.2em]">Next Step</span>
                            <div className="flex items-center gap-1.5 bg-blue-500/10 px-2.5 py-1 rounded-full border border-blue-500/20">
                                <span className="material-symbols-outlined text-blue-400 text-[14px]">payments</span>
                                <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Pay at Counter</span>
                            </div>
                        </div>
                    )}
                    {deliveryMethod === 'dine-in' && (
                        <div className="flex justify-between items-center">
                            <span className="text-[10px] font-black text-muted uppercase tracking-[0.2em]">Table Number</span>
                            <span className="text-sm font-black text-main">{tableNumber}</span>
                        </div>
                    )}
                </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 w-full max-w-sm px-4">
                <Link
                    to="/profile"
                    className="flex-1 min-h-[60px] bg-primary text-white flex items-center justify-center rounded-full font-black uppercase text-xs tracking-widest hover:scale-105 transition-all shadow-lg shadow-primary/20"
                >
                    Track Live Order
                </Link>
                <Link
                    to="/menu"
                    className="flex-1 min-h-[60px] bg-white/5 border border-white/10 text-main flex items-center justify-center rounded-full font-black uppercase text-xs tracking-widest hover:bg-white/10 transition-all"
                >
                    Order More
                </Link>
            </div>

            <p className="mt-12 text-[10px] font-bold text-muted uppercase tracking-widest opacity-40">
                {branding.restaurantName} • Culinary Excellence
            </p>
        </div>
    );
}
