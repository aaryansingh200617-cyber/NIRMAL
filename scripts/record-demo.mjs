/**
 * Records a walkthrough demo video in demo mode (`/app?demo=1`) using Playwright recordVideo.
 * Writes `docs/demo.webm` and, if ffmpeg is installed, optimised `docs/demo.mp4` and `docs/demo.gif`.
 */
import { chromium } from 'playwright';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docsDir = path.join(root, 'docs');
const tmpDir = path.join(docsDir, '.tmp-video');
fs.mkdirSync(tmpDir, { recursive: true });

const PORT = 4174;
const BASE = `http://127.0.0.1:${PORT}`;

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

let videoPath = null;
try {
  await waitForServer(BASE);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: tmpDir, size: { width: 1280, height: 720 } },
    });
    const page = await ctx.newPage();

    // 1. Landing
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.locator('h1').first().waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(1600);

    // 2. Demo dashboard & "Where this came from"
    await page.goto(`${BASE}/app?demo=1`, { waitUntil: 'domcontentloaded' });
    await page.locator('h1').first().waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(1600);
    const provenanceSummary = page.locator('summary', { hasText: 'Where this came from' });
    if (await provenanceSummary.count()) {
      await provenanceSummary.first().click();
      await page.waitForTimeout(1400);
    }

    // 3. Assistant (English + Hindi)
    await page.goto(`${BASE}/app/assistant?demo=1`, { waitUntil: 'domcontentloaded' });
    await page.locator('h1').first().waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(1000);
    const firstPrompt = page.locator('[aria-label="Suggested questions"] button').first();
    if (await firstPrompt.count()) {
      await firstPrompt.click();
      await page.waitForTimeout(1500);
    }
    const langSelect = page.locator('select[aria-label="Language"]').first();
    if (await langSelect.count()) {
      await langSelect.selectOption('hi');
      await page.waitForTimeout(1200);
    }

    // 4. Family & Smog Mode
    await page.goto(`${BASE}/app/family?demo=1`, { waitUntil: 'domcontentloaded' });
    await page.locator('h1').first().waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(1200);
    const smogSwitch = page.getByRole('switch', { name: /Emergency Smog Mode/i });
    if (await smogSwitch.count()) {
      await smogSwitch.click();
      await page.waitForTimeout(1200);
    }

    // 5. Planner, Map, Impact
    for (const p of ['/app/planner?demo=1', '/app/map?demo=1', '/app/impact?demo=1']) {
      await page.goto(`${BASE}${p}`, { waitUntil: 'domcontentloaded' });
      await page.locator('h1').first().waitFor({ state: 'visible', timeout: 15000 });
      await page.waitForTimeout(1400);
    }

    videoPath = await page.video()?.path();
    await ctx.close();
  } finally {
    await browser.close();
  }
} finally {
  server.kill();
}

if (videoPath && fs.existsSync(videoPath)) {
  const webmOut = path.join(docsDir, 'demo.webm');
  fs.copyFileSync(videoPath, webmOut);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('Saved docs/demo.webm');

  const findFfmpeg = () => {
    try {
      execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
      return 'ffmpeg';
    } catch {
      const msPw = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
      if (fs.existsSync(msPw)) {
        for (const d of fs.readdirSync(msPw)) {
          if (d.startsWith('ffmpeg-')) {
            const exe = path.join(msPw, d, 'ffmpeg-win64.exe');
            if (fs.existsSync(exe)) return exe;
          }
        }
      }
      return null;
    }
  };

  const ff = findFfmpeg();
  if (ff) {
    try {
      execFileSync(ff, ['-y', '-i', webmOut, '-c:v', 'libx264', '-crf', '28', '-preset', 'fast', '-pix_fmt', 'yuv420p', path.join(docsDir, 'demo.mp4')], { stdio: 'ignore' });
      execFileSync(ff, ['-y', '-i', webmOut, '-vf', 'fps=8,scale=800:-1:flags=lanczos', path.join(docsDir, 'demo.gif')], { stdio: 'ignore' });
      console.log('Generated docs/demo.mp4 and docs/demo.gif');
    } catch {
      // Playwright's minimal ffmpeg only has webm/png; extract scaled frames and build demo.gif with Python PIL
      const framesDir = path.join(docsDir, '.tmp-frames');
      fs.mkdirSync(framesDir, { recursive: true });
      try {
        execFileSync(ff, ['-y', '-i', webmOut, '-r', '3', '-vf', 'scale=800:-1', path.join(framesDir, 'frame_%04d.png')], { stdio: 'ignore' });
        execFileSync('python', [
          '-c',
          `import glob; from PIL import Image; fs=sorted(glob.glob(r'${framesDir}\\*.png')); imgs=[Image.open(f).convert('P', palette=Image.ADAPTIVE, colors=128) for f in fs]; imgs[0].save(r'${path.join(docsDir, 'demo.gif')}', save_all=True, append_images=imgs[1:], duration=250, loop=0, optimize=True) if imgs else None`,
        ], { stdio: 'ignore' });
        console.log('Generated docs/demo.gif from webm frames');
      } catch {
        console.log('Full ffmpeg not found — kept docs/demo.webm only');
      } finally {
        fs.rmSync(framesDir, { recursive: true, force: true });
      }
    }
  } else {
    console.log('ffmpeg not found — kept docs/demo.webm only');
  }
}
