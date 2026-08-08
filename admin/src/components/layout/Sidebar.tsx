import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useConfig } from '../../context/ConfigContext';
import { usePlan } from '../../context/PlanContext';
import { usePWAStore } from '../../store/usePWAStore';
import {
    LayoutDashboard, ScrollText, ChefHat, Truck, MonitorSmartphone, Armchair,
    UtensilsCrossed, Package2, Wallet, Tag, Ticket, Users,
    UserCog, LineChart, Settings, Tv, ShieldCheck,
    X, Download, ChevronRight, BookUser, Receipt, Landmark, Building2, Terminal, Barcode
} from 'lucide-react';
import { getSidebarOverrides } from '../../config/sidebarConfig';


interface SidebarProps {
    isCollapsed: boolean;
    setIsCollapsed: (value: boolean) => void;
    isMobileOpen: boolean;
    setIsMobileOpen: (value: boolean) => void;
}

export default function Sidebar({ isCollapsed, setIsCollapsed, isMobileOpen, setIsMobileOpen }: SidebarProps) {
    const location = useLocation();

    const { role, permissions, isDeveloper } = useAuth();
    const { features } = useConfig();
    const { plan } = usePlan();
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
        { id: 'dashboard', label: 'Dashboard', path: '/', icon: <LayoutDashboard size={24} /> },
        { id: 'orders', label: 'Orders', path: '/orders', icon: <ScrollText size={24} /> },
        { id: 'order-taker', label: 'Order Taker', path: '/order-taker', icon: <MonitorSmartphone size={24} /> },
        { id: 'kitchen', label: 'Kitchen', path: '/kitchen', icon: <ChefHat size={24} /> },
        { id: 'dispatch', label: 'Dispatch', path: '/dispatch', icon: <Truck size={24} /> },
        { id: 'tables', label: 'Tables', path: '/tables', icon: <Armchair size={24} /> },
        { id: 'menu', label: 'Menu Management', path: '/menu-managment', icon: <UtensilsCrossed size={24} />, permission: 'menu-managment' },
        { id: 'barcode-printer', label: 'Barcode Printer', path: '/barcode-printer', icon: <Barcode size={24} />, feature: 'barcodePrinting', permission: 'barcode-printer' },
        { id: 'deals', label: 'Deals', path: '/deals', icon: <Tag size={24} /> },
        { id: 'coupons', label: 'Coupons', path: '/coupons', icon: <Ticket size={24} /> },
        { id: 'inventory', label: 'Inventory', path: '/inventory', icon: <Package2 size={24} /> },
        { id: 'expenses', label: 'Expenses', path: '/expenses', icon: <Wallet size={24} /> },
        { id: 'suppliers', label: 'Suppliers (Khata)', path: '/suppliers', icon: <BookUser size={24} /> },
        { id: 'customers', label: 'Customers', path: '/customers', icon: <Users size={24} /> },
        { id: 'staff', label: 'Staff', path: '/staff', icon: <UserCog size={24} /> },
        { id: 'analytics', label: 'Analytics', path: '/analytics', icon: <LineChart size={24} /> },
        { id: 'finance', label: 'Finance Center', path: '/finance', icon: <Landmark size={24} /> },
        { id: 'display-settings', label: 'TV Display', path: '/display-settings', icon: <Tv size={24} /> },
        { id: 'tax-management', label: 'Tax Compliance', path: '/tax-management', icon: <ShieldCheck size={24} /> },
         { id: 'settings', label: 'Settings', path: '/settings', icon: <Settings size={24} /> },
         { id: 'delivery-partners', label: 'Delivery Partners', path: '/delivery-partners', icon: <Truck size={24} />, feature: 'marketplace', permission: 'delivery-partners' },
         { id: 'receipt-settings', label: 'Receipt Settings', path: '/receipt-settings', icon: <Receipt size={24} /> },
         { id: 'branches', label: 'Branches', path: '/branches', icon: <Building2 size={24} /> },
        { id: 'plan-activation', label: 'Plan Activation', path: '/plan-activation', icon: <Terminal size={24} />, developerOnly: true },
    ];


    const filteredNavItems = navItems.filter(item => {
        const requiredPermission = (item as any).permission || item.id;
        
        // 1. Check Plan Permissions First (applies to everyone including superadmin, EXCEPT isDeveloper)
        if (plan?.allowedPermissions && !isDeveloper) {
            if (!plan.allowedPermissions.includes(requiredPermission)) {
                return false;
            }
        }

        // 2. Check Feature Toggle
        if ((item as any).feature && !features[(item as any).feature as keyof typeof features]) {
            return false;
        }

        if ((item as any).developerOnly) return isDeveloper;
        
        const isSuperAdmin = role?.toLowerCase() === 'superadmin';
        if (isSuperAdmin) return true;
        
        return permissions.includes(requiredPermission);
    });

    const isExpanded = !isCollapsed || isMobileOpen;

    return (
        <aside
            className={`fixed left-0 top-0 h-full z-[60] bg-surface border-r border-border-subtle transition-all duration-300 ease-in-out flex flex-col ${isExpanded ? 'w-64' : 'w-20'} ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
        >
            {/* Logo Section */}
            <div className="h-20 flex items-center px-5 border-b border-border-subtle overflow-hidden justify-between shrink-0">
                <div className="flex items-center">
                    <div className="min-w-[40px] size-10 flex items-center justify-center text-primary bg-surface-light rounded-xl border border-border-subtle shadow-[0_0_15px_rgba(var(--primary),0.1)]">
                        <ShieldCheck className="text-2xl font-bold" size={24} />
                    </div>
                    {isExpanded && (
                        <div className="ml-3 transition-opacity duration-300 whitespace-nowrap">
                            <h2 className="text-sm font-black leading-none tracking-widest uppercase text-text-main">Tech Dine</h2>
                            <span className="text-[10px] text-primary font-black uppercase tracking-widest">By FlowSaas</span>
                        </div>
                    )}
                </div>
                <button
                    onClick={() => setIsMobileOpen(false)}
                    className="lg:hidden p-2 text-text-muted hover:text-text-main cursor-pointer"
                >
                    <X size={24} />
                </button>
            </div>

            {/* Nav Items */}
            <nav className="flex-1 py-6 px-3 flex flex-col gap-2 overflow-y-auto no-scrollbar overflow-x-hidden">
                {(() => {
                    const overrides = getSidebarOverrides(plan?.businessType, features?.scanCentricMode);
                    return filteredNavItems.map((item) => {
                        const isActive = location.pathname === item.path;
                        const override = overrides[item.id];
                        const label = override?.label || item.label;
                        const icon = override?.icon || item.icon;
                        
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                target={(item as any).isExternal ? "_blank" : undefined}
                                rel={(item as any).isExternal ? "noopener noreferrer" : undefined}
                                onClick={() => setIsMobileOpen(false)}
                                className={`relative flex items-center gap-4 p-3 rounded-xl transition-all group overflow-hidden shrink-0 ${isActive
                                    ? 'bg-primary text-white shadow-lg shadow-primary/20'
                                    : 'text-text-muted hover:text-text-main hover:bg-surface-light'
                                    }`}
                                title={!isExpanded ? label : ''}
                            >
                                <span className={`text-2xl transition-colors ${isActive ? 'font-bold' : 'group-hover:text-primary'
                                    }`}>
                                    {icon}
                                </span>
                                {isExpanded && (
                                    <span className="font-bold text-sm tracking-wide whitespace-nowrap transition-opacity duration-300">
                                        {label}
                                    </span>
                                )}
                                {isActive && !isExpanded && (
                                    <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-white rounded-r-full"></div>
                                )}
                            </Link>
                        );
                    });
                })()}
            </nav>

            {/* PWA Install Button */}
            {isInstallable && (
                <div className="px-3 pb-2 shrink-0">
                    <button
                        onClick={handleInstallClick}
                        className={`w-full flex items-center gap-4 p-3 rounded-xl transition-all group overflow-hidden bg-primary/10 text-primary border border-border-subtle hover:bg-primary hover:text-black cursor-pointer shadow-lg shadow-primary/5`}
                        title={!isExpanded ? "Install App" : ''}
                    >
                        <Download className="text-2xl font-bold" size={24} />
                        {isExpanded && (
                            <span className="font-bold text-sm tracking-widest uppercase transition-opacity duration-300">
                                Download App
                            </span>
                        )}
                    </button>
                </div>
            )}

            {/* Bottom Toggle Button */}
            <div className="p-4 border-t border-border-subtle shrink-0">
                <button
                    onClick={() => setIsCollapsed(!isCollapsed)}
                    className="w-full flex items-center justify-center p-2 rounded-xl bg-surface-light text-text-muted hover:text-primary hover:bg-surface-lighter transition-all cursor-pointer"
                >
                    <ChevronRight className={`transition-transform duration-300 ${!isCollapsed ? 'rotate-180' : ''}`} size={24} />
                </button>
            </div>
        </aside>
    );
}
