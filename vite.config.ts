/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
