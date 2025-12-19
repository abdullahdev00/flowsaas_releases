import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import { useCartStore } from '../../store/useCartStore';
import GoogleOneTap from '../auth/GoogleOneTap';
import type { GoogleOneTapRef } from '../auth/GoogleOneTap';

export default function Navbar() {
    const [isScrolled, setIsScrolled] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const location = useLocation();
    const { user, loading } = useAuthStore();
    const totalItems = useCartStore(state => state.getTotalItems());
    const oneTapRef = useRef<GoogleOneTapRef>(null);

    useEffect(() => {
        const handleScroll = () => {
            setIsScrolled(window.scrollY > 20);
        };
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const handleLogin = () => {
        if (oneTapRef.current) {
            oneTapRef.current.manualPrompt();
        }
    };

    const isActive = (path: string) => location.pathname === path;

    return (
        <>
            <header className={`sticky top-0 z-50 w-full transition-all duration-300 ${isScrolled ? 'bg-black/80 backdrop-blur-md border-b border-white/10' : 'bg-transparent'
                }`}>
                <GoogleOneTap ref={oneTapRef} />
                <div className={`px-4 md:px-10 lg:px-40 flex items-center justify-between transition-all duration-300 ${isScrolled ? 'py-4' : 'py-6'
                    }`}>
                    <Link to="/" className="flex items-center gap-3 text-white">
                        <div className="size-10 flex items-center justify-center text-primary bg-white/5 rounded-full border border-white/10">
                            <span className="material-symbols-outlined text-2xl">restaurant_menu</span>
                        </div>
                        <h2 className="hidden md:block text-xl font-bold leading-tight tracking-widest uppercase text-white">Bistro Moderne</h2>
                    </Link>

                    <nav className="hidden md:flex items-center gap-8">
                        <Link to="/" className={`text-sm font-semibold transition-colors tracking-wide ${isActive('/') ? 'text-primary' : 'text-gray-300 hover:text-primary'}`}>Home</Link>
                        <Link to="/menu" className={`text-sm font-semibold transition-colors tracking-wide ${isActive('/menu') ? 'text-primary' : 'text-gray-300 hover:text-primary'}`}>Menu</Link>
                        <Link to="/about" className={`text-sm font-semibold transition-colors tracking-wide ${isActive('/about') ? 'text-primary' : 'text-gray-300 hover:text-primary'}`}>About Us</Link>
                    </nav>

                    <div className="flex items-center gap-3">
                        <Link to="/cart" className="group flex cursor-pointer items-center justify-center overflow-hidden rounded-full h-10 px-3 md:px-6 bg-gradient-to-r from-primary to-primary-light hover:from-primary-light hover:to-primary transition-all text-black text-sm font-bold shadow-[0_0_15px_rgba(212,175,55,0.3)] hover:shadow-[0_0_25px_rgba(212,175,55,0.5)]">
                            <span className="flex items-center gap-2">
                                <span className="material-symbols-outlined text-xl md:text-lg">shopping_cart</span>

                                {totalItems > 0 ? (
                                    <>
                                        <span className="hidden md:inline">Cart ({totalItems})</span>
                                        <span className="md:hidden text-xs bg-black text-primary px-1.5 rounded-full">{totalItems}</span>
                                    </>
                                ) : (
                                    <span className="hidden md:inline">Cart</span>
                                )}
                            </span>
                        </Link>

                        {loading ? (
                            <div className="size-10 rounded-full border border-white/10 bg-white/5 animate-pulse" />
                        ) : user ? (
                            <Link to="/profile" className="flex items-center justify-center size-10 rounded-full border border-white/10 bg-white/5 text-white hover:bg-primary hover:text-black hover:border-primary transition-all shadow-[0_0_15px_rgba(0,0,0,0.3)] overflow-hidden">
                                {user.photoURL ? (
                                    <img src={user.photoURL} alt={user.displayName || "User"} className="w-full h-full object-cover" />
                                ) : (
                                    <span className="material-symbols-outlined text-xl">person</span>
                                )}
                            </Link>
                        ) : (
                            <button
                                onClick={handleLogin}
                                className="flex items-center justify-center size-10 rounded-full border border-white/10 bg-white/5 text-white hover:bg-primary hover:text-black hover:border-primary transition-all shadow-[0_0_15px_rgba(0,0,0,0.3)] cursor-pointer"
                            >
                                <span className="material-symbols-outlined text-xl">login</span>
                            </button>
                        )}

                        <button
                            className="md:hidden p-2 text-white hover:text-primary transition-colors z-50 relative"
                            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                        >
                            <span className="material-symbols-outlined">{isMobileMenuOpen ? 'close' : 'menu'}</span>
                        </button>
                    </div>
                </div>

                {/* Mobile Menu */}
                <div className={`md:hidden absolute top-full left-0 w-full bg-black/95 backdrop-blur-xl border-b border-white/10 flex flex-col gap-4 shadow-2xl transition-all duration-300 origin-top ${isMobileMenuOpen ? 'opacity-100 scale-y-100 py-4' : 'opacity-0 scale-y-0 h-0 overflow-hidden'}`}>
                    <Link to="/" className="text-lg font-semibold text-gray-300 hover:text-primary transition-colors tracking-wide text-center py-2" onClick={() => setIsMobileMenuOpen(false)}>Home</Link>
                    <Link to="/menu" className="text-lg font-semibold text-gray-300 hover:text-primary transition-colors tracking-wide text-center py-2" onClick={() => setIsMobileMenuOpen(false)}>Menu</Link>
                    <Link to="/about" className="text-lg font-semibold text-gray-300 hover:text-primary transition-colors tracking-wide text-center py-2" onClick={() => setIsMobileMenuOpen(false)}>About Us</Link>
                </div>


            </header >
        </>
    );
}
