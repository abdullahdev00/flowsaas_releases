import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { usePWAStore } from '../../store/usePWAStore';

interface SidebarProps {
    isCollapsed: boolean;
    setIsCollapsed: (value: boolean) => void;
    isMobileOpen: boolean;
    setIsMobileOpen: (value: boolean) => void;
}

export default function Sidebar({ isCollapsed, setIsCollapsed, isMobileOpen, setIsMobileOpen }: SidebarProps) {
    const location = useLocation();

    const { role, permissions } = useAuth();
    const { deferredPrompt, isInstallable, clearPrompt } = usePWAStore();

    const handleInstallClick = async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
            clearPrompt();
        }
    };

    const navItems = [
        { id: 'dashboard', label: 'Dashboard', path: '/', icon: 'dashboard' },
        { id: 'orders', label: 'Orders', path: '/orders', icon: 'receipt_long' },
        { id: 'kitchen', label: 'Kitchen', path: '/kitchen', icon: 'kitchen' },
        { id: 'dispatch', label: 'Dispatch', path: '/dispatch', icon: 'local_shipping' },
        { id: 'order-taker', label: 'Order Taker', path: '/order-taker', icon: 'point_of_sale' },
        { id: 'tables', label: 'Tables', path: '/tables', icon: 'table_restaurant' },
        { id: 'menu', label: 'Menu Management', path: '/menu-managment', icon: 'lunch_dining' },
        { id: 'inventory', label: 'Inventory', path: '/inventory', icon: 'inventory_2' },
        { id: 'expenses', label: 'Expenses', path: '/expenses', icon: 'payments' },
        { id: 'deals', label: 'Deals', path: '/deals', icon: 'sell' },
        { id: 'coupons', label: 'Coupons', path: '/coupons', icon: 'confirmation_number' },
        { id: 'customers', label: 'Customers', path: '/customers', icon: 'people' },
        { id: 'staff', label: 'Staff', path: '/staff', icon: 'badge' },
        { id: 'analytics', label: 'Analytics', path: '/analytics', icon: 'monitoring' },
        { id: 'settings', label: 'Settings', path: '/settings', icon: 'settings' },
        { id: 'display-settings', label: 'TV Display', path: '/display-settings', icon: 'tv' },
        { id: 'analytics', label: 'DB Health', path: '/health', icon: 'health_and_safety' },
    ];

    const filteredNavItems = navItems.filter(item => {
        if (role === 'superadmin') return true;
        return permissions.includes(item.id);
    });

    return (
        <aside
            className={`fixed left-0 top-0 h-full z-[60] bg-[#0A0A0A] border-r border-white/5 transition-all duration-300 ease-in-out flex flex-col ${isCollapsed ? 'w-20' : 'w-64'
                } ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
        >
            {/* Logo Section */}
            <div className="h-20 flex items-center px-5 border-b border-white/5 overflow-hidden justify-between shrink-0">
                <div className="flex items-center">
                    <div className="min-w-[40px] size-10 flex items-center justify-center text-primary bg-white/5 rounded-xl border border-white/10 shadow-[0_0_15px_rgba(212,175,55,0.1)]">
                        <span className="material-symbols-outlined text-2xl font-bold">admin_panel_settings</span>
                    </div>
                    {!isCollapsed && (
                        <div className="ml-3 transition-opacity duration-300 whitespace-nowrap">
                            <h2 className="text-sm font-bold leading-none tracking-widest uppercase text-white">Bistro Admin</h2>
                            <span className="text-[10px] text-primary font-bold uppercase tracking-widest">Management</span>
                        </div>
                    )}
                </div>
                <button
                    onClick={() => setIsMobileOpen(false)}
                    className="lg:hidden p-2 text-gray-500 hover:text-white cursor-pointer"
                >
                    <span className="material-symbols-outlined">close</span>
                </button>
            </div>

            {/* Nav Items */}
            <nav className="flex-1 py-6 px-3 flex flex-col gap-2 overflow-y-auto custom-scrollbar overflow-x-hidden">
                {filteredNavItems.map((item) => {
                    const isActive = location.pathname === item.path;
                    return (
                        <Link
                            key={item.path}
                            to={item.path}
                            target={(item as any).isExternal ? "_blank" : undefined}
                            rel={(item as any).isExternal ? "noopener noreferrer" : undefined}
                            onClick={() => setIsMobileOpen(false)}
                            className={`relative flex items-center gap-4 p-3 rounded-xl transition-all group overflow-hidden shrink-0 ${isActive
                                ? 'bg-primary text-black shadow-lg shadow-primary/20'
                                : 'text-gray-400 hover:text-white hover:bg-white/5'
                                }`}
                            title={isCollapsed ? item.label : ''}
                        >
                            <span className={`material-symbols-outlined text-2xl transition-colors ${isActive ? 'font-bold' : 'group-hover:text-primary'
                                }`}>
                                {item.icon}
                            </span>
                            {!isCollapsed && (
                                <span className="font-bold text-sm tracking-wide whitespace-nowrap transition-opacity duration-300">
                                    {item.label}
                                </span>
                            )}
                            {isActive && isCollapsed && (
                                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-black rounded-r-full"></div>
                            )}
                        </Link>
                    );
                })}
            </nav>

            {/* PWA Install Button */}
            {isInstallable && (
                <div className="px-3 pb-2 shrink-0">
                    <button
                        onClick={handleInstallClick}
                        className={`w-full flex items-center gap-4 p-3 rounded-xl transition-all group overflow-hidden bg-primary/10 text-primary border border-primary/20 hover:bg-primary hover:text-black cursor-pointer shadow-lg shadow-primary/5`}
                        title={isCollapsed ? "Install App" : ''}
                    >
                        <span className="material-symbols-outlined text-2xl font-bold">download</span>
                        {!isCollapsed && (
                            <span className="font-bold text-sm tracking-widest uppercase transition-opacity duration-300">
                                Download App
                            </span>
                        )}
                    </button>
                </div>
            )}

            {/* Bottom Toggle Button */}
            <div className="p-4 border-t border-white/5 shrink-0">
                <button
                    onClick={() => setIsCollapsed(!isCollapsed)}
                    className="w-full flex items-center justify-center p-2 rounded-xl bg-white/5 text-gray-400 hover:text-primary hover:bg-white/10 transition-all cursor-pointer"
                >
                    <span className={`material-symbols-outlined transition-transform duration-300 ${!isCollapsed ? 'rotate-180' : ''}`}>
                        chevron_right
                    </span>
                </button>
            </div>
        </aside>
    );
}
