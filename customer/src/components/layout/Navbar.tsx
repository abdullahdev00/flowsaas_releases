import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import { useCartStore } from '../../store/useCartStore';
import GoogleOneTap from '../auth/GoogleOneTap';
import type { GoogleOneTapRef } from '../auth/GoogleOneTap';
import { useSettingsStore } from '../../store/useSettingsStore';
import { usePWAStore } from '../../store/usePWAStore';
import QRScannerModal from '../modules/qr/QRScannerModal';

export default function Navbar() {
    const [isScrolled, setIsScrolled] = useState(false);
    const [isVisible, setIsVisible] = useState(true);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const lastScrollY = useRef(0);
    const location = useLocation();
    const { user, loading } = useAuthStore();
    const totalItems = useCartStore(state => state.getTotalItems());
    const tableNumber = useCartStore(state => state.tableNumber);
    const isCounterOrder = useCartStore(state => state.isCounterOrder);
    const setTableNumber = useCartStore(state => state.setTableNumber);
    const { settings, isTableActive } = useSettingsStore();
    const oneTapRef = useRef<GoogleOneTapRef>(null);
    const [isScannerOpen, setIsScannerOpen] = useState(false);

    const isDineInOff = settings?.orderMethods?.dineIn === false;
    const isCounterOff = settings?.orderMethods?.counter === false;
    const isTableInvalid = isCounterOrder ? isCounterOff : (!isTableActive || isDineInOff);

    const deferredPrompt = usePWAStore(state => state.deferredPrompt);
    const isInstallable = usePWAStore(state => state.isInstallable);
    const clearPrompt = usePWAStore(state => state.clearPrompt);
    const [isStandalone, setIsStandalone] = useState(false);
    useEffect(() => {
        const mq = window.matchMedia('(display-mode: standalone)');
        const checkStandalone = () => {
            const standalone = mq.matches || (window.navigator as any).standalone || document.referrer.includes('android-app://');
            setIsStandalone(!!standalone);
        };

        checkStandalone();
        mq.addEventListener('change', checkStandalone);
        return () => mq.removeEventListener('change', checkStandalone);
    }, []);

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
        if (confirm("Are you sure you want to exit Dine-in mode?")) {
            setTableNumber(null);
        }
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
        if (oneTapRef.current) {
            oneTapRef.current.manualPrompt();
        }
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
                } ${(!isVisible && !isMobileMenuOpen) ? '-translate-y-full' : 'translate-y-0'}`}>
                <GoogleOneTap ref={oneTapRef} />
                <div className={`px-4 md:px-10 lg:px-40 flex items-center justify-between transition-all duration-500 ${isScrolled ? 'py-3 md:py-4' : 'py-5 md:py-6'
                    }`}>
                    <Link to="/" className={`flex items-center gap-3 ${showSolidNav ? 'text-main' : 'text-white'}`}>
                        <img src="/pwa-192x192.png" alt="Logo" className="size-10 rounded-full object-cover shrink-0 border-0 ring-0 shadow-none outline-none p-0 m-0" />
                        <div className="flex flex-col justify-center">
                            <div className="flex items-center gap-3">
                                <h2 className={`text-lg md:text-xl font-black leading-none tracking-widest uppercase hidden md:block ${showSolidNav ? 'text-main' : 'text-white'}`}>
                                    {settings?.restaurantName || 'Hafiz Sons'}
                                </h2>
                                {tableNumber && (
                                    <div className={`flex items-center gap-1 border px-2 py-1 rounded-full group/table transition-all ${isTableInvalid ? 'bg-danger/10 border-danger/20 text-danger' : isCounterOrder ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400' : 'bg-primary/10 border-primary/20 text-primary hover:border-primary/40'}`}>
                                        <span className={`material-symbols-outlined text-[10px] font-bold ${isTableInvalid ? 'text-danger' : isCounterOrder ? 'text-indigo-400' : 'text-primary'}`}>
                                            {isTableInvalid ? 'block' : isCounterOrder ? 'payments' : 'chair_alt'}
                                        </span>
                                        <span className={`text-[10px] font-black uppercase tracking-tighter leading-none ${isTableInvalid ? 'text-danger' : isCounterOrder ? 'text-indigo-400' : 'text-primary'}`}>
                                            {isCounterOrder ? 'Counter Kiosk' : `Table ${tableNumber}`} {isTableInvalid && (isCounterOff || isDineInOff ? '(OFF)' : '(INACTIVE)')}
                                        </span>
                                        <button
                                            onClick={handleClearTable}
                                            className={`hidden group-hover/table:flex items-center justify-center size-3.5 ml-0.5 rounded-full transition-all ${isTableInvalid ? 'bg-danger text-white' : isCounterOrder ? 'bg-indigo-500 text-white' : 'bg-primary text-white'}`}
                                        >
                                            <span className="material-symbols-outlined text-[10px] font-bold">close</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                            {settings && !settings.isOpen && (
                                <div className="mt-1 hidden md:flex items-center gap-1.5">
                                    <div className="size-1 rounded-full bg-danger animate-pulse"></div>
                                    <span className="text-[9px] font-black uppercase tracking-[0.2em] text-danger/80">Closed</span>
                                </div>
                            )}
                        </div>
                    </Link>

                    <nav className="hidden md:flex items-center gap-8">
                        <Link to="/" className={`text-sm font-bold transition-colors tracking-wide ${isActive('/') ? 'text-primary' : (showSolidNav ? 'text-muted hover:text-primary' : 'text-white/80 hover:text-primary')}`}>Home</Link>
                        <Link to="/menu" className={`text-sm font-bold transition-colors tracking-wide ${isActive('/menu') ? 'text-primary' : (showSolidNav ? 'text-muted hover:text-primary' : 'text-white/80 hover:text-primary')}`}>Menu</Link>
                        <Link to="/about" className={`text-sm font-bold transition-colors tracking-wide ${isActive('/about') ? 'text-primary' : (showSolidNav ? 'text-muted hover:text-primary' : 'text-white/80 hover:text-primary')}`}>About Us</Link>
                    </nav>

                    <div className="flex items-center gap-3">
                        {isInstallable && (
                            <button
                                onClick={handleInstallClick}
                                className={`flex items-center justify-center h-10 px-3 md:px-5 rounded-full border transition-all shadow-sm cursor-pointer group gap-2 ${isScrolled ? 'bg-primary/10 border-primary/20 text-primary hover:bg-primary hover:text-white' : 'bg-white/10 border-white/20 text-white hover:bg-white hover:text-black'}`}
                            >
                                <span className="material-symbols-outlined text-xl md:text-lg">download</span>
                                <span className="hidden md:inline text-xs font-black uppercase tracking-widest">Install App</span>
                            </button>
                        )}

                        {/* QR Scanner - Moved before Cart for better visibility */}
                        {isStandalone && (
                            <button
                                onClick={() => setIsScannerOpen(true)}
                                className={`flex items-center justify-center size-10 rounded-full border transition-all shadow-sm cursor-pointer ${isScrolled ? 'bg-dark/5 border-dark/10 text-main hover:bg-primary hover:text-white' : 'bg-white/5 border-white/10 text-white hover:bg-white hover:text-black'}`}
                                title="Scan Table QR"
                            >
                                <span className="material-symbols-outlined text-xl">qr_code_scanner</span>
                            </button>
                        )}

                        <QRScannerModal isOpen={isScannerOpen} onClose={() => setIsScannerOpen(false)} />

                        <Link to="/cart" className="group flex cursor-pointer items-center justify-center overflow-hidden rounded-full h-10 px-3 md:px-6 bg-primary text-white text-sm font-bold shadow-primary/20 hover:scale-105 transition-all">
                            <span className="flex items-center gap-2">
                                <span className="material-symbols-outlined text-xl md:text-lg">shopping_cart</span>

                                {totalItems > 0 ? (
                                    <>
                                        <span className="hidden md:inline">Cart ({totalItems})</span>
                                        <span className="md:hidden text-xs bg-white text-primary px-1.5 rounded-full">{totalItems}</span>
                                    </>
                                ) : (
                                    <span className="hidden md:inline">Cart</span>
                                )}
                            </span>
                        </Link>

                        {loading ? (
                            <div className={`size-10 rounded-full animate-pulse ${isScrolled ? 'bg-dark/5 border border-dark/10' : 'bg-white/5 border border-white/10'}`} />
                        ) : user ? (
                            <Link to="/profile" className={`flex items-center justify-center size-10 rounded-full border transition-all shadow-sm overflow-hidden ${isScrolled ? 'bg-dark/5 border-dark/10 text-main hover:bg-primary hover:text-white' : 'bg-white/5 border-white/10 text-white hover:bg-white hover:text-black'}`}>
                                {user.photoURL ? (
                                    <img src={user.photoURL} alt={user.displayName || "User"} className="w-full h-full object-cover" />
                                ) : (
                                    <span className="material-symbols-outlined text-xl">person</span>
                                )}
                            </Link>
                        ) : (
                            <button
                                onClick={handleLogin}
                                className={`flex items-center justify-center size-10 rounded-full border transition-all shadow-sm cursor-pointer ${isScrolled ? 'bg-dark/5 border-dark/10 text-main hover:bg-primary hover:text-white' : 'bg-white/5 border-white/10 text-white hover:bg-white hover:text-black'}`}
                            >
                                <span className="material-symbols-outlined text-xl">login</span>
                            </button>
                        )}

                        <button
                            className={`md:hidden p-2 transition-colors z-50 relative ${isScrolled ? 'text-main hover:text-primary' : 'text-white hover:text-primary'}`}
                            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                        >
                            <span className="material-symbols-outlined">{isMobileMenuOpen ? 'close' : 'menu'}</span>
                        </button>
                    </div>
                </div>

                {/* Mobile Menu */}
                <div className={`md:hidden absolute top-full left-0 w-full backdrop-blur-xl border-b transition-all duration-300 origin-top shadow-xl ${showSolidNav ? 'bg-surface/98 border-dark/10' : 'bg-black/95 border-white/10'} ${isMobileMenuOpen ? 'opacity-100 scale-y-100 py-6' : 'opacity-0 scale-y-0 h-0 overflow-hidden'}`}>
                    <Link to="/" className={`text-lg font-bold transition-colors tracking-wide text-center py-3 block ${showSolidNav ? 'text-main hover:text-primary' : 'text-white/90 hover:text-primary'}`} onClick={() => setIsMobileMenuOpen(false)}>Home</Link>
                    <Link to="/menu" className={`text-lg font-bold transition-colors tracking-wide text-center py-3 block ${showSolidNav ? 'text-main hover:text-primary' : 'text-white/90 hover:text-primary'}`} onClick={() => setIsMobileMenuOpen(false)}>Menu</Link>
                    <Link to="/about" className={`text-lg font-bold transition-colors tracking-wide text-center py-3 block ${showSolidNav ? 'text-main hover:text-primary' : 'text-white/90 hover:text-primary'}`} onClick={() => setIsMobileMenuOpen(false)}>About Us</Link>
                </div>


            </header >
        </>
    );
}
