import { Link } from 'react-router-dom';
import { Check, Armchair, Banknote, Store, Truck } from 'lucide-react';
import Barcode from 'react-barcode';

interface OrderSuccessProps {
    orderId: string;
    orderNumber?: string;
    deliveryMethod: string;
    tableNumber?: string | null;
    isCounterOrder?: boolean;
}

export default function OrderSuccess({ orderId, orderNumber, deliveryMethod, tableNumber, isCounterOrder }: OrderSuccessProps) {
    return (
        <div className="w-full flex flex-col items-center justify-center py-6 md:py-12 animate-in fade-in slide-in-from-bottom-8 duration-1000 px-4 overflow-x-hidden">
            {/* Header Area */}
            <div className="flex flex-col items-center mb-8 text-center">
                <div className="size-16 md:size-20 bg-primary rounded-full flex items-center justify-center mb-6 shadow-[0_0_50px_rgba(var(--brand-primary-rgb),0.3)] border-4 border-white/10">
                    <Check size={30} className="text-white font-black" />
                </div>
                <h1 className="text-4xl md:text-7xl font-black text-white tracking-tighter uppercase leading-none">
                    ORDER <span className="text-primary italic">PLACED!</span>
                </h1>
                <p className="text-muted text-[10px] font-black uppercase tracking-[0.5em] mt-3 opacity-40 italic">Transaction ID: #{orderId.slice(-8).toUpperCase()}</p>
            </div>

            {/* Premium Ticket Container */}
            <div className="w-full max-w-[400px] relative mb-10 transform transition-all duration-500">
                {/* Punch Holes Effect */}
                <div className="absolute top-1/2 -left-3 -translate-y-1/2 size-6 bg-dark rounded-full z-20 border-r border-dark/5 hidden sm:block"></div>
                <div className="absolute top-1/2 -right-3 -translate-y-1/2 size-6 bg-dark rounded-full z-20 border-l border-dark/5 hidden sm:block"></div>

                {/* Top Section */}
                <div className="bg-surface rounded-t-[32px] md:rounded-t-[40px] p-6 md:p-8 border border-dark/5 relative overflow-hidden">
                    <div className="flex flex-col items-center relative z-10">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.4em] mb-4">Boarding Pass</span>
                        <div className="text-6xl md:text-8xl font-black text-main tracking-tighter mb-2">
                            #{orderNumber || '---'}
                        </div>
                        <div className="flex items-center gap-2 bg-dark/5 px-4 py-1.5 rounded-full border border-dark/5 mb-2">
                            <span className="size-2 bg-green-500 rounded-full animate-pulse"></span>
                            <span className="text-[10px] font-black text-main uppercase tracking-widest">Kitchen Confirmed</span>
                        </div>
                    </div>
                </div>

                {/* Perforated Divider */}
                <div className="relative h-px bg-transparent flex justify-center items-center overflow-hidden">
                    <div className="absolute inset-0 bg-surface border-x border-dark/5"></div>
                    <div className="w-full h-px border-t-2 border-dashed border-dark/10 relative z-10 px-4"></div>
                </div>

                {/* Bottom Section (Barcode Area) */}
                <div className="bg-surface rounded-b-[24px] md:rounded-b-[32px] p-6 md:p-8 border border-dark/5 relative -mt-[1px]">
                    <div className="flex flex-col items-center gap-6 md:gap-8">
                        {/* High-Visibility Barcode Section */}
                        <div className="w-full bg-white p-2 md:p-2 rounded-3xl flex flex-col items-center justify-center shadow-xl border border-dark/5 overflow-hidden">
                            <div className="w-full flex justify-center">
                                <Barcode
                                    value={orderId}
                                    width={2}
                                    height={140}
                                    background="#ffffff"
                                    lineColor="#000000"
                                    margin={0}
                                    displayValue={false}
                                />
                            </div>
                        </div>

                        {/* Meta Info */}
                        <div className="w-full grid grid-cols-2 gap-3 md:gap-4">
                            <div className="border border-dark/5 bg-dark/5 p-3 md:p-4 rounded-xl md:rounded-2xl flex flex-col gap-1">
                                <span className="text-[8px] font-black text-muted uppercase tracking-widest leading-none">Protocol</span>
                                <div className="flex items-center gap-2 mt-1">
                                    <div className="text-primary shrink-0">
                                        {deliveryMethod === 'dine_in' ? <Armchair size={12} /> :
                                            deliveryMethod === 'kiosk' ? <Banknote size={12} /> :
                                                deliveryMethod === 'pickup' ? <Store size={12} /> : <Truck size={12} />}
                                    </div>
                                    <span className="text-[9px] md:text-[10px] font-black text-main uppercase tracking-tight truncate">
                                        {deliveryMethod === 'kiosk' ? 'Counter' : deliveryMethod}
                                    </span>
                                </div>
                            </div>
                            <div className="border border-dark/5 bg-dark/5 p-3 md:p-4 rounded-xl md:rounded-2xl flex flex-col gap-1">
                                <span className="text-[8px] font-black text-muted uppercase tracking-widest leading-none">Service</span>
                                <span className="text-[9px] md:text-[10px] font-black text-main uppercase tracking-tight mt-1 truncate">
                                    {deliveryMethod === 'dine_in' ? `Table ${tableNumber}` : 'Priority Prep'}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Instruction Text */}
            <p className="text-muted text-xs md:text-sm text-center max-w-[280px] mb-10 font-medium leading-relaxed px-4">
                {isCounterOrder
                    ? 'Aap ka order mehfooz kar liya gaya hai. Baraye meharbani Counter par ja kar payment karein.'
                    : 'We’ve received your order and started preparing your fresh meal. You will receive updates shortly.'}
            </p>

            {/* Final Navigation Area */}
            <div className="flex flex-col gap-4 w-full max-w-xs px-4">
                <Link
                    to="/profile"
                    className="h-14 md:h-16 bg-primary text-white flex items-center justify-center rounded-full font-black uppercase text-xs tracking-widest shadow-xl active:scale-95 transition-all"
                >
                    Track Live Position
                </Link>
                <Link
                    to="/menu"
                    className="h-14 md:h-16 bg-surface text-main flex items-center justify-center rounded-full font-black uppercase text-xs tracking-widest border border-dark/10 active:scale-95 transition-all"
                >
                    Back to Menu
                </Link>
            </div>


        </div>
    );
}
