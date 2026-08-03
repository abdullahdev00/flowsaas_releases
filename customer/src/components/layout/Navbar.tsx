import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import { useCartStore } from '../../store/useCartStore';
import GoogleOneTap from '../auth/GoogleOneTap';
import type { GoogleOneTapRef } from '../auth/GoogleOneTap';
import { useSettingsStore } from '../../store/useSettingsStore';
import { usePWAStore } from '../../store/usePWAStore';
import ConfirmationModal from '../ui/ConfirmationModal';
import { Download, ShoppingCart, User, LogIn, X, Armchair, CreditCard, Ban, MapPin, ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useBranchStore } from '../../store/useBranchStore';
import BranchModal from '../modules/branch/BranchModal';

import { useConfig } from '../../context/ConfigContext';

export default function Navbar() {
    const { branding } = useConfig();
    const [isScrolled, setIsScrolled] = useState(false);
    const [isVisible, setIsVisible] = useState(true);
    const lastScrollY = useRef(0);
    const location = useLocation();
    const { user, loading } = useAuthStore();
    const totalItems = useCartStore(state => state.getTotalItems());
    const tableNumber = useCartStore(state => state.tableNumber);
    const isCounterOrder = useCartStore(state => state.isCounterOrder);
    const setTableNumber = useCartStore(state => state.setTableNumber);
    const { settings, isTableActive } = useSettingsStore();
    const { selectedBranch } = useBranchStore();
    const [isBranchModalOpen, setIsBranchModalOpen] = useState(false);
    const oneTapRef = useRef<GoogleOneTapRef>(null);
    const [isClearTableModalOpen, setIsClearTableModalOpen] = useState(false);
    const navigate = useNavigate();

    const isDineInOff = settings?.orderMethods?.dineIn === false;
    const isCounterOff = settings?.orderMethods?.counter === false;
    const isTableInvalid = isCounterOrder ? isCounterOff : (!isTableActive || isDineInOff);

    const deferredPrompt = usePWAStore(state => state.deferredPrompt);
    const isInstallable = usePWAStore(state => state.isInstallable);
    const clearPrompt = usePWAStore(state => state.clearPrompt);

    const handleInstallClick = async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
            clearPrompt();
        }
    };


    const handleClearTable = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsClearTableModalOpen(true);
    };

    const confirmClearTable = () => {
        setTableNumber(null);
        useBranchStore.getState().setIsBranchLocked(false);
        setIsClearTableModalOpen(false);
    };

    useEffect(() => {
        const handleScroll = () => {
            const currentScrollY = window.scrollY;

            // Background solid logic
            setIsScrolled(currentScrollY > 20);

            // Hide/Show logic
            if (currentScrollY < 10) {
                setIsVisible(true);
            } else if (currentScrollY > lastScrollY.current && currentScrollY > 100) {
                // Scrolling down - hide it (if not at the very top)
                setIsVisible(false);
            } else if (currentScrollY < lastScrollY.current) {
                // Scrolling up - show it
                setIsVisible(true);
            }

            lastScrollY.current = currentScrollY;
        };
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const handleLogin = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        navigate('/signin');
    };

    const isActive = (path: string) => location.pathname === path;

    // We make it always show as solid because Layout.tsx now has padding-top
    // This ensures consistency across all pages
    const showSolidNav = true;

    return (
        <>
            <header className={`fixed top-0 z-50 w-full transition-all duration-500 ease-in-out ${showSolidNav
                ? 'bg-surface/95 backdrop-blur-md border-b border-dark/10 shadow-sm'
                : 'bg-transparent'
                } ${!isVisible ? '-translate-y-full' : 'translate-y-0'}`}>
                <GoogleOneTap ref={oneTapRef} />
                <div className={`px-4 md:px-10 lg:px-40 flex items-center justify-between transition-all duration-500 ${isScrolled ? 'py-3 md:py-4' : 'py-5 md:py-6'
                    }`}>
                    {/* Left: Logo & Table */}
                    <div className="flex items-center gap-2 md:gap-4 flex-1 min-w-0">
                        <Link to="/" className={`flex items-center shrink-0 ${showSolidNav ? 'text-main' : 'text-white'}`}>
                            {/* Optimized for 600x200 Horizontal WebP Logo */}
                            <img
                                src={branding?.logoUrl || "/logo.jpeg"}
                                alt="Restaurant Logo"
                                className="h-10 md:h-12 w-auto object-contain shrink-0 border-0 ring-0 shadow-none outline-none p-0 m-0"
                                onError={(e) => (e.currentTarget.src = "/logo.jpeg")}
                            />
                        </Link>

                        {/* Branch & Table Indicators */}
                        <div className="flex flex-col sm:flex-row items-center gap-2">
                            {/* Branch Indicator */}
                            <button
                                type="button"
                                onClick={() => !tableNumber && setIsBranchModalOpen(true)}
                                className={`flex items-center gap-1.5 px-3 md:px-4 py-2 rounded-full border transition-all group/branch max-w-[150px] md:max-w-[250px] select-none ${showSolidNav ? 'bg-dark/5 border-dark/5 hover:border-primary/30' : 'bg-white/10 border-white/5 hover:border-white/20'
                                    } ${!tableNumber ? 'cursor-pointer hover:border-primary/50' : 'cursor-default opacity-90'}`}
                                title={tableNumber ? "Branch locked for this table" : "Switch Branch"}
                            >
                                <MapPin size={14} className="text-primary shrink-0 pointer-events-none" />
                                <span className={`text-[11px] font-bold uppercase tracking-tight truncate pointer-events-none ${showSolidNav ? 'text-muted' : 'text-white/80'}`}>
                                    {selectedBranch?.name || new URLSearchParams(location.search).get('branch')?.replace('%20', ' ') || 'Select Branch'}
                                </span>
                                {!tableNumber && <ChevronDown size={12} className="text-muted group-hover/branch:text-primary transition-colors shrink-0 pointer-events-none" />}
                            </button>

                            {tableNumber && (
                                <div
                                    onClick={handleClearTable}
                                    className={`flex items-center gap-1 border px-2 py-1.5 rounded-full group/table transition-all cursor-pointer shrink-0 ${isTableInvalid ? 'bg-danger/10 border-danger/20 text-danger' : isCounterOrder ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400' : 'bg-primary/10 border-primary/20 text-primary hover:border-primary/40'}`}
                                >
                                    <div className={`text-[10px] font-bold ${isTableInvalid ? 'text-danger' : isCounterOrder ? 'text-indigo-400' : 'text-primary'}`}>
                                        {isTableInvalid ? <Ban size={14} /> : isCounterOrder ? <CreditCard size={14} /> : <Armchair size={14} />}
                                    </div>
                                    <span className={`text-[10px] font-black uppercase tracking-tighter leading-none ${isTableInvalid ? 'text-danger' : isCounterOrder ? 'text-indigo-400' : 'text-primary'}`}>
                                        {isCounterOrder ? (
                                            <>
                                                <span className="hidden sm:inline">Counter </span>
                                                Kiosk
                                            </>
                                        ) : (
                                            <>
                                                <span className="hidden sm:inline">Table </span>
                                                {tableNumber}
                                            </>
                                        )}
                                        {isTableInvalid && (isCounterOff || isDineInOff ? ' (OFF)' : ' (INACTIVE)')}
                                    </span>
                                    <div
                                        className={`hidden group-hover/table:flex items-center justify-center size-3.5 ml-0.5 rounded-full transition-all ${isTableInvalid ? 'bg-danger text-white' : isCounterOrder ? 'bg-indigo-500 text-white' : 'bg-primary text-white'}`}
                                    >
                                        <X size={10} />
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Middle: Navigation Links */}
                    <nav className="hidden lg:flex items-center justify-center gap-8 px-4 flex-none">
                        <Link to="/" className={`text-[11px] font-black uppercase tracking-[0.2em] transition-all hover:scale-105 ${isActive('/') ? 'text-primary' : (showSolidNav ? 'text-muted hover:text-primary' : 'text-white/80 hover:text-primary')}`}>Home</Link>
                        <Link to="/menu" className={`text-[11px] font-black uppercase tracking-[0.2em] transition-all hover:scale-105 ${isActive('/menu') ? 'text-primary' : (showSolidNav ? 'text-muted hover:text-primary' : 'text-white/80 hover:text-primary')}`}>Menu</Link>
                        <Link to="/about" className={`text-[11px] font-black uppercase tracking-[0.2em] transition-all hover:scale-105 ${isActive('/about') ? 'text-primary' : (showSolidNav ? 'text-muted hover:text-primary' : 'text-white/80 hover:text-primary')}`}>About Us</Link>
                    </nav>

                    {/* Right: Actions */}
                    <div className="flex items-center justify-end gap-3 flex-1">
                        {isInstallable && (
                            <button
                                onClick={handleInstallClick}
                                className={`flex items-center justify-center h-10 px-3 md:px-5 rounded-full border transition-all shadow-sm cursor-pointer group gap-2 ${showSolidNav ? 'bg-primary/10 border-primary/20 text-primary hover:bg-primary hover:text-white' : 'bg-white/10 border-white/20 text-white hover:bg-white hover:text-black'}`}
                            >
                                <Download className="size-5 md:size-[18px]" />
                                <span className="hidden md:inline text-[10px] font-black uppercase tracking-widest leading-none">Install App</span>
                            </button>
                        )}

                        <ConfirmationModal
                            isOpen={isClearTableModalOpen}
                            onClose={() => setIsClearTableModalOpen(false)}
                            onConfirm={confirmClearTable}
                            title="Exit Dine-in Mode?"
                            message="Are you sure you want to clear the table number and exit dine-in mode?"
                            confirmText="Exit Mode"
                            cancelText="Stay"
                            icon={Armchair}
                        />

                        <Link to="/cart" className="hidden md:flex group cursor-pointer items-center justify-center overflow-hidden rounded-full h-10 px-3 md:px-6 bg-primary text-white text-sm font-black shadow-primary/20 hover:scale-105 transition-all">
                            <span className="flex items-center gap-2">
                                <ShoppingCart className="size-5 md:size-[18px]" />
                                {totalItems > 0 ? (
                                    <>
                                        <span className="hidden md:inline uppercase tracking-widest text-[11px]">Cart ({totalItems})</span>
                                        <span className="md:hidden text-xs bg-white text-primary px-1.5 rounded-full font-black">{totalItems}</span>
                                    </>
                                ) : (
                                    <span className="hidden md:inline uppercase tracking-widest text-[11px]">Cart</span>
                                )}
                            </span>
                        </Link>

                        {loading ? (
                            <div className={`flex size-10 rounded-full items-center justify-center border transition-all ${showSolidNav ? 'bg-dark/5 border-dark/10' : 'bg-white/5 border-white/10'}`}>
                                <div className={`size-5 border-2 border-current/30 border-t-current rounded-full animate-spin ${showSolidNav ? 'text-primary' : 'text-white'}`} />
                            </div>
                        ) : user ? (
                            <Link to="/profile" className={`flex items-center justify-center size-10 rounded-full border transition-all shadow-sm overflow-hidden cursor-pointer ${showSolidNav ? 'bg-dark/5 border-dark/10 text-main hover:bg-primary hover:text-white' : 'bg-white/5 border-white/10 text-white hover:bg-white hover:text-black'}`}>
                                {user.photoURL ? (
                                    <img src={user.photoURL} alt={user.displayName || "User"} className="w-full h-full object-cover" />
                                ) : (
                                    <User className="size-5" />
                                )}
                            </Link>
                        ) : (
                            <button
                                onClick={handleLogin}
                                className={`flex items-center justify-center size-10 rounded-full border transition-all shadow-sm cursor-pointer ${showSolidNav ? 'bg-dark/5 border-dark/10 text-main hover:bg-primary hover:text-white' : 'bg-white/5 border-white/10 text-white hover:bg-white hover:text-black'}`}
                            >
                                <LogIn className="size-5" />
                            </button>
                        )}
                    </div>
                </div>
            </header >
            <BranchModal isOpen={isBranchModalOpen} onClose={() => setIsBranchModalOpen(false)} />
        </>
    );
}
