/**
 * Generates favicon, app icons, maskable icon, and og-image.png from the brand SVGs
 * using Playwright (system Chrome) and packs favicon.ico (32x32 PNG-in-ICO).
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const markSvg = fs.readFileSync(path.join(pub, 'brand', 'logo-mark.svg'), 'utf8');

// Copy logo-mark.svg as favicon.svg
fs.writeFileSync(path.join(pub, 'favicon.svg'), markSvg);

/** Wraps a PNG buffer in a standard 32x32 ICO container. */
function pngToIco(pngBuf, size = 32) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(1, 4); // 1 image

  const entry = Buffer.alloc(16);
  entry.writeUInt8(size === 256 ? 0 : size, 0);
  entry.writeUInt8(size === 256 ? 0 : size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(pngBuf.length, 8);
  entry.writeUInt32LE(22, 12); // offset = 6 + 16
  return Buffer.concat([header, entry, pngBuf]);
}

const iconHtml = (svg, bg = 'transparent', padPct = 0) => `<!doctype html>
<html><body style="margin:0;width:100vw;height:100vh;display:grid;place-items:center;background:${bg};">
  <div style="width:${100 - padPct * 2}%;height:${100 - padPct * 2}%;display:grid;place-items:center;">
    ${svg.replace('<svg ', '<svg style="width:100%;height:100%;display:block;" ')}
  </div>
</body></html>`;

const ogHtml = `<!doctype html>
<html>
<head>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: Inter, 'Segoe UI', system-ui, sans-serif; }
  body {
    width: 1200px; height: 630px; background: #F5F7F5; color: #263B34;
    display: flex; align-items: center; justify-content: space-between;
    padding: 56px 64px; gap: 48px;
  }
  .left { flex: 1.25; display: flex; flex-direction: column; gap: 22px; }
  .brand { display: flex; align-items: center; gap: 16px; font-size: 32px; font-weight: 800; color: #0F6444; }
  .brand svg { width: 58px; height: 58px; }
  h1 { font-size: 62px; line-height: 1.08; font-weight: 800; letter-spacing: -0.02em; color: #263B34; }
  p.sub { font-size: 27px; line-height: 1.35; color: #51655D; max-width: 600px; }
  .card {
    width: 390px; background: #FFFFFF; border: 2px solid #DFE6E2; border-radius: 28px;
    padding: 32px 28px; display: flex; flex-direction: column; align-items: center; gap: 14px;
    box-shadow: 0 14px 36px rgba(38,59,52,0.08);
  }
  .demo-pill {
    background: #FDF3DC; border: 1.5px solid #F5C66B; color: #263B34;
    font-size: 16px; font-weight: 700; padding: 6px 14px; border-radius: 999px;
  }
  .badge {
    background: #F5C66B; color: #263B34; font-size: 20px; font-weight: 700;
    padding: 8px 20px; border-radius: 999px;
  }
  .meta { font-size: 16px; color: #51655D; text-align: center; }
</style>
</head>
<body>
  <div class="left">
    <div class="brand">
      ${markSvg}
      <span>BreatheWise · NIRMAL</span>
    </div>
    <h1>Breathe Better.<br/>Live Smarter.</h1>
    <p class="sub">Real-time AQI with verified source, station distance &amp; measurement time.</p>
  </div>
  <div class="card">
    <span class="demo-pill">Illustrative, not live</span>
    <svg viewBox="0 0 200 112" width="280" height="156">
      <path d="M 18 100 A 82 82 0 0 1 46 38" stroke="#16845B" stroke-width="14" stroke-linecap="round" fill="none" opacity="0.45"/>
      <path d="M 52 34 A 82 82 0 0 1 100 18" stroke="#84CC16" stroke-width="14" stroke-linecap="round" fill="none" opacity="0.45"/>
      <path d="M 106 18 A 82 82 0 0 1 154 38" stroke="#F5C66B" stroke-width="14" stroke-linecap="round" fill="none"/>
      <path d="M 160 44 A 82 82 0 0 1 182 100" stroke="#E98282" stroke-width="14" stroke-linecap="round" fill="none" opacity="0.45"/>
      <circle cx="136" cy="27" r="8" fill="#FFFFFF" stroke="#263B34" stroke-width="4"/>
      <text x="100" y="84" text-anchor="middle" font-size="42" font-weight="800" fill="#263B34">183</text>
      <text x="100" y="104" text-anchor="middle" font-size="13" font-weight="600" fill="#51655D">India NAQI</text>
    </svg>
    <span class="badge">Moderately polluted</span>
    <p class="meta">Sample preview · New Delhi</p>
  </div>
</body>
</html>`;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();

  const icons = [
    { file: 'favicon-16.png', size: 16, bg: 'transparent', pad: 0 },
    { file: 'favicon-32.png', size: 32, bg: 'transparent', pad: 0 },
    { file: 'apple-touch-icon.png', size: 180, bg: '#DDF4E8', pad: 10 },
    { file: 'icon-192.png', size: 192, bg: '#DDF4E8', pad: 8 },
    { file: 'icon-512.png', size: 512, bg: '#DDF4E8', pad: 8 },
    // Maskable safe zone is the central 80% (10% padding on each side, plus inner mark padding)
    { file: 'icon-maskable-512.png', size: 512, bg: '#DDF4E8', pad: 14 },
  ];

  let png32;
  for (const { file, size, bg, pad } of icons) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(iconHtml(markSvg, bg, pad));
    const buf = await page.screenshot({ type: 'png', omitBackground: bg === 'transparent' });
    fs.writeFileSync(path.join(pub, file), buf);
    if (size === 32) png32 = buf;
  }

  fs.writeFileSync(path.join(pub, 'favicon.ico'), pngToIco(png32, 32));

  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(ogHtml);
  await page.screenshot({ path: path.join(pub, 'og-image.png'), type: 'png' });
  console.log('Generated brand icons and og-image.png in public/');
} finally {
  await browser.close();
}
