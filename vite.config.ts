import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const VIRTUAL_GIPHY_EMULATOR_TOKEN = 'SARI_X_VIRTUAL_KEYLESS_EMULATOR';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const resolvedGiphyKey = env.VITE_GIPHY_API_KEY || VIRTUAL_GIPHY_EMULATOR_TOKEN;

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'favicon-16x16.png',
          'favicon-32x32.png',
          'apple-touch-icon.png',
          'icon-512x512.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-192x192.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'ساري X | منصة الفيديوهات القصيرة والسوق المفتوح',
          short_name: 'ساري X',
          description:
            'منصة ساري X للفيديوهات القصيرة والتجارة الإلكترونية والسوق المفتوح لكافة المجالات بتجربة تفاعلية شاملة ومباشرة.',
          theme_color: '#09090b',
          background_color: '#09090b',
          display: 'standalone',
          orientation: 'portrait',
          dir: 'rtl',
          lang: 'ar',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        injectManifest: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      {
        name: 'pwa-dev-sw-no-hmr-before-connect',
        apply: 'serve',
        transformIndexHtml: {
          order: 'post',
          handler(html: string) {
            return html.replace(
              /<script id="vite-plugin-pwa:register-dev-sw" type="module">[\s\S]*?<\/script>\s*/g,
              ''
            );
          },
        },
      },
      {
        name: 'copy-src-images-to-dist',
        closeBundle() {
          const srcImages = path.resolve(import.meta.dirname, 'src/assets/images');
          const destImages = path.resolve(import.meta.dirname, 'dist/src/assets/images');
          if (fs.existsSync(srcImages)) {
            fs.mkdirSync(path.dirname(destImages), { recursive: true });
            fs.cpSync(srcImages, destImages, { recursive: true });
          }
        },
      },
    ],
    define: {
      'import.meta.env.VITE_GIPHY_API_KEY': JSON.stringify(resolvedGiphyKey),
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
