import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import fs from 'fs'
import dotenv from 'dotenv'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // 1. Manually load custom .env2 early
  const env2Path = '.env2';
  if (fs.existsSync(env2Path)) {
    const parsed = dotenv.parse(fs.readFileSync(env2Path, 'utf8'));
    for (const key in parsed) {
      process.env[key] = parsed[key];
    }
  }

  // 2. Load standard Vite envs
  const env = loadEnv(mode, process.cwd(), '');

  return {
    base: './',
    server: {
      host: true,
      port: 5173,
    },
    plugins: [
      react(),
      nodePolyfills(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['pwa-192x192.webp', 'pwa-512x512.webp'],
        manifest: {
          name: `${env.VITE_APP_NAME || 'Restaurant'} - Admin Panel`,
          short_name: `${env.VITE_APP_NAME || 'Restaurant'} Admin`,
          description: `Management dashboard for ${env.VITE_APP_NAME || 'the restaurant'}. Monitor orders, inventory, and staff.`,
          theme_color: env.VITE_APP_THEME_COLOR || '#000000',
          background_color: '#0A0A0A',
          display: 'standalone',
          start_url: '/',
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
          enabled: false, // Turn off PWA in dev to stop console noise and speed up reloads
          type: 'module'
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5MB
          navigateFallbackDenylist: [/^\/api\/.*/, /^https:\/\/firestore\.googleapis\.com\/.*/, /^https:\/\/1\.1\.1\.1\/.*/],

        }
      })
    ],
    build: {
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('pdfjs-dist')) return 'pdfjs';
              if (id.includes('xlsx')) return 'xlsx';
              if (id.includes('firebase')) return 'firebase';
              if (id.includes('jspdf')) return 'jspdf';
              if (id.includes('lucide-react')) return 'icons';
            }
          }
        }
      }
    }
  }
})

