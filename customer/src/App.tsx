import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import Layout from './components/layout/Layout';
import Home from './pages/Home';
import Menu from './pages/Menu';
import About from './pages/About';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import Profile from './pages/Profile';
import ProductDetails from './pages/ProductDetails';
import NotFound from './pages/NotFound';
import { useSettingsStore } from './store/useSettingsStore';
import { usePWAStore } from './store/usePWAStore';
import { useCartStore } from './store/useCartStore';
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
  const location = useLocation();

  useEffect(() => {
    fetchSettings(true); // Force fetch on initial mount
  }, [fetchSettings]);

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
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/menu" element={<Menu />} />
          <Route path="/menu/:productSlug" element={<ProductDetails />} />
          <Route path="/about" element={<About />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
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
