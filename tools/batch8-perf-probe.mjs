/**
 * Batch 8 — پراب تشخیصی افت FPS صفحهٔ عمومی (فقط محلی، بدون Production).
 * هر سناریو یک اثر بصری را موقتاً خاموش می‌کند تا علت واقعی افت مشخص شود.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
const PORT = 3001;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const server = createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.join(OUT, pathname);
  if (pathname.endsWith('/')) file = path.join(file, 'index.html');
  if (!existsSync(file) && existsSync(`${file}.html`)) file = `${file}.html`;
  if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!existsSync(file)) { res.statusCode = 404; res.end('nf'); return; }
  res.setHeader('content-type', MIME[path.extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const tab = await connect(9224, { fallbackToFirst: true });
// پنجرهٔ دیگر (مدیر) موقتاً minimize می‌شود تا پنجرهٔ اندازه‌گیری واقعاً در پیش‌زمینه باشد.
const other = await connect(9222, { urlIncludes: 'arasanad.ir', fallbackToFirst: false }).catch(() => null);
let otherWindowId = null;
if (other) {
  otherWindowId = (await other.send('Browser.getWindowForTarget', {})).windowId;
  await other.send('Browser.setWindowBounds', { windowId: otherWindowId, bounds: { windowState: 'minimized' } }).catch(() => {});
  await other.close();
}
const ownWindowId = (await tab.send('Browser.getWindowForTarget', {})).windowId;
await tab.send('Browser.setWindowBounds', { windowId: ownWindowId, bounds: { windowState: 'normal' } }).catch(() => {});
await tab.bringToFront();
await tab.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
await tab.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
await tab.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await tab.navigate(`http://127.0.0.1:${PORT}/`);
await tab.waitReady();
await sleep(2500);

const sample = () => tab.evaluate(`new Promise((resolve) => {
  const duration = 2500; let frames = 0; let long = 0; let start = performance.now(); let last = start;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  let done = false;
  const finish = (stalled) => {
    if (done) return; done = true;
    const e = performance.now() - start;
    window.scrollTo(0, 0);
    resolve({ fps: stalled ? 0 : Math.round(frames / (e / 1000) * 10) / 10, long, stalled });
  };
  setTimeout(() => finish(true), duration + 1200);
  const tick = (now) => {
    frames++; if (now - last > 50) long++; last = now;
    const t = now - start;
    if (maxScroll > 0) window.scrollTo(0, Math.round((Math.sin(t / 600) * 0.5 + 0.5) * Math.min(maxScroll, 1400)));
    if (t < duration) requestAnimationFrame(tick);
    else finish(false);
  };
  requestAnimationFrame(tick);
})`, { timeoutMs: 15000 });

const withStyle = async (css) => {
  await tab.evaluate(`(() => {
    document.getElementById('probe-style')?.remove();
    if (${JSON.stringify(css)}) {
      const s = document.createElement('style'); s.id = 'probe-style'; s.textContent = ${JSON.stringify(css)};
      document.head.appendChild(s);
    }
    return true;
  })()`);
  await sleep(400);
  return sample();
};

const out = {};
out.meta = await tab.evaluate(`({ scrollHeight: document.body.scrollHeight, icons: document.querySelectorAll('svg.icon').length, images: document.images.length, visibility: document.visibilityState, focused: document.hasFocus() })`);
out.base1 = await withStyle('');
out.base2 = await withStyle('');
out.noAnim = await withStyle('*,*::before,*::after{animation:none!important;transition:none!important}');
out.noPcSection = await withStyle('.pc-section{display:none!important}');
out.noHero = await withStyle('.hero{display:none!important}');
out.noGlowAnim = await withStyle('.pc-summary__amount::before{animation:none!important}');
out.noPcShadow = await withStyle('.pc-section{box-shadow:none!important}');
out.noPcBgImage = await withStyle('.pc-section{background-image:none!important}');
out.noHeroMock = await withStyle('.hero-mock{display:none!important}');
out.noReveal = await withStyle('html.reveal-armed [data-reveal], html.reveal-armed [data-reveal] *{opacity:1!important;transform:none!important;clip-path:none!important;transition:none!important}');
out.base3 = await withStyle('');

console.log(JSON.stringify(out, null, 2));
await tab.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
await tab.navigate('https://arasanad.ir/').catch(() => {});
await tab.close();
if (otherWindowId !== null) {
  const restore = await connect(9222, { urlIncludes: 'arasanad.ir', fallbackToFirst: false }).catch(() => null);
  if (restore) {
    await restore.send('Browser.setWindowBounds', { windowId: otherWindowId, bounds: { windowState: 'normal' } }).catch(() => {});
    await restore.close();
  }
}
server.close();
