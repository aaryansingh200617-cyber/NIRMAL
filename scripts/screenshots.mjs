/**
 * Starts `vite preview`, captures desktop (1440x900) and mobile (390x844) screenshots
 * in demo mode (`/app?demo=1`) to `docs/screenshots/`, verifying "Illustrative, not live"
 * is visible before each capture.
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'docs', 'screenshots');
fs.mkdirSync(outDir, { recursive: true });

const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}`;

const PAGES = [
  { name: 'landing', path: '/', expectDemo: false },
  { name: 'dashboard', path: '/app?demo=1', expectDemo: true },
  { name: 'air-quality', path: '/app/air?demo=1', expectDemo: true },
  { name: 'assistant', path: '/app/assistant?demo=1', expectDemo: true },
  { name: 'indoor', path: '/app/indoor?demo=1', expectDemo: true },
  { name: 'planner', path: '/app/planner?demo=1', expectDemo: true },
  { name: 'map', path: '/app/map?demo=1', expectDemo: true },
  { name: 'family', path: '/app/family?demo=1', expectDemo: true },
  { name: 'impact', path: '/app/impact?demo=1', expectDemo: true },
  { name: 'settings', path: '/app/settings?demo=1', expectDemo: true },
];

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Preview server did not start in time');
}

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--host', '127.0.0.1'], {
  cwd: root,
  shell: true,
  stdio: 'ignore',
});

try {
  await waitForServer(BASE);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const [label, viewport] of [
      ['desktop', { width: 1440, height: 900 }],
      ['mobile', { width: 390, height: 844 }],
    ]) {
      const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      for (const p of PAGES) {
        await page.goto(`${BASE}${p.path}`, { waitUntil: 'domcontentloaded' });
        await page.locator('h1').first().waitFor({ state: 'visible', timeout: 15000 });
        await page.waitForTimeout(700);
        if (p.expectDemo) {
          const bodyText = await page.locator('body').innerText();
          if (!/Illustrative, not live/i.test(bodyText)) {
            throw new Error(`Demo label "Illustrative, not live" missing on ${p.name} (${label})`);
          }
        }
        await page.screenshot({ path: path.join(outDir, `${p.name}-${label}.png`), fullPage: false });
        console.log(`Captured ${p.name}-${label}.png`);
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  server.kill();
}
