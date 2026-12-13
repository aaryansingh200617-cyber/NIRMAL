/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function htmlSiteUrlFallback(): Plugin {
  return {
    name: 'html-site-url-fallback',
    transformIndexHtml(html) {
      const url = (process.env.VITE_SITE_URL ?? '').replace(/\/$/, '');
      if (!url) {
        return html
          .replace(/<link rel="canonical"[^>]*>\s*/i, '')
          .replace(/%VITE_SITE_URL%/g, '');
      }
      return html.replace(/%VITE_SITE_URL%/g, url);
    },
  };
}

function pwaManifestPlugin(): Plugin {
  return {
    name: 'pwa-sw-precache',
    closeBundle() {
      const dist = fileURLToPath(new URL('./dist', import.meta.url));
      const swPath = path.join(dist, 'sw.js');
      if (!fs.existsSync(swPath)) return;
      const urls = new Set<string>(['/', '/index.html', '/manifest.webmanifest']);
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else {
            const rel = `/${path.relative(dist, full).replace(/\\/g, '/')}`;
            if (rel === '/sw.js' || rel.endsWith('.mp4') || rel.endsWith('.map')) continue;
            urls.add(rel);
          }
        }
      };
      walk(dist);
      const version = Date.now().toString(36);
      const src = fs
        .readFileSync(swPath, 'utf8')
        .replace('__CACHE_VERSION__', version)
        .replace('__PRECACHE_URLS__', JSON.stringify([...urls]));
      fs.writeFileSync(swPath, src);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), htmlSiteUrlFallback(), pwaManifestPlugin()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    port: 5173,
    proxy: {
      '/api/cpcb': {
        target: 'https://api.data.gov.in',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/cpcb/, '/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69'),
      },
      '/api/openaq': {
        target: 'https://api.openaq.org',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/openaq/, '/v3'),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
