import { useNavigate } from 'react-router-dom';
import { useCartStore } from '../../../store/useCartStore';

interface CheckoutSummaryProps {
    deliveryMethod: 'delivery' | 'pickup';
    onPlaceOrder: () => void;
    isProcessing: boolean;
}

export default function CheckoutSummary({ deliveryMethod, onPlaceOrder, isProcessing }: CheckoutSummaryProps) {
    const navigate = useNavigate();
    const { items, getTotalPrice, updateQuantity } = useCartStore();

    const subtotal = getTotalPrice();
    const deliveryFee = deliveryMethod === 'delivery' ? 5 : 0;
    const tax = subtotal * 0.05; // 5% tax
    const total = subtotal + deliveryFee + tax;

    if (items.length === 0) {
        return (
            <div className="sticky top-28 flex flex-col gap-6 bg-surface p-8 rounded-2xl border border-white/5 shadow-lg items-center justify-center py-12">
                <span className="material-symbols-outlined text-gray-600 text-6xl mb-4">shopping_cart_off</span>
                <p className="text-gray-400 font-bold tracking-widest uppercase text-sm">Cart is empty</p>
                <button
                    onClick={() => navigate('/menu')}
                    className="mt-4 text-primary font-black uppercase text-xs hover:underline"
                >
                    Back to Menu
                </button>
            </div>
        );
    }

    return (
        <div className="sticky top-28 flex flex-col gap-6 bg-surface p-8 rounded-2xl border border-white/5 shadow-lg shadow-black/50">
            <div className="flex justify-between items-center border-b border-white/10 pb-5">
                <h3 className="text-2xl font-bold text-white">Order Summary</h3>
                <button
                    onClick={() => navigate('/cart')}
                    className="text-primary text-sm font-bold hover:text-primary-light transition-colors tracking-wide uppercase cursor-pointer"
                >
                    Edit Cart
                </button>
            </div>

            <div className="flex flex-col gap-6 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                {items.map((item) => (
                    <div key={`${item.id}-${item.notes}`} className="flex gap-4 items-center group">
                        <div className="size-20 rounded-xl bg-dark overflow-hidden shrink-0 border border-white/5 relative">
                            <div className="absolute inset-0 bg-black/10 group-hover:bg-transparent transition-all"></div>
                            <img className="w-full h-full object-cover" alt={item.title} src={item.imageUrl} />
                        </div>
                        <div className="flex-1">
                            <div className="flex justify-between items-start mb-1">
                                <h4 className="font-bold text-white text-base line-clamp-1">{item.title}</h4>
                                <span className="font-bold text-primary text-base">${(item.price * item.quantity).toFixed(2)}</span>
                            </div>
                            {item.notes && (
                                <p className="text-xs text-gray-500 mb-2 italic line-clamp-1">{item.notes}</p>
                            )}
                            <div className="flex items-center gap-3 mt-1">
                                <button
                                    onClick={() => updateQuantity(item.id, item.quantity - 1)}
                                    className="size-7 rounded-lg flex items-center justify-center bg-dark border border-white/10 hover:border-primary hover:text-primary text-white text-xs font-bold transition-all cursor-pointer"
                                >
                                    -
                                </button>
                                <span className="text-sm font-medium text-white">{item.quantity}</span>
                                <button
                                    onClick={() => updateQuantity(item.id, item.quantity + 1)}
                                    className="size-7 rounded-lg flex items-center justify-center bg-dark border border-white/10 hover:border-primary hover:text-primary text-white text-xs font-bold transition-all cursor-pointer"
                                >
                                    +
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            <div className="flex flex-col gap-4 pt-6 border-t border-white/10 text-sm text-gray-300">
                <div className="flex justify-between">
                    <span className="text-gray-500">Subtotal</span>
                    <span className="font-medium text-white">${subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                    <span className="text-gray-500">Delivery Fee</span>
                    <span className="font-medium text-white">
                        {deliveryMethod === 'delivery' ? `$${deliveryFee.toFixed(2)}` : 'FREE'}
                    </span>
                </div>
                <div className="flex justify-between">
                    <span className="text-gray-500">Tax (5%)</span>
                    <span className="font-medium text-white">${tax.toFixed(2)}</span>
                </div>

                <div className="flex justify-between mt-4 pt-5 border-t border-dashed border-white/20">
                    <span className="text-xl font-bold text-white">Total</span>
                    <span className="text-2xl font-black text-primary">${total.toFixed(2)}</span>
                </div>
            </div>

            <button
                onClick={onPlaceOrder}
                disabled={isProcessing}
                className={`w-full h-14 bg-gradient-to-r from-primary to-primary-light hover:from-primary-light hover:to-primary rounded-xl text-black font-bold text-lg shadow-[0_4px_20px_rgba(212,175,55,0.3)] hover:shadow-[0_6px_25px_rgba(212,175,55,0.5)] transition-all transform hover:-translate-y-0.5 flex items-center justify-center gap-3 group mt-2 cursor-pointer ${isProcessing ? 'opacity-70 cursor-wait' : ''}`}
            >
                {isProcessing ? (
                    <>
                        <div className="size-5 border-2 border-black/30 border-t-black rounded-full animate-spin"></div>
                        <span className="uppercase tracking-widest font-bold">Processing...</span>
                    </>
                ) : (
                    <>
                        <span className="uppercase tracking-widest font-bold">Place Order</span>
                        <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">arrow_forward</span>
                    </>
                )}
            </button>

            <p className="text-xs text-center text-gray-500 mt-[-5px]">
                By placing your order, you agree to our <a className="text-gray-400 underline hover:text-primary" href="#">Terms of Service</a> and confirm your data is correct.
            </p>
        </div>
    );
}
