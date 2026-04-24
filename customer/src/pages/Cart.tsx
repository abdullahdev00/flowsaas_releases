import { Link } from 'react-router-dom';
import CartItem from '../components/modules/cart/CartItem';
import OrderSummary from '../components/modules/cart/OrderSummary';
import SuggestedDeals from '../components/modules/cart/SuggestedDeals';
import { useCartStore } from '../store/useCartStore';
import { Armchair, Banknote, ShoppingCart } from 'lucide-react';

export default function Cart() {
    const { items, kitchenInstructions, setKitchenInstructions, tableNumber, isCounterOrder } = useCartStore();

    return (
        <div className="w-full relative">
            <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/5 rounded-full blur-[120px] pointer-events-none z-0"></div>

            <div className="w-full max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40 py-12 md:py-16 relative z-10">
                <div className="flex flex-col gap-2">
                    <h1 className="text-2xl md:text-3xl lg:text-4xl font-black text-main leading-tight">
                        Your <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-primary-light to-primary">Selection</span>
                    </h1>
                    {tableNumber && (
                        <div className={`flex items-center gap-2 border w-fit px-3 py-1 rounded-full animate-bounce mt-2 ${isCounterOrder ? 'bg-indigo-500/10 border-indigo-500/20' : 'bg-primary/10 border-primary/20'}`}>
                            <span className={isCounterOrder ? 'text-indigo-400' : 'text-primary'}>
                                {isCounterOrder ? <Banknote size={16} /> : <Armchair size={16} />}
                            </span>
                            <span className={`text-xs font-black uppercase tracking-widest ${isCounterOrder ? 'text-indigo-400' : 'text-primary'}`}>
                                {isCounterOrder ? 'Self-Service Kiosk' : `Dine-in: Table ${tableNumber}`}
                            </span>
                        </div>
                    )}
                </div>
                <p className="text-muted mt-2 text-sm max-w-sm">Review your chosen dishes before proceeding to secure checkout.</p>
            </div>

            <div className="w-full max-w-[1400px] mx-auto px-4 md:px-10 lg:px-40 pb-24 relative z-10">
                {items.length === 0 ? (
                    <div className="text-center py-20 bg-surface rounded-[40px] border border-dark/5">
                        <div className="flex flex-col items-center">
                            <div className="size-24 bg-dark/5 rounded-full flex items-center justify-center mb-6 border border-dark/5">
                                <ShoppingCart size={40} className="text-primary" />
                            </div>
                            <h2 className="text-3xl font-black text-main mb-3 uppercase tracking-tighter">Your Cart is Empty</h2>
                            <p className="text-muted max-w-xs mx-auto mb-10 text-sm font-medium leading-relaxed">
                                Looks like you haven't added any delicious items to your selection yet.
                            </p>
                            <Link to="/menu" className="h-14 bg-primary text-white px-10 flex items-center justify-center rounded-full font-black uppercase text-xs tracking-widest shadow-xl active:scale-95 transition-all">
                                Browse Menu
                            </Link>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
                        <div className="lg:col-span-8 flex flex-col gap-6">
                            <div className="hidden sm:flex justify-between items-center pb-4 border-b border-dark/5 text-muted text-sm font-bold tracking-wider uppercase">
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
                                <label className="block text-sm font-bold text-muted mb-2 uppercase tracking-wide">Kitchen Instructions</label>
                                <textarea
                                    value={kitchenInstructions}
                                    onChange={(e) => setKitchenInstructions(e.target.value)}
                                    className="w-full bg-darker border border-dark/10 rounded-2xl p-4 text-main placeholder:text-muted focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all resize-none h-32"
                                    placeholder="Any special requests for the chef? (e.g., less spicy, no onions)"
                                ></textarea>
                                <SuggestedDeals />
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
