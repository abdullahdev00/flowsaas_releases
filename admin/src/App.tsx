import { useEffect } from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Navigate } from 'react-router-dom';

const isElectron = typeof window !== 'undefined' && (window as any).isElectron;
const Router = isElectron ? HashRouter : BrowserRouter;
import AdminLayout from './components/layout/AdminLayout';
import Dashboard from './pages/Dashboard';
import Orders from './pages/Orders';
import Menu from './pages/Menu';
import Customers from './pages/Customers';
import Analytics from './pages/Analytics';
import Settings from './pages/Settings';
import ReceiptSettings from './pages/ReceiptSettings';
import Deals from './pages/Deals';
import Coupons from './pages/Coupons';
import OrderTaker from './pages/OrderTaker';
import Tables from './pages/Tables';
import Branches from './pages/Branches';
import { AuthProvider } from './context/AuthContext';
import { SearchProvider } from './context/SearchContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import Login from './pages/Login';
import Staff from './pages/Staff';
import Kitchen from './pages/Kitchen';
import Dispatch from './pages/Dispatch';
import PickupDisplay from './pages/PickupDisplay';
import DisplaySettings from './pages/DisplaySettings';
import Inventory from './pages/Inventory';
import Expenses from './pages/Expenses';
import Suppliers from './pages/Suppliers';
import ResetPassword from './pages/ResetPassword';
import FinanceHub from './pages/FinanceHub';
import TaxManagement from './pages/TaxManagement';
import DeliveryPartners from './pages/DeliveryPartners';
import PlanActivation from './pages/PlanActivation';
import BarcodePrinter from './pages/BarcodePrinter';
import NotFound from './pages/NotFound';
import { useAuth } from './context/AuthContext';
import { ConfigProvider, useConfig } from './context/ConfigContext';
import { usePWAStore } from './store/usePWAStore';
import { ThemeProvider } from './context/ThemeContext';
import { PlanProvider, usePlan } from './context/PlanContext';
import { Lock } from 'lucide-react';
import PlanGuard from './components/auth/PlanGuard';
import OnboardingGuard from './components/auth/OnboardingGuard';
import Onboarding from './pages/Onboarding';
import OfflineOverlay from './components/common/OfflineOverlay';
// import InventoryWatcher from './components/layout/InventoryWatcher';
import NotificationToasts from './components/layout/NotificationToasts';
import ReloadPrompt from './components/ui/ReloadPrompt';
import OrderSyncFinalizer from './components/common/OrderSyncFinalizer';
import { isTechdineApp } from './firebase';
import ActivationLogin from './pages/ActivationLogin';
import { useSqliteInit } from './hooks/sqlite/useSqliteInit';
import { useAutoBusinessDate } from './hooks/sqlite/useAutoBusinessDate';

const AutoBusinessDateWatcher = () => {
  useAutoBusinessDate();
  return null;
};

const ColorInjector = () => {
  const { branding } = useConfig();

  useEffect(() => {
    if (branding.primaryColor) {
      const root = document.documentElement;
      root.style.setProperty('--primary', branding.primaryColor);

      // Generate lighter/darker variations (simplified for now)
      root.style.setProperty('--primary-light', `${branding.primaryColor}ee`);
      root.style.setProperty('--primary-dark', branding.primaryColor);
    }
  }, [branding.primaryColor]);

  return null;
};

const HomeRedirect = () => {
  const { role, permissions, isDeveloper } = useAuth();
  const isLocalMode = typeof window !== 'undefined' && 
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  if (role === 'superadmin' || isDeveloper || permissions.includes('dashboard') || isLocalMode) {
    return <Dashboard />;
  }

  const pageMap: any = {
    'orders': '/orders',
    'kitchen': '/kitchen',
    'dispatch': '/dispatch',
    'order-taker': '/order-taker',
    'tables': '/tables',
    'menu-managment': '/menu-managment',
    'barcode-printer': '/barcode-printer',
    'inventory': '/inventory',
    'expenses': '/expenses',
    'deals': '/deals',
    'coupons': '/coupons',
    'suppliers': '/suppliers',
    'customers': '/customers',
    'staff': '/staff',
    'analytics': '/analytics',
    'finance': '/finance',
    'tax-management': '/tax-management',
    'settings': '/settings',
    'display-settings': '/display-settings',
    'branches': '/branches',
    'receipt-settings': '/receipt-settings',
    'health': '/health'
  };

  const firstRoute = permissions.find(p => pageMap[p]);
  if (firstRoute) {
    return <Navigate to={pageMap[firstRoute]} replace />;
  }

  return <div className="p-10 text-center text-gray-500">Access Restricted</div>;
};

const RouteGuard = ({ children, permission, feature }: { children: React.ReactNode, permission: string, feature?: any }) => {
  const { role, permissions, isDeveloper } = useAuth();
  const { features } = useConfig();
  const { plan } = usePlan();

  // 1. Check Subscription Plan Permissions (HARD LOCK - Even for SuperAdmin, except Developer)
  if (plan?.allowedPermissions && !plan.allowedPermissions.includes(permission) && !isDeveloper) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-10 text-center">
        <div className="w-20 h-20 bg-primary/10 text-primary rounded-full flex items-center justify-center mb-6">
          <Lock size={40} />
        </div>
        <h2 className="text-2xl font-bold text-white mb-2">Feature Locked</h2>
        <p className="text-gray-400 max-w-sm">
          This feature is not available in the <strong>{plan.name}</strong> plan.
          Please contact support to upgrade your subscription.
        </p>
      </div>
    );
  }

  // 2. SuperAdmin and Developer have bypass for Role-based permissions, but NOT for the Plan (unless Developer)
  if (role === 'superadmin' || isDeveloper) return <>{children}</>;

  // 3. Check Global Feature Toggles (Client Config, except Developer)
  if (feature && !features[feature as keyof typeof features] && !isDeveloper) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-10 text-center text-gray-500">
        <div className="font-bold uppercase tracking-widest bg-yellow-500/5 px-6 py-4 rounded-3xl border border-yellow-500/10">
          Feature Disabled for Client
        </div>
      </div>
    );
  }

  // 3. Check User Role Permissions
  if (permissions.includes(permission)) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-10 text-center text-gray-500">
      <div className="font-bold uppercase tracking-widest bg-red-500/5 px-6 py-4 rounded-3xl border border-red-500/10">
        Access Restricted
      </div>
    </div>
  );
};

function App() {
  const setDeferredPrompt = usePWAStore((state) => state.setDeferredPrompt);
  const clearPrompt = usePWAStore((state) => state.clearPrompt);

  // Initialize SQLite database conditionally (watches store toggle)
  useSqliteInit();

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const installedHandler = () => {
      clearPrompt();
    };

    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', installedHandler);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installedHandler);
    };
  }, [setDeferredPrompt, clearPrompt]);

  return (
    <Router>
      <AuthProvider>
        <PlanProvider>
          <ConfigProvider>
            <ThemeProvider>
              <SearchProvider>
                <ColorInjector />
                <OfflineOverlay />
                {/* <InventoryWatcher /> */}
                <NotificationToasts />
                <ReloadPrompt />
                <OrderSyncFinalizer />
                <AutoBusinessDateWatcher />
                {isTechdineApp ? (
                  <ActivationLogin />
                ) : (
                  <Routes>
                    <Route path="/login" element={<Login />} />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route path="/onboarding" element={<ProtectedRoute><OnboardingGuard><Onboarding /></OnboardingGuard></ProtectedRoute>} />
                    <Route path="/*" element={
                      <ProtectedRoute>
                        <PlanGuard>
                          <OnboardingGuard>
                            <AdminLayout>
                              <Routes>
                                <Route path="/" element={<HomeRedirect />} />
                                <Route path="/orders" element={<RouteGuard permission="orders"><Orders /></RouteGuard>} />
                                <Route path="/kitchen" element={<RouteGuard permission="kitchen"><Kitchen /></RouteGuard>} />
                                <Route path="/dispatch" element={<RouteGuard permission="dispatch"><Dispatch /></RouteGuard>} />
                                <Route path="/menu-managment" element={<RouteGuard permission="menu-managment"><Menu /></RouteGuard>} />
                                <Route path="/barcode-printer" element={<RouteGuard permission="barcode-printer" feature="barcodePrinting"><BarcodePrinter /></RouteGuard>} />
                                <Route path="/customers" element={<RouteGuard permission="customers"><Customers /></RouteGuard>} />
                                <Route path="/analytics" element={<RouteGuard permission="analytics" feature="advancedAnalytics"><Analytics /></RouteGuard>} />
                                <Route path="/deals" element={<RouteGuard permission="deals"><Deals /></RouteGuard>} />
                                <Route path="/coupons" element={<RouteGuard permission="coupons"><Coupons /></RouteGuard>} />
                                <Route path="/order-taker" element={<RouteGuard permission="order-taker"><OrderTaker /></RouteGuard>} />
                                <Route path="/tables" element={<RouteGuard permission="tables"><Tables /></RouteGuard>} />
                                <Route path="/inventory" element={<RouteGuard permission="inventory" feature="inventoryManagement"><Inventory /></RouteGuard>} />
                                <Route path="/expenses" element={<RouteGuard permission="expenses" feature="expenseTracking"><Expenses /></RouteGuard>} />
                                 <Route path="/suppliers" element={<RouteGuard permission="suppliers" feature="expenseTracking"><Suppliers /></RouteGuard>} />
                                <Route path="/finance" element={<RouteGuard permission="finance" feature="advancedAccounting"><FinanceHub /></RouteGuard>} />
                                <Route path="/staff" element={<RouteGuard permission="staff"><Staff /></RouteGuard>} />
                                <Route path="/settings" element={<RouteGuard permission="settings"><Settings /></RouteGuard>} />
                                <Route path="/tax-management" element={<RouteGuard permission="tax-management"><TaxManagement /></RouteGuard>} />
                                 <Route path="/branches" element={<RouteGuard permission="branches"><Branches /></RouteGuard>} />
                                 <Route path="/delivery-partners" element={<RouteGuard permission="delivery-partners"><DeliveryPartners /></RouteGuard>} />
                                 <Route path="/receipt-settings" element={<RouteGuard permission="receipt-settings"><ReceiptSettings /></RouteGuard>} />
                                 <Route path="/display-settings" element={<RouteGuard permission="display-settings"><DisplaySettings /></RouteGuard>} />
                                 <Route path="/plan-activation" element={<PlanActivation />} />
                                <Route path="*" element={<NotFound />} />
                              </Routes>
                            </AdminLayout>
                          </OnboardingGuard>
                        </PlanGuard>
                      </ProtectedRoute>
                    } />
                    <Route path="/pickup-status" element={<ProtectedRoute><PickupDisplay /></ProtectedRoute>} />
                    <Route path="/pickup-status/:configId" element={<ProtectedRoute><PickupDisplay /></ProtectedRoute>} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                )}
              </SearchProvider>
            </ThemeProvider>
          </ConfigProvider>
        </PlanProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
