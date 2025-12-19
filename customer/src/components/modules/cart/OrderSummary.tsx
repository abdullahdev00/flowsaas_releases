import { Link } from 'react-router-dom';
import { useCartStore } from '../../../store/useCartStore';

export default function OrderSummary() {
    const items = useCartStore(state => state.items);
    const subtotal = useCartStore(state => state.getTotalPrice());

    // Calculate values
    const taxRate = 0.085; // 8.5%
    const tax = subtotal * taxRate;
    const total = subtotal + tax;
    const totalItems = items.reduce((acc, item) => acc + item.quantity, 0);

    return (
        <div className="bg-surface p-6 sm:p-8 rounded-3xl border border-white/5 sticky top-32 shadow-2xl shadow-black/50">
            <h3 className="text-2xl font-black text-white mb-6">Order Summary</h3>

            <div className="space-y-4 mb-8">
                <div className="flex justify-between items-center text-gray-400">
                    <span>Subtotal ({totalItems} items)</span>
                    <span className="text-white font-medium">${subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center text-gray-400">
                    <span>Taxes ({(taxRate * 100).toFixed(1)}%)</span>
                    <span className="text-white font-medium">${tax.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center text-gray-400">
                    <span>Delivery Fee</span>
                    <span className="text-primary font-medium">Free</span>
                </div>
            </div>

            <div className="mb-8">
                <div className="relative">
                    <input
                        className="w-full bg-black/50 border border-white/10 rounded-full py-3 pl-5 pr-12 text-white placeholder-gray-600 focus:border-primary focus:ring-0 transition-colors outline-none"
                        placeholder="Promo Code"
                        type="text"
                    />
                    <button className="absolute right-2 top-1.5 bottom-1.5 px-4 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-full transition-colors">
                        APPLY
                    </button>
                </div>
            </div>

            <div className="h-px bg-white/10 w-full mb-6"></div>

            <div className="flex justify-between items-end mb-8">
                <span className="text-white font-bold text-lg">Total</span>
                <div className="flex flex-col items-end">
                    <span className="text-3xl font-black text-primary leading-none">${total.toFixed(2)}</span>
                </div>
            </div>

            <Link to="/checkout" className={`flex items-center justify-center w-full h-14 rounded-full bg-gradient-to-r from-primary to-primary-light hover:from-primary-light hover:to-primary text-black font-extrabold text-lg shadow-[0_0_20px_rgba(212,175,55,0.3)] hover:shadow-[0_0_30px_rgba(212,175,55,0.5)] transition-all transform hover:scale-[1.02] mb-4 cursor-pointer ${items.length === 0 ? 'opacity-50 pointer-events-none' : ''}`}>
                Proceed to Checkout
            </Link>

            <div className="flex items-center justify-center gap-2 mb-6">
                <span className="material-symbols-outlined text-gray-500 text-sm">lock</span>
                <span className="text-xs text-gray-500">Secure 256-bit SSL Encrypted Checkout</span>
            </div>

            <Link to="/menu" className="block w-full text-center text-gray-400 hover:text-white text-sm font-bold uppercase tracking-widest transition-colors py-2 border border-transparent hover:border-white/10 rounded-full">
                <span className="material-symbols-outlined align-middle text-lg mr-1">arrow_back</span> Continue Shopping
            </Link>
        </div>
    );
}
