import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const isRoyale = mode === 'royale';
  return {
    base: './',
    define: {
      'import.meta.env.VITE_APP_EDITION': JSON.stringify(isRoyale ? 'royale' : 'messenger'),
    },
    plugins: [
      react(),
      tailwindcss(),
      ...(isRoyale
        ? [
            {
              name: 'royale-html-title',
              transformIndexHtml(html: string) {
                return html
                  .replace(
                    /<title>.*?<\/title>/,
                    '<title>Anomah Royale - 3D Battle Royale</title>'
                  )
                  .replace(
                    /content="Anomah"/,
                    'content="Anomah Royale"'
                  );
              },
            },
          ]
        : []),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'anomah-logo.png',
        ],
        manifest: {
          id: './',
          name: isRoyale ? 'Anomah Royale - 3D Battle Royale' : 'Anomah Chat - Global Messenger',
          short_name: isRoyale ? 'Anomah Royale' : 'Anomah',
          description: isRoyale
            ? 'Anomah Royale: Standalone offline & local Wi-Fi 3D Battle Royale.'
            : 'Anomah Chat: A global real-time messaging app built by Mahi Muhtasim. Version: MA020.',
          theme_color: '#0b1120',
          background_color: '#0b1120',
          display: 'standalone',
          orientation: isRoyale ? 'landscape' : 'portrait',
          start_url: './',
          scope: './',
          launch_handler: {
            client_mode: 'focus-existing',
          },
          categories: ['social', 'productivity', 'utilities'],
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/images\.unsplash\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'unsplash-images-cache',
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/api\.dicebear\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'dicebear-avatars-cache',
                expiration: {
                  maxEntries: 100,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: process.env.DISABLE_HMR !== 'true',
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve('.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
