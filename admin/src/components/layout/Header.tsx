import { useState } from 'react';
import { auth } from '../../firebase';
import { useSearch } from '../../context/SearchContext';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import ConfirmationModal from '../ui/ConfirmationModal';
import { Menu, Search, LogOut, Sun, Moon } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface HeaderProps {
    onMenuClick: () => void;
}

export default function Header({ onMenuClick }: HeaderProps) {
    const { searchQuery, setSearchQuery } = useSearch();
    const { name } = useAuth();
    const { theme, toggleTheme } = useTheme();
    const location = useLocation();
    const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

    const handleLogout = () => {
        auth.signOut();
        setIsLogoutModalOpen(false);
    };

    // Determine placeholder based on current page
    const getPlaceholder = () => {
        const path = location.pathname;
        if (path.includes('menu')) return "Search menu...";
        if (path.includes('orders')) return "Search orders...";
        if (path.includes('customers')) return "Search users...";
        if (path.includes('health')) return "Search Date (YYYY-MM-DD)...";
        return "Search...";
    };

    return (
        <header className="sticky top-0 z-40 h-16 md:h-20 bg-dark/80 backdrop-blur-xl border-b border-border-subtle px-4 md:px-6 flex items-center justify-between gap-4 md:gap-8">
            <div className="flex items-center gap-4">
                <button
                    onClick={onMenuClick}
                    className="lg:hidden p-2 -ml-2 text-text-muted hover:text-text-main transition-colors cursor-pointer"
                >
                    <Menu className="text-2xl font-bold" size={24} />
                </button>

                {/* Search Bar - Optimized for all screens */}
                <div className="flex flex-1 min-w-0 sm:min-w-[200px] md:min-w-[400px] max-w-2xl relative group">
                    <Search className="absolute left-3 md:left-4 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-primary transition-colors text-lg md:text-xl" size={20} />
                    <input
                        className="w-full bg-surface-light border border-border-subtle rounded-xl md:rounded-2xl py-2 md:py-2.5 pl-10 md:pl-12 pr-3 md:pr-4 text-[10px] md:text-sm text-text-main placeholder-text-muted/50 focus:ring-1 focus:ring-primary focus:border-primary/50 outline-none transition-all group-hover:bg-surface-lighter"
                        placeholder={getPlaceholder()}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
            </div>

            {/* Right Side Actions */}
            <div className="flex items-center gap-2 md:gap-4">
                <button
                    onClick={toggleTheme}
                    className="p-2.5 rounded-xl bg-surface-light border border-border-subtle text-text-muted hover:text-primary hover:bg-surface-lighter transition-all cursor-pointer shadow-sm"
                    title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
                >
                    {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
                </button>

                <div className="flex items-center gap-2 md:gap-3 pl-0 md:pl-2">
                    <div className="hidden md:flex flex-col items-end">
                        <p className="text-[9px] md:text-[10px] font-black text-text-main tracking-widest uppercase truncate max-w-[120px]">{name || 'Admin'}</p>
                        <button onClick={() => setIsLogoutModalOpen(true)} className="text-[9px] md:text-[10px] text-primary hover:text-text-main font-black uppercase tracking-wider cursor-pointer transition-colors mt-0.5">Logout</button>
                    </div>
                    <div className="size-9 md:size-10 rounded-xl md:rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center ring-2 ring-primary/20 ring-offset-2 ring-offset-dark">
                        <span className="text-primary font-black md:text-lg uppercase">
                            {name ? name.charAt(0) : 'A'}
                        </span>
                    </div>
                    <div className="md:hidden">
                        <button onClick={() => setIsLogoutModalOpen(true)} className="p-2 text-primary hover:text-white transition-colors cursor-pointer">
                            <LogOut className="text-xl" size={20} />
                        </button>
                    </div>
                </div>
            </div>

            <ConfirmationModal
                isOpen={isLogoutModalOpen}
                onClose={() => setIsLogoutModalOpen(false)}
                onConfirm={handleLogout}
                title="End Session"
                message="Are you sure you want to log out of the admin panel?"
                confirmText="Logout Now"
                variant="danger"
            />
        </header>
    );
}
