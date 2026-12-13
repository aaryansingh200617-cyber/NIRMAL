/**
 * Builds the production bundle, serves `vite preview`, and runs Lighthouse (via npx lighthouse)
 * for mobile and desktop on `/` and `/app?demo=1`, saving JSON and HTML reports to `docs/lighthouse/`.
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'docs', 'lighthouse');
fs.mkdirSync(outDir, { recursive: true });

const PORT = 4175;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function waitForServer(url, timeoutMs = 30000) {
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

const targets = [
  { name: 'landing-mobile', url: `${BASE}/`, preset: 'mobile' },
  { name: 'landing-desktop', url: `${BASE}/`, preset: 'desktop' },
  { name: 'app-mobile', url: `${BASE}/app?demo=1`, preset: 'mobile' },
  { name: 'app-desktop', url: `${BASE}/app?demo=1`, preset: 'desktop' },
];

const summary = [];
try {
  await waitForServer(BASE);
  for (const t of targets) {
    const outBase = path.join(outDir, t.name);
    const args = [
      '--yes',
      'lighthouse',
      t.url,
      '--output=json',
      '--output=html',
      `--output-path=${outBase}`,
      '--quiet',
      '--chrome-flags=--headless --no-sandbox',
      ...(t.preset === 'desktop' ? ['--preset=desktop'] : []),
    ];
    execFileSync('npx', args, {
      cwd: root,
      shell: true,
      stdio: 'inherit',
      env: { ...process.env, CHROME_PATH },
    });
    const report = JSON.parse(fs.readFileSync(`${outBase}.report.json`, 'utf8'));
    const cats = report.categories;
    const row = {
      name: t.name,
      url: t.url,
      preset: t.preset,
      lighthouseVersion: report.lighthouseVersion,
      fetchTime: report.fetchTime,
      performance: Math.round((cats.performance?.score ?? 0) * 100),
      accessibility: Math.round((cats.accessibility?.score ?? 0) * 100),
      bestPractices: Math.round((cats['best-practices']?.score ?? 0) * 100),
      seo: Math.round((cats.seo?.score ?? 0) * 100),
    };
    summary.push(row);
    console.log(row);
  }
  fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(summary, null, 2));
} finally {
  server.kill();
}
