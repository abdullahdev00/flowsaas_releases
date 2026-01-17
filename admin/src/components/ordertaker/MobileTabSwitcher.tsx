import type { FC } from 'react';
import { Utensils, ShoppingCart } from 'lucide-react';

interface MobileTabSwitcherProps {
    activeTab: 'menu' | 'cart';
    setActiveTab: (tab: 'menu' | 'cart') => void;
    cartCount: number;
}

const MobileTabSwitcher: FC<MobileTabSwitcherProps> = ({ activeTab, setActiveTab, cartCount }) => {
    return (
        <div className="lg:hidden flex items-center p-1 bg-dark/40 rounded-2xl border border-border-subtle shadow-inner mb-1">
            <button
                onClick={() => setActiveTab('menu')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-[8px] font-black uppercase tracking-widest transition-all ${activeTab === 'menu' ? 'bg-primary text-black shadow-lg shadow-primary/20' : 'text-text-muted'}`}
            >
                <Utensils className="w-3.5 h-3.5" />
                Menu
            </button>
            <button
                onClick={() => setActiveTab('cart')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-[8px] font-black uppercase tracking-widest transition-all relative ${activeTab === 'cart' ? 'bg-primary text-black shadow-lg shadow-primary/20' : 'text-text-muted'}`}
            >
                <ShoppingCart className="w-3.5 h-3.5" />
                Cart ({cartCount})
                {cartCount > 0 && activeTab !== 'cart' && (
                    <span className="absolute -top-1 -right-1 size-3.5 bg-red-500 text-white rounded-full flex items-center justify-center text-[7px] ring-2 ring-dark">
                        {cartCount}
                    </span>
                )}
            </button>
        </div>
    );
};

export default MobileTabSwitcher;
