import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['pwa-192x192.webp', 'pwa-512x512.webp'],
        manifest: {
          name: env.VITE_APP_TITLE || 'Restaurant App',
          short_name: env.VITE_APP_NAME || 'Restaurant',
          description: env.VITE_APP_DESCRIPTION || 'Order food online',
          theme_color: env.VITE_APP_THEME_COLOR || '#000000',
          background_color: '#0A0A0A',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: 'pwa-192x192.webp',
              sizes: '192x192',
              type: 'image/webp'
            },
            {
              src: 'pwa-512x512.webp',
              sizes: '512x512',
              type: 'image/webp'
            },
            {
              src: 'pwa-512x512.webp',
              sizes: '512x512',
              type: 'image/webp',
              purpose: 'any maskable'
            }
          ]
        },
        devOptions: {
          enabled: true,
          type: 'module'
        },
        workbox: {
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/res\.cloudinary\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'cloudinary-images',
                expiration: {
                  maxEntries: 200,
                  maxAgeSeconds: 30 * 24 * 60 * 60, // 30 Days
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        }
      })
    ],
    server: {
      port: 5174,
      host: true,
      strictPort: true
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-firebase': ['firebase/app', 'firebase/firestore', 'firebase/auth', 'firebase/storage', 'firebase/analytics'],
            'vendor-react': ['react', 'react-dom', 'react-router-dom'],
            'vendor-utils': ['zustand', '@tanstack/react-query', 'html5-qrcode']
          }
        }
      },
      chunkSizeWarningLimit: 1000,
      minify: 'esbuild',
      cssMinify: true,
      sourcemap: false
    }
  }
})

