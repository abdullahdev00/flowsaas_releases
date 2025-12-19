import { Link } from 'react-router-dom';
import CartItem from '../components/modules/cart/CartItem';
import OrderSummary from '../components/modules/cart/OrderSummary';
import { useCartStore } from '../store/useCartStore';

export default function Cart() {
    const items = useCartStore(state => state.items);

    return (
        <div className="w-full relative">
            <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/5 rounded-full blur-[120px] pointer-events-none z-0"></div>

            <div className="w-full max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40 py-12 md:py-16 relative z-10">
                <h1 className="text-4xl md:text-5xl lg:text-6xl font-black text-white leading-tight">
                    Your <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-[#F5E08C] to-primary">Selection</span>
                </h1>
                <p className="text-gray-400 mt-4 text-lg">Review your chosen dishes before proceeding to secure checkout.</p>
            </div>

            <div className="w-full max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40 pb-24 relative z-10">
                {items.length === 0 ? (
                    <div className="text-center py-20 bg-surface/50 rounded-3xl border border-dashed border-white/10">
                        <span className="material-symbols-outlined text-6xl text-gray-600 mb-4">shopping_cart_off</span>
                        <h2 className="text-2xl font-bold text-white mb-2">Your Cart is Empty</h2>
                        <p className="text-gray-400 mb-8">Looks like you haven't added any delicious items yet.</p>
                        <Link to="/menu" className="inline-flex items-center gap-2 bg-primary text-black px-8 py-3 rounded-full font-bold hover:bg-white transition-colors">
                            Browse Menu
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
                        <div className="lg:col-span-8 flex flex-col gap-6">
                            <div className="hidden sm:flex justify-between items-center pb-4 border-b border-white/5 text-gray-500 text-sm font-bold tracking-wider uppercase">
                                <span>Item Details</span>
                                <div className="flex gap-16 pr-8">
                                    <span>Quantity</span>
                                    <span>Price</span>
                                </div>
                            </div>

                            {items.map(item => (
                                <CartItem key={item.id} item={item} />
                            ))}

                            <div className="mt-4">
                                <label className="block text-sm font-bold text-gray-400 mb-2 uppercase tracking-wide">Special Instructions</label>
                                <textarea className="w-full bg-surface border border-white/10 rounded-2xl p-4 text-white placeholder-gray-600 focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all resize-none h-32" placeholder="Allergies, gate codes, or special requests?"></textarea>
                            </div>


                        </div>

                        <div className="lg:col-span-4">
                            <OrderSummary />
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
