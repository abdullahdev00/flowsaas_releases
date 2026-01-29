import type { FC } from 'react';
import { Utensils, ShoppingCart } from 'lucide-react';

interface MobileTabSwitcherProps {
    activeTab: 'menu' | 'cart';
    setActiveTab: (tab: 'menu' | 'cart') => void;
    cartCount: number;
}

const MobileTabSwitcher: FC<MobileTabSwitcherProps> = ({ activeTab, setActiveTab, cartCount }) => {
    return (
        <div className="lg:hidden flex items-center p-1 bg-dark/60 backdrop-blur-md rounded-xl border border-border-subtle shadow-inner mb-0.5 shrink-0">
            <button
                onClick={() => setActiveTab('menu')}
                className={`flex-1 flex items-center justify-center gap-2 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-[0.15em] transition-all duration-300 cursor-pointer ${activeTab === 'menu' ? 'bg-primary text-black shadow-lg shadow-primary/20 scale-[0.98]' : 'text-text-muted'}`}
            >
                <Utensils className="w-3 h-3" />
                Menu
            </button>
            <button
                onClick={() => setActiveTab('cart')}
                className={`flex-1 flex items-center justify-center gap-2 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-[0.15em] transition-all duration-300 relative cursor-pointer ${activeTab === 'cart' ? 'bg-primary text-black shadow-lg shadow-primary/20 scale-[0.98]' : 'text-text-muted'}`}
            >
                <ShoppingCart className="w-3 h-3" />
                Cart ({cartCount})
                {cartCount > 0 && activeTab !== 'cart' && (
                    <span className="absolute -top-0.5 -right-0.5 size-3 bg-red-500 text-white rounded-full flex items-center justify-center text-[7px] font-bold border border-dark animate-pulse">
                        {cartCount}
                    </span>
                )}
            </button>
        </div>
    );
};

export default MobileTabSwitcher;
