import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, Utensils, ShoppingCart, QrCode, Search, X, ArrowRight } from 'lucide-react';
import { useCartStore } from '../../store/useCartStore';
import { useState, useRef, useEffect } from 'react';
import QRScannerModal from '../modules/qr/QRScannerModal';

export default function BottomNav() {
    const location = useLocation();
    const navigate = useNavigate();
    const totalItems = useCartStore((state) => state.getTotalItems());
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [isSearchMode, setIsSearchMode] = useState(false);
    const [searchValue, setSearchValue] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    const isActive = (path: string) => location.pathname === path;

    // Auto-focus input when search mode activates
    useEffect(() => {
        if (isSearchMode && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isSearchMode]);

    const handleSearchChange = (value: string) => {
        setSearchValue(value);
        // Live search: navigate to menu with search param as user types
        if (value.trim()) {
            navigate(`/menu?search=${encodeURIComponent(value.trim())}`, { replace: true });
        } else {
            navigate('/menu', { replace: true });
        }
    };

    const handleSearchSubmit = () => {
        if (searchValue.trim()) {
            navigate(`/menu?search=${encodeURIComponent(searchValue.trim())}`);
            setIsSearchMode(false);
            setSearchValue('');
        }
    };

    const handleOpenSearch = () => {
        setIsSearchMode(true);
        // Navigate to menu page if not already there
        if (location.pathname !== '/menu') {
            navigate('/menu');
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            handleSearchSubmit();
        } else if (e.key === 'Escape') {
            setIsSearchMode(false);
            setSearchValue('');
        }
    };

    return (
        <>
            <div className="md:hidden fixed bottom-8 left-4 right-4 z-50 animate-in slide-in-from-bottom-5 duration-500">
                <div className={`bg-surface/95 backdrop-blur-xl border border-white/10 rounded-[2rem] shadow-2xl transition-all duration-300 px-6 py-3`}>
                    {isSearchMode ? (
                        /* Search Bar Mode */
                        <div className="flex items-center gap-3 w-full bg-black/40 rounded-2xl border border-white/5 p-1 transition-all animate-in zoom-in-95 duration-300">
                            <div className="flex items-center gap-3 flex-1 pl-4">
                                <Search size={14} className="text-primary shrink-0 opacity-70" />
                                <input
                                    ref={inputRef}
                                    type="text"
                                    value={searchValue}
                                    onChange={(e) => handleSearchChange(e.target.value)}
                                    onKeyDown={handleKeyDown}
                                    placeholder="SEARCH SIGNATURE..."
                                    className="flex-1 bg-transparent text-white text-[10px] font-black outline-none placeholder:text-muted/20 uppercase tracking-[0.2em] italic py-3"
                                />
                            </div>
                            <div className="flex items-center gap-1.5 pr-1">
                                {searchValue.trim() && (
                                    <button
                                        onClick={handleSearchSubmit}
                                        className="flex items-center justify-center size-9 rounded-xl bg-primary text-black shrink-0 active:scale-90 transition-all cursor-pointer shadow-lg shadow-primary/20"
                                    >
                                        <ArrowRight size={16} strokeWidth={3} />
                                    </button>
                                )}
                                <button
                                    onClick={() => { setIsSearchMode(false); setSearchValue(''); }}
                                    className="flex items-center justify-center size-9 rounded-xl bg-white/5 text-muted shrink-0 hover:text-white active:scale-90 transition-all cursor-pointer border border-white/5"
                                >
                                    <X size={16} />
                                </button>
                            </div>
                        </div>
                    ) : (
                        /* Normal Nav Mode */
                        <div className="flex items-center justify-between">
                            <Link to="/" className={`flex flex-col items-center gap-1 transition-all ${isActive('/') ? 'text-primary scale-110 translate-y-[-2px]' : 'text-muted hover:text-white'}`}>
                                <Home size={20} className={isActive('/') ? 'fill-primary/20' : ''} />
                                <span className="text-[8px] font-black uppercase tracking-widest mt-1">Home</span>
                            </Link>

                            <Link to="/menu" className={`flex flex-col items-center gap-1 transition-all ${isActive('/menu') ? 'text-primary scale-110 translate-y-[-2px]' : 'text-muted hover:text-white'}`}>
                                <Utensils size={20} className={isActive('/menu') ? 'fill-primary/20' : ''} />
                                <span className="text-[8px] font-black uppercase tracking-widest mt-1">Menu</span>
                            </Link>

                            {/* Center Floating QR Button */}
                            <button
                                onClick={() => setIsScannerOpen(true)}
                                className="flex flex-col items-center relative group transition-all"
                            >
                                <div className="flex items-center justify-center size-14 rounded-full bg-primary text-black shadow-lg shadow-primary/30 -mt-10 border-[5px] border-dark relative group-active:scale-95 transition-all">
                                    <QrCode size={24} className="font-bold" />
                                </div>
                                <span className="text-[8px] font-black uppercase tracking-widest mt-[5px] text-muted group-hover:text-primary transition-colors">Scan</span>
                            </button>

                            <Link to="/cart" className={`relative flex flex-col items-center gap-1 transition-all ${isActive('/cart') ? 'text-primary scale-110 translate-y-[-2px]' : 'text-muted hover:text-white'}`}>
                                <div className="relative">
                                    <ShoppingCart size={20} className={isActive('/cart') ? 'fill-primary/20' : ''} />
                                    {totalItems > 0 && (
                                        <span className="absolute -top-1.5 -right-2 bg-primary text-black text-[9px] font-black size-4 rounded-full flex items-center justify-center">
                                            {totalItems > 9 ? '9+' : totalItems}
                                        </span>
                                    )}
                                </div>
                                <span className="text-[8px] font-black uppercase tracking-widest mt-1">Cart</span>
                            </Link>

                            <button
                                onClick={handleOpenSearch}
                                className="flex flex-col items-center gap-1 transition-all text-muted hover:text-white cursor-pointer"
                            >
                                <Search size={20} />
                                <span className="text-[8px] font-black uppercase tracking-widest mt-1">Search</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <QRScannerModal isOpen={isScannerOpen} onClose={() => setIsScannerOpen(false)} />
        </>
    );
}
