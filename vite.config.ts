import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { VitePWA } from 'vite-plugin-pwa';

const SINGLE = !!process.env.SINGLE;
// Alamat dasar, mis. BASE=/stok-barang-qoffee/ untuk GitHub Pages. Default '/' (Vercel, Netlify, dll.).
const BASE = process.env.BASE || '/';

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    // PWA: bisa di-install ke layar utama HP & dibuka tanpa internet.
    ...(SINGLE
      ? [viteSingleFile()]
      : [
          VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icon.svg', 'apple-touch-icon.png'],
            manifest: {
              name: 'Manajemen Stok Barang',
              short_name: 'Stok Barang',
              description: 'Kelola stok, lebih mudah!',
              lang: 'id',
              start_url: BASE,
              scope: BASE,
              display: 'standalone',
              orientation: 'portrait',
              background_color: '#F4F7FD',
              theme_color: '#0B4FD6',
              icons: [
                { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
            workbox: {
              globPatterns: ['**/*.{js,css,html,svg,png}'],
              maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
              navigateFallback: `${BASE}index.html`,
              runtimeCaching: [
                {
                  urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/,
                  handler: 'CacheFirst',
                  options: { cacheName: 'google-fonts', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }, cacheableResponse: { statuses: [0, 200] } },
                },
              ],
            },
          }),
        ]),
  ],
  build: { outDir: SINGLE ? 'dist-single' : 'dist' },
});
