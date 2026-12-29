import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const OUT_DIR = path.resolve(__dirname, 'dist')

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // ARCHITECTURE.md §13. Caches the app shell only (JS, CSS, fonts, icons).
    // Never add runtimeCaching for Firestore, Functions or Storage: outlet
    // tablets are shared, and cached records would outlive the sign-out.
    VitePWA({
      // The new version waits until the user taps Update, so a deploy never
      // reloads a half-filled form. src/lib/pwa.ts registers and activates it.
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: '/',
        name: 'NourishOS',
        short_name: 'NourishOS',
        description: 'Nourish Group Indonesia operations platform',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#0E4F47',
        background_color: '#F4F5F3',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/favicon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['index.html', 'favicon.png', 'assets/*.{js,css,woff2}'],
        // The main chunk (1.7 MB) is close to Workbox's 2 MiB default, and
        // passing it would fail the build.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // Shows push notifications and opens their page.
        importScripts: ['/push-sw.js'],
        navigateFallback: '/index.html',
        // Firebase Auth's reserved paths, in case authDomain ever moves here.
        navigateFallbackDenylist: [/^\/__\//],
        cleanupOutdatedCaches: true,
        manifestTransforms: [
          // Cloudflare Pages answers a missing file with index.html and a 200.
          // Without a hash check, a worker installing mid-deploy could cache
          // that HTML as a script and break the installed app. index.html is
          // left out because Cloudflare may inject into HTML.
          (entries) => ({
            manifest: entries.map((entry) =>
              entry.url.startsWith('assets/')
                ? {
                    ...entry,
                    integrity: `sha384-${createHash('sha384')
                      .update(readFileSync(path.join(OUT_DIR, entry.url)))
                      .digest('base64')}`,
                  }
                : entry,
            ),
          }),
        ],
      },
    }),
  ],
  build: { outDir: OUT_DIR },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    // The gstack tooling churns temp files under .gstack/ (gitignored, but Vite
    // only ignores node_modules and .git by default). A temp file that vanishes
    // between readdir and lstat makes chokidar emit an unhandled error event,
    // which takes the whole dev server down with UNKNOWN: lstat '.gstack/...'.
    watch: { ignored: ['**/.gstack/**', '**/graphify-out/**'] },
  },
})
