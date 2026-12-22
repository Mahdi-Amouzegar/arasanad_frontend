/**
 * Batch 12 / B12-15.01 + B12-16.01 — UAT پس از بازطراحی روی Build معادل Production.
 *
 * ⚠️ پشتهٔ کاملاً ایزوله: Worker 8787 + SQLite محلی + Export استاتیک 3000
 *    + Chrome Headless مستقل 9333 (یک Tab، ترتیبی، بدون Full-Page سنگین).
 *    نشستهای CDP 9222/9224 و Telegram Web لمس نمیشوند.
 * ⚠️ شواهد Before دستنخورده میمانند؛ خروجی در پوشهٔ مستقل Batch 12 ذخیره میشود.
 */

import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BE = path.resolve(ROOT, '..', 'arasanad_backend');
const OUT = path.join(ROOT, 'out');
const SHOTS = path.join(BE, 'docs/ui-ux-review/batch12/after');
const REPORTS = path.join(BE, 'docs/ui-ux-review/batch12');
mkdirSync(SHOTS, { recursive: true });

const BASE = 'http://localhost:3000';
const API = 'http://127.0.0.1:8787/api/v1';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROFILE = path.resolve(ROOT, '..', '.uat-tmp', 'b12-uat-profile');
const PORT = 9333;

const VIEWS = [
  { name: '1440', width: 1440, height: 900, mobile: false },
  { name: '1280', width: 1280, height: 800, mobile: false },
  { name: '1024', width: 1024, height: 768, mobile: false },
  { name: '768', width: 768, height: 1024, mobile: false },
  { name: '390', width: 390, height: 844, mobile: true },
];
const KEY_ROUTES = new Set([
  '/', '/pricing/', '/calculator/', '/admin/', '/admin/reports/', '/admin/settings/',
  '/admin/payments/', '/admin/ledger/', '/panel/', '/panel/pay/', '/panel/reports/',
  '/panel/projects/new/', '/dev/components/', '/telegram/',
]);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon',
  '.txt': 'text/plain', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json',
};
const server = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  let f = path.join(OUT, p);
  if (p.endsWith('/')) f = path.join(f, 'index.html');
  if (!existsSync(f) && existsSync(`${f}.html`)) f = `${f}.html`;
  if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!existsSync(f)) { res.statusCode = 404; res.end('not found'); return; }
  res.setHeader('content-type', MIME[path.extname(f)] ?? 'application/octet-stream');
  res.setHeader('cache-control', 'no-store');
  res.end(readFileSync(f));
});

function getRoutes() {
  const list = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name === 'index.html' || e.name === '404.html') {
        const rel = path.relative(OUT, full).split(path.sep).join('/');
        list.push(rel === '404.html' ? '/404.html' : `/${rel.replace(/index\.html$/, '')}`);
      }
    }
  };
  walk(OUT);
  return [...new Set(list)].sort();
}

async function login(code, label) {
  const res = await fetch(`${API}/auth/otp`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, deviceId: `b12-uat-${label}`, deviceName: `B12 UAT ${label}` }),
  });
  const j = await res.json();
  if (!j.ok) throw new Error(`login ${label}: ${j.error?.message}`);
  return { token: j.data.token, user: j.data.user };
}

async function waitCdp() {
  for (let i = 0; i < 60; i += 1) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1000) }); if (r.ok) return true; } catch { /* retry */ }
    await sleep(300);
  }
  return false;
}

const DOM_PROBE = `(() => {
  const vw = document.documentElement.clientWidth;
  return {
    ready: document.readyState, title: document.title, url: location.href,
    docScrollW: document.documentElement.scrollWidth, clientW: vw,
    overflowX: document.documentElement.scrollWidth > vw + 1,
    dir: document.documentElement.dir,
    font: getComputedStyle(document.body).fontFamily || '',
    textLength: (document.body?.innerText || '').length,
    svgs: document.querySelectorAll('svg').length,
    buttons: document.querySelectorAll('button').length,
    links: document.querySelectorAll('a[href]').length,
    tables: document.querySelectorAll('table').length,
    forms: document.querySelectorAll('form').length,
    dialogs: document.querySelectorAll('[role=dialog],dialog[open]').length,
    balanced: document.querySelectorAll('.balanced-grid').length,
    balancedMeasured: document.querySelectorAll('.balanced-grid[data-measured=true]').length,
    statePanels: document.querySelectorAll('.state-panel').length,
    settingsGroups: document.querySelectorAll('.settings-group').length,
    errors: window.__b12Errors || [],
  };
})()`;

const evidence = {
  measuredAt: new Date().toISOString(),
  environment: 'isolated local stack (Worker 8787 schema 0048, static export 3000, headless Chrome 9333)',
  build: 'next build (output: export) + postbuild verification',
  roles: {}, routes: [], screenshots: 0, issues: [], consoleErrors: [],
  hydrationErrors: [], twoRole: {}, states: {}, reducedMotion: null,
};

/** ادامه از اجرای نیمهکاره: شواهد تصویری موجود، مبنای پرش از مسیرهای انجامشده. */
const partialPath = path.join(REPORTS, 'b12-after-evidence.partial.json');
if (existsSync(partialPath)) {
  try {
    const prev = JSON.parse(readFileSync(partialPath, 'utf8'));
    evidence.routes = prev.routes ?? [];
    evidence.screenshots = prev.screenshots ?? 0;
    evidence.issues = prev.issues ?? [];
    evidence.consoleErrors = prev.consoleErrors ?? [];
    evidence.hydrationErrors = prev.hydrationErrors ?? [];
  } catch { /* شاهد ناقص بیتأثیر */ }
}
if (evidence.routes.length === 0 && existsSync(SHOTS)) {
  const byRoute = new Map();
  for (const f of readdirSync(SHOTS)) {
    const m = f.match(/^after-(admin|customer|public)-(.+)-(1440|390)\.png$/);
    if (!m) continue;
    const key = `${m[1]}|${m[2]}`;
    const entry = byRoute.get(key) ?? new Set();
    entry.add(m[3]); byRoute.set(key, entry);
  }
  const encOf = (r) => r.replace(/[^a-z0-9]/gi, '_').replace(/_+/g, '_');
  for (const [key, widths] of byRoute) {
    if (!widths.has('1440') || !widths.has('390')) continue;
    const [role, enc] = key.split('|');
    const route = getRoutes().find((r) => encOf(r) === enc);
    if (route) evidence.routes.push({ route, role, checks: [], reconstructed: true });
  }
  evidence.screenshots = readdirSync(SHOTS).filter((f) => f.endsWith('.png')).length;
}
const doneRoutes = new Set(evidence.routes.map((r) => r.route));

let chrome, cdp, worker;
const consoleLog = [];
try {
  worker = spawn(process.execPath, ['--import', './tests/support/cloudflare-loader.mjs', 'tools/uat/local-stack.mjs', 'serve', '--port=8787'], { cwd: BE, stdio: 'ignore' });
  await new Promise((r) => server.listen(3000, '127.0.0.1', r));
  for (let i = 0; i < 40; i += 1) {
    try { const r = await fetch(`${API.replace('/api/v1', '')}/health`); if (r.ok) break; } catch { /* wait */ }
    await sleep(250);
  }
  chrome = spawn(CHROME, [
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--window-size=1440,900', '--lang=fa-IR', 'about:blank',
  ], { stdio: 'ignore' });
  if (!(await waitCdp())) throw new Error('headless CDP not ready');
  cdp = await connect(PORT, { fallbackToFirst: true });
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable').catch(() => {});
  await cdp.send('Network.setBlockedURLs', { urls: ['*worldtimeapi*', '*timeapi.io*', '*fonts.googleapis*', '*fonts.gstatic*'] }).catch(() => {});
  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') consoleLog.push(p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400));
  });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => { window.__b12Errors = []; window.addEventListener('error', e => window.__b12Errors.push(String(e.message||'error'))); window.addEventListener('unhandledrejection', e => window.__b12Errors.push(String(e.reason||'rejection'))); })();`,
  });

  const codes = execFileSync(process.execPath, ['--import', './tests/support/cloudflare-loader.mjs', 'tools/uat/local-stack.mjs', 'codes'], { cwd: BE, encoding: 'utf8' });
  const admin = await login(codes.match(/مدیر:\s+(\S+)/)?.[1], 'admin');
  const customer = await login(codes.match(/مشتری:\s+(\S+)/)?.[1], 'customer');
  evidence.roles = { admin: admin.user.role, customer: customer.user.role };

  async function setRole(role) {
    await cdp.send('Page.navigate', { url: `${BASE}/login/` });
    await sleep(300);
    await cdp.evaluate(`(() => { localStorage.setItem('arasanad_token', ${JSON.stringify(role === 'admin' ? admin.token : role === 'customer' ? customer.token : '')}); localStorage.setItem('arasanad_device_id', ${JSON.stringify('b12-uat-' + role)}); return true; })()`);
  }

  let currentRole = null;
  async function check(route, role, view, capture) {
    if (role !== currentRole) { await setRole(role); currentRole = role; }
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.mobile }).catch(() => {});
    consoleLog.length = 0;
    await cdp.send('Page.navigate', { url: `${BASE}${route}` });
    await sleep(350);
    const dom = await cdp.evaluate(DOM_PROBE).catch(() => null);
    let shot = null;
    if (capture) {
      shot = `after-${role}-${route.replace(/[^a-z0-9]/gi, '_').replace(/_+/g, '_')}-${view.name}.png`;
      await cdp.screenshot(path.join(SHOTS, shot));
      evidence.screenshots += 1;
    }
    return { route, role, viewport: view.name, shot, console: consoleLog.slice(), ...dom };
  }

  const routes = getRoutes();
  const roleOf = (r) => r.startsWith('/admin') ? 'admin' : (r.startsWith('/panel') ? 'customer' : 'public');
  for (const route of routes) {
    if (doneRoutes.has(route)) continue;
    const role = roleOf(route);
    const entry = { route, role, checks: [] };
    const views = KEY_ROUTES.has(route) ? VIEWS : [VIEWS[0], VIEWS[4]];
    for (const view of views) {
      const capture = view.name === '1440' || view.name === '390';
      const res = await check(route, role, view, capture);
      entry.checks.push(res);
      if (res?.overflowX) evidence.issues.push({ route, role, viewport: view.name, type: 'overflowX', doc: res.docScrollW, client: res.clientW });
      if (res?.dir !== 'rtl') evidence.issues.push({ route, role, viewport: view.name, type: 'dir', dir: res?.dir });
      const errs = [...(res?.errors ?? []), ...(res?.console ?? [])].filter((e) => /error|خطا|418|hydrat/i.test(e));
      if (errs.length) evidence.consoleErrors.push({ route, role, viewport: view.name, errors: errs });
      const hyd = errs.filter((e) => /418|hydrat/i.test(e));
      if (hyd.length) evidence.hydrationErrors.push({ route, role, viewport: view.name, errors: hyd });
    }
    evidence.routes.push(entry);
    writeFileSync(partialPath, JSON.stringify({ routes: evidence.routes, screenshots: evidence.screenshots, issues: evidence.issues, consoleErrors: evidence.consoleErrors, hydrationErrors: evidence.hydrationErrors }, null, 2));
    console.log(`[${evidence.routes.length}/${routes.length}] ${role.padEnd(8)} ${route}`);
  }

  // UAT دو نقش: دسترسی مستقیم به مسیر غیرمجاز و پنهانبودن عملیات مدیر
  await setRole('customer'); currentRole = 'customer';
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const guards = {};
  for (const [label, route] of [['adminDashboard', '/admin/'], ['adminReports', '/admin/reports/'], ['adminSettings', '/admin/settings/']]) {
    await cdp.send('Page.navigate', { url: `${BASE}${route}` });
    await sleep(700);
    guards[label] = await cdp.evaluate(`(() => ({
      text: (document.body.innerText||'').slice(0,400),
      hasGuard: /دسترسی|مجوز|مدیر|ورود|غیرمجاز/.test(document.body.innerText||''),
      hasFinancialTable: document.querySelectorAll('.rpt-table, .prj-table, .fin-stats').length,
      hiddenAdminOps: !document.querySelector('.sidebar'),
    }))()`).catch(() => null);
  }
  evidence.twoRole = { role: 'customer', directAdminRoutes: guards, note: 'Backend مجوزها تغییر نکردهاند؛ دروازهٔ کلاینت AdminGuard بررسی شد.' };
  await cdp.screenshot(path.join(SHOTS, 'after-two-role-customer-admin-guard-1440.png'));
  evidence.screenshots += 1;

  // شواهد وضعیتها (Loading با Throttling، Empty/Error/Success در Showcase)
  await setRole('admin'); currentRole = 'admin';
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 1800, downloadThroughput: 12000, uploadThroughput: 12000 }).catch(() => {});
  await cdp.send('Page.navigate', { url: `${BASE}/admin/reports/` });
  await sleep(600);
  await cdp.screenshot(path.join(SHOTS, 'after-state-loading-admin-reports-1440.png'));
  evidence.screenshots += 1;
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => {});
  await cdp.send('Page.navigate', { url: `${BASE}/dev/components/` });
  await sleep(900);
  await cdp.screenshot(path.join(SHOTS, 'after-state-showcase-1440.png'));
  evidence.screenshots += 1;
  const stateInfo = await cdp.evaluate(`(() => ({
    panels: Array.from(document.querySelectorAll('.state-panel')).map(e => e.className),
    balanced: document.querySelectorAll('.balanced-grid').length,
    measured: document.querySelectorAll('.balanced-grid[data-measured=true]').length,
    rows: Array.from(document.querySelectorAll('.balanced-grid[data-measured=true] .balanced-grid__row')).map(e => e.children.length),
  }))()`).catch(() => null);
  evidence.states = { method: 'Network.emulateNetworkConditions + Showcase رسمی DS', ...stateInfo };

  // پنجرهها / Dialogها: بازکردن یک پنجرهٔ واقعی در صورت وجود دکمهٔ مجاز
  await cdp.send('Page.navigate', { url: `${BASE}/admin/users/` });
  await sleep(700);
  const dialogProbe = await cdp.evaluate(`(() => {
    const triggers = Array.from(document.querySelectorAll('button,[role=button]')).filter(b => /جزئیات|ویرایش|ایجاد|افزودن/.test(b.textContent||''));
    return { triggers: triggers.length, labels: triggers.slice(0,8).map(b => (b.textContent||'').trim().slice(0,40)) };
  })()`).catch(() => null);
  evidence.dialogs = dialogProbe;
  if (dialogProbe?.triggers) {
    await cdp.evaluate(`(() => { const b = Array.from(document.querySelectorAll('button')).find(x => /جزئیات/.test(x.textContent||'')); if (b) b.click(); return true; })()`).catch(() => {});
    await sleep(500);
    await cdp.screenshot(path.join(SHOTS, 'after-dialog-admin-users-1440.png'));
    evidence.screenshots += 1;
  }

  // prefers-reduced-motion
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }).catch(() => {});
  await cdp.send('Page.navigate', { url: `${BASE}/` });
  await sleep(500);
  evidence.reducedMotion = await cdp.evaluate(`(() => ({
    media: matchMedia('(prefers-reduced-motion: reduce)').matches,
    reveals: document.querySelectorAll('[data-reveal]').length,
    hidden: Array.from(document.querySelectorAll('[data-reveal]')).filter(e => getComputedStyle(e).opacity === '0').length,
  }))()`).catch(() => null);
  await cdp.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
  await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});

  evidence.result = evidence.issues.length === 0 && evidence.consoleErrors.length === 0 ? 'PASS' : 'ISSUES';
} catch (e) {
  evidence.result = 'ERROR';
  evidence.error = String(e).slice(0, 600);
  console.error('UAT error:', e);
} finally {
  try { await cdp?.close(); } catch { /* ignore */ }
  try { chrome?.kill(); } catch { /* ignore */ }
  try { worker?.kill(); } catch { /* ignore */ }
  try { server.close(); } catch { /* ignore */ }
  writeFileSync(path.join(REPORTS, 'b12-after-evidence.json'), JSON.stringify(evidence, null, 2));
  writeFileSync(path.join(REPORTS, 'overflow-report.json'), JSON.stringify({ measuredAt: evidence.measuredAt, issues: evidence.issues, total: evidence.issues.length, result: evidence.issues.length ? 'ISSUES' : 'PASS' }, null, 2));
  writeFileSync(path.join(REPORTS, 'console-report.json'), JSON.stringify({ measuredAt: evidence.measuredAt, consoleErrors: evidence.consoleErrors, total: evidence.consoleErrors.length }, null, 2));
  writeFileSync(path.join(REPORTS, 'hydration-report.json'), JSON.stringify({ measuredAt: evidence.measuredAt, hydrationErrors: evidence.hydrationErrors, total: evidence.hydrationErrors.length, rootCause: 'getServerSnapshot زنده → عکس SSR منجمد (B12-02.03)' }, null, 2));
  console.log(JSON.stringify({ result: evidence.result, routes: evidence.routes.length, screenshots: evidence.screenshots, issues: evidence.issues.length, consoleErrors: evidence.consoleErrors.length, hydration: evidence.hydrationErrors.length, error: evidence.error }, null, 2));
}
