/** Batch 12 — راستیآزمایی متمرکز یافتههای UAT (ترتیبی، سبک، ایزوله). */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BE = path.resolve(ROOT, '..', 'arasanad_backend');
const OUT = path.join(ROOT, 'out');
const BASE = 'http://localhost:3000';
const PORT = 9333;
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROFILE = path.resolve(ROOT, '..', '.uat-tmp', 'b12-verify-profile');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  let f = path.join(OUT, p);
  if (p.endsWith('/')) f = path.join(f, 'index.html');
  if (!existsSync(f) && existsSync(`${f}.html`)) f = `${f}.html`;
  if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!existsSync(f)) { res.statusCode = 404; res.end('not found'); return; }
  res.setHeader('content-type', MIME[path.extname(f)] ?? 'application/octet-stream');
  res.end(readFileSync(f));
});

const CASES = [
  { route: '/panel/pay/', width: 768, height: 1024 },
  { route: '/panel/projects/new/', width: 1024, height: 768 },
  { route: '/pricing/', width: 1440, height: 900 },
  { route: '/pricing/', width: 1024, height: 768 },
  { route: '/privacy/', width: 1440, height: 900 },
  { route: '/admin/reports/', width: 390, height: 844 },
  { route: '/admin/settings/', width: 390, height: 844 },
  { route: '/dev/components/', width: 1024, height: 768 },
  { route: '/dev/components/', width: 390, height: 844 },
  { route: '/', width: 390, height: 844 },
];

const report = { measuredAt: new Date().toISOString(), cases: [], showcase: null, calculator: null };
let chrome, cdp, worker;
try {
  worker = spawn(process.execPath, ['--import', './tests/support/cloudflare-loader.mjs', 'tools/uat/local-stack.mjs', 'serve', '--port=8787'], { cwd: BE, stdio: 'ignore' });
  await new Promise((r) => server.listen(3000, '127.0.0.1', r));
  await sleep(1500);
  chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--lang=fa-IR', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i += 1) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1000) }); if (r.ok) break; } catch { /* wait */ } await sleep(300); }
  cdp = await connect(PORT, { fallbackToFirst: true });
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Network.enable').catch(() => {});
  await cdp.send('Network.setBlockedURLs', { urls: ['*worldtimeapi*', '*timeapi.io*', '*fonts.googleapis*', '*fonts.gstatic*'] }).catch(() => {});
  for (const c of CASES) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: c.width, height: c.height, deviceScaleFactor: 1, mobile: c.width <= 480 });
    await cdp.navigate(`${BASE}${c.route}`, { timeoutMs: 20000 });
    await sleep(900);
    const dom = await cdp.evaluate(`(() => ({
      ready: document.readyState, dir: document.documentElement.dir,
      docScrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      text: (document.body.innerText||'').length,
      balanced: document.querySelectorAll('.balanced-grid').length,
      measured: document.querySelectorAll('.balanced-grid[data-measured=true]').length,
      rows: Array.from(document.querySelectorAll('.balanced-grid[data-measured=true] .balanced-grid__row')).map(e=>e.children.length),
      statePanels: document.querySelectorAll('.state-panel').length,
      settingsGroups: document.querySelectorAll('.settings-group').length,
    }))()`);
    report.cases.push({ ...c, ...dom });
    console.log(`${c.route} @${c.width}: ready=${dom.ready} dir=${dom.dir} overflow=${dom.overflowX} measured=${dom.measured} rows=${dom.rows}`);
  }
  // چیدمان محاسبهگر
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.navigate(`${BASE}/pricing/`, { timeoutMs: 20000 });
  await sleep(1600);
  report.calculator = await cdp.evaluate(`(() => {
    const g = document.querySelector('.pc-type-grid.balanced-grid');
    if (!g) return null;
    return { measured: g.getAttribute('data-measured'), cards: g.querySelectorAll('.pc-type-card').length, rows: Array.from(g.querySelectorAll('.balanced-grid__row')).map(e=>e.children.length), rects: Array.from(g.querySelectorAll('.pc-type-card')).map(e=>Math.round(e.getBoundingClientRect().width)) };
  })()`);
  console.log('calculator:', JSON.stringify(report.calculator));
  report.result = report.cases.every((c) => !c.overflowX && c.dir === 'rtl') ? 'PASS' : 'ISSUES';
} catch (e) { report.result = 'ERROR'; report.error = String(e).slice(0, 500); }
finally {
  try { await cdp?.close(); } catch { /* ignore */ }
  try { chrome?.kill(); } catch { /* ignore */ }
  try { worker?.kill(); } catch { /* ignore */ }
  try { server.close(); } catch { /* ignore */ }
  writeFileSync(path.join(BE, 'docs/ui-ux-review/batch12/responsive-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ result: report.result, cases: report.cases.length, error: report.error }));
}
