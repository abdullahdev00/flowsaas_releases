import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

import AuthProvider from './components/providers/AuthProvider.tsx'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { registerSW } from 'virtual:pwa-register'

// Register PWA service worker with detailed logs
registerSW({
  immediate: true,
  onNeedRefresh() {
    console.log('%c[DIAGNOSTIC] PWA: New content available! Silent reload might follow if autoUpdate is on.', 'background: #ff5722; color: #fff; padding: 2px 5px;');
  },
  onOfflineReady() {
    console.log('[DIAGNOSTIC] PWA: App is ready for offline use.');
  },
  onRegisteredSW(swUrl) {
    console.log('[DIAGNOSTIC] PWA: Service Worker registered at:', swUrl);
  }
})

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 30, // 30 minutes
      gcTime: 1000 * 60 * 60 * 24, // 24 hours
      refetchOnWindowFocus: false, // Prevents server load on tab switch
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
