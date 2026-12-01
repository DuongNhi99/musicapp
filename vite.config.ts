import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

// Decisions:
// - App shell, piano samples, sheet assets and lesson data are precached so the
//   instruments, theory tools and sample lessons work offline after first load.
// - Backing-track audio is intentionally NOT precached. Users download tracks
//   explicitly ("Save offline"); the app stores those in its own Cache Storage
//   bucket and reads them back itself (see services/backing-tracks/offlineCache.ts).
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest: {
        name: 'MUSORA — Music Learning & Practice Studio',
        short_name: 'MUSORA',
        description:
          'Play virtual instruments, tune, practice rhythm, read sheet music and learn music theory — offline-friendly.',
        theme_color: '#10141C',
        background_color: '#10141C',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        categories: ['music', 'education'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json,musicxml,xml,mid}', 'samples/**/*.mp3'],
        globIgnores: ['audio/tracks/**'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/audio\//],
        cleanupOutdatedCaches: true,
        // Take control of the open page as soon as the first install finishes, so a
        // first-time visitor who goes offline can still open pages whose chunks were
        // never loaded. (Updates still wait for the user via the update prompt.)
        clientsClaim: true,
        runtimeCaching: [
          {
            // web fonts: cache so typography works offline (falls back to system fonts otherwise)
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'musora-fonts', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 2000,
  },
});
