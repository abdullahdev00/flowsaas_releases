import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { Suspense, lazy } from 'react';
import Layout from './components/layout/Layout';

// Lazy load pages
const Home = lazy(() => import('./pages/Home'));
const Menu = lazy(() => import('./pages/Menu'));
const About = lazy(() => import('./pages/About'));
const Cart = lazy(() => import('./pages/Cart'));
const Checkout = lazy(() => import('./pages/Checkout'));
const Profile = lazy(() => import('./pages/Profile'));
const ProductDetails = lazy(() => import('./pages/ProductDetails'));
const OrderSuccessPage = lazy(() => import('./pages/OrderSuccessPage'));
const NotFound = lazy(() => import('./pages/NotFound'));
const SignIn = lazy(() => import('./pages/SignIn'));
import { useSettingsStore } from './store/useSettingsStore';
import { usePWAStore } from './store/usePWAStore';
import { useCartStore } from './store/useCartStore';
import { useBranchStore } from './store/useBranchStore';
import { ConfigProvider } from './context/ConfigContext';

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

function AppContent() {
  const fetchSettings = useSettingsStore(state => state.fetchSettings);
  const checkTableStatus = useSettingsStore(state => state.checkTableStatus);
  const setDeferredPrompt = usePWAStore(state => state.setDeferredPrompt);
  const clearPrompt = usePWAStore(state => state.clearPrompt);
  const tableNumber = useCartStore(state => state.tableNumber);
  const { syncBranches, selectedBranch, setSelectedBranch, branches } = useBranchStore();
  const location = useLocation();

  useEffect(() => {
    fetchSettings(true); // Force fetch on initial mount
    const unsubBranches = syncBranches();
    return () => unsubBranches();
  }, [fetchSettings, syncBranches]);

  // Set default branch if none selected once branches load
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('bid') || params.get('t')) return;

    if (!selectedBranch && branches.length > 0) {
      setSelectedBranch(branches[0]);
    }
  }, [branches, selectedBranch, setSelectedBranch, location.search]);

  // Check for updates on every page navigation (utilizes the 10s cache)
  useEffect(() => {
    fetchSettings();
  }, [location.pathname, fetchSettings]);

  // Check table status whenever tableNumber changes
  useEffect(() => {
    if (tableNumber) {
      checkTableStatus(tableNumber);
    }
  }, [tableNumber, checkTableStatus]);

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
    <>
      <ScrollToTop />
      <Layout>
        <Suspense fallback={
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="flex flex-col items-center gap-4">
              <div className="size-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
              <p className="text-muted text-xs font-black uppercase tracking-widest animate-pulse">Loading...</p>
            </div>
          </div>
        }>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/menu" element={<Menu />} />
            <Route path="/menu/:productSlug" element={<ProductDetails />} />
            <Route path="/about" element={<About />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/signin" element={<SignIn />} />
            <Route path="/order-success/:orderId" element={<OrderSuccessPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </Layout>
    </>
  );
}

function App() {
  return (
    <Router>
      <ConfigProvider>
        <AppContent />
      </ConfigProvider>
    </Router>
  );
}

export default App;
