import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const android = mode === 'android';
  const base = android ? '/' : '/Ryven/';
  return {
    base,
    build: { outDir: android ? 'dist/android' : 'dist/Ryven', emptyOutDir: true },
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [
      react(),
      VitePWA({
        disable: android,
        registerType: 'autoUpdate',
        injectRegister: false,
        workbox: {
          cacheId: 'ryven',
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,webp,woff2,wav}'],
          navigateFallbackAllowlist: [/^\/Ryven\/(?:[a-z]+\/?)?(?:\?|$)/]
        },
        manifest: {
          id: "/",
          name: "Ryven - Smart Fitness Assistant",
          short_name: "Ryven",
          description: "Your personal fitness assistant.",
          theme_color: "#14110F",
          background_color: "#14110F",
          display: "standalone",
          start_url: base,
          scope: base,
          orientation: "portrait",
          dir: "ltr",
          categories: ["fitness", "health", "lifestyle"],
          prefer_related_applications: false,
          display_override: ["window-controls-overlay", "standalone", "minimal-ui"],
          launch_handler: {
            client_mode: "navigate-existing"
          },
          edge_side_panel: {
            preferred_width: 400
          },
          shortcuts: [
            {
              name: "Calculators",
              short_name: "Calc",
              description: "Open fitness calculators",
              url: `${base}calculator`,
              icons: [{ src: `${base}icon-192.png`, sizes: "192x192", type: "image/png" }]
            }
          ],
          icons: [
            {
              src: `${base}icon-192.png`,
              sizes: "192x192",
              type: "image/png",
              purpose: "any"
            },
            {
              src: `${base}icon-512.png`,
              sizes: "512x512",
              type: "image/png",
              purpose: "any maskable"
            }
          ],
          screenshots: [
            {
              src: `${base}SplashScreen.png`,
              sizes: "1024x1024",
              type: "image/png",
              form_factor: "wide"
            },
            {
              src: `${base}SplashScreen.png`,
              sizes: "1024x1024",
              type: "image/png",
              form_factor: "narrow"
            }
          ]
        }
      })
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      }
    }
  };
});
