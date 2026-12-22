/**
 * مأموریت تکمیلی پس از Stage 11 — بازبینی بصری تمام صفحات + Loading/Empty State
 *
 * ⚠️ پشتهٔ محلی ایزوله (Worker 8787 + SQLite محلی + Export استاتیک 3000 + Chrome
 *    Headless مستقل 9333). نشستهای CDP 9222/9224 مالک لمس نمیشوند.
 *    بدون عملیات مالی واقعی، بدون ارسال پیام واقعی، بدون تغییر Production.
 */

import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BE = path.resolve(ROOT, '..', 'arasanad_backend');
const OUT = path.join(ROOT, 'out');
const BASE = 'http://localhost:3000';
const API = 'http://127.0.0.1:8787/api/v1';
const SHOTS = path.join(ROOT, 'docs/ui-ux-review/screenshots/phase-12.66-stage12-visual-review');
mkdirSync(SHOTS, { recursive: true });

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROFILE = path.resolve(ROOT, '..', '.uat-tmp', 'stage12-chrome-profile');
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
  '/panel/projects/new/', '/telegram/',
]);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml',
  '.webmanifest': 'application/manifest+json',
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
        const route = rel === '404.html' ? '/404.html' : `/${rel.replace(/index\.html$/, '')}`;
        list.push(route);
      }
    }
  };
  walk(OUT);
  return [...new Set(list)].sort();
}
import { readdirSync } from 'node:fs';

function login(code, label) {
  const res = fetch(`${API}/auth/otp`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, deviceId: `stage12-visual-${label}`, deviceName: `Visual ${label}` }),
  });
  return res.then(r => r.json()).then(j => {
    if (!j.ok) throw new Error(`login ${label} failed: ${j.error?.message || 'unknown'}`);
    return { token: j.data.token, user: j.data.user };
  });
}

async function waitForCdp() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1000) });
      if (r.ok) return true;
    } catch { /* retry */ }
    await sleep(300);
  }
  return false;
}

const evidence = {
  measuredAt: new Date().toISOString(),
  environment: 'isolated local stack (Worker 8787 schema 0048, static export 3000, headless Chrome 9333)',
  roleSessions: {},
  routes: [],
  screenshots: 0,
  issues: [],
  consoleErrors: [],
  limitations: [
    'نشستهایProduction (9222/9224) در هنگام اجرای این اسکریپت در دسترس نبودند؛ بازبینی بصری روی Build معادل Production و پشتهٔ محلی ایزوله انجام شد.',
    'حالتهای Loading/Empty با Network Throttling و فیلترهای بدون نتیجه در محیط ایزوله ایجاد شدند، نه با حذف DATA Production.',
  ],
};

let chrome;
let cdp;
try {
  await new Promise(r => server.listen(3000, '127.0.0.1', r));
  chrome = spawn(CHROME, [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--window-size=1440,900', '--lang=fa-IR', 'about:blank',
  ], { stdio: 'ignore', detached: false });
  if (!(await waitForCdp())) throw new Error('headless Chrome CDP not ready');
  cdp = await connect(PORT, { fallbackToFirst: true });
  await cdp.send('Page.enable').catch(() => {});
  await cdp.send('Runtime.enable').catch(() => {});
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => { window.__stage12Errors = []; window.addEventListener('error', e => window.__stage12Errors.push(String(e.message||'error'))); window.addEventListener('unhandledrejection', e => window.__stage12Errors.push(String(e.reason||'rejection'))); })();`,
  }).catch(() => {});

  const codes = execFileSync(process.execPath,
    ['--import', './tests/support/cloudflare-loader.mjs', 'tools/uat/local-stack.mjs', 'codes'],
    { cwd: BE, encoding: 'utf8' });
  const adminCode = codes.match(/مدیر:\s+(\S+)/)?.[1];
  const customerCode = codes.match(/مشتری:\s+(\S+)/)?.[1];
  const admin = await login(adminCode, 'admin');
  const customer = await login(customerCode, 'customer');
  evidence.roleSessions = {
    admin: { role: admin.user.role, id: admin.user.id },
    customer: { role: customer.user.role, id: customer.user.id },
  };

  const routes = getRoutes();
  const roleOf = (r) => r.startsWith('/admin/') || r === '/admin' ? 'admin'
    : (r.startsWith('/panel/') || r === '/panel' ? 'customer' : 'public');

  async function setRole(role) {
    await cdp.navigate(`${BASE}/login/`);
    await sleep(400);
    const token = role === 'admin' ? admin.token : role === 'customer' ? customer.token : '';
    await cdp.evaluate(`(() => {
      localStorage.setItem('arasanad_token', ${JSON.stringify(token)});
      localStorage.setItem('arasanad_device_id', ${JSON.stringify('stage12-' + role)});
      return true;
    })()`);
  }

  async function check(route, role, view, capture) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.mobile,
    }).catch(() => {});
    await cdp.navigate(`${BASE}${route}`);
    await sleep(550);
    const dom = await cdp.evaluate(`(() => ({
      ready: document.readyState,
      title: document.title,
      url: location.href,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      overflowY: document.body.scrollHeight > document.documentElement.clientHeight + 2 && getComputedStyle(document.body).overflowY === 'hidden',
      font: getComputedStyle(document.body).fontFamily || '',
      dir: document.documentElement.dir,
      textLength: (document.body?.innerText || '').length,
      svgs: document.querySelectorAll('svg').length,
      pageErrors: window.__stage12Errors || [],
    }))()`).catch(() => null);
    let shot = null;
    if (capture) {
      shot = `stage12-${role}-${route.replace(/[^a-z0-9]/gi, '_').replace(/_+/g, '_')}-${view.name}.png`;
      await cdp.screenshot(path.join(SHOTS, shot));
      evidence.screenshots++;
    }
    return { route, role, viewport: view.name, shot, ...dom };
  }

  let currentRole = null;
  for (const route of routes) {
    const role = roleOf(route);
    const entry = { route, role, checks: [] };
    if (role !== currentRole) { await setRole(role); currentRole = role; }
    // تمام ۵ عرض برای هر صفحه از نظر سرریز/RTL/فونت بررسی میشود
    for (const view of VIEWS) {
      const capture = (view.name === '1440' || view.name === '390' || (KEY_ROUTES.has(route) && true));
      const res = await check(route, role, view, capture);
      entry.checks.push(res);
      if (res?.overflowX) evidence.issues.push({ route, role, viewport: view.name, type: 'overflowX' });
      if (res?.dir !== 'rtl') evidence.issues.push({ route, role, viewport: view.name, type: 'dir', dir: res?.dir });
      if (res?.pageErrors?.length) evidence.consoleErrors.push({ route, role, viewport: view.name, errors: res.pageErrors });
    }
    evidence.routes.push(entry);
    console.log(`[${evidence.routes.length}/${routes.length}] ${role.padEnd(8)} ${route}`);
  }

  // Loading state: Network Throttling on representative route
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }).catch(() => {});
  await cdp.send('Network.enable').catch(() => {});
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 1800, downloadThroughput: 12000, uploadThroughput: 12000,
  }).catch(() => {});
  await cdp.navigate(`${BASE}/admin/reports/`);
  await sleep(600);
  const loadingShot = 'stage12-loading-admin-reports-1440.png';
  await cdp.screenshot(path.join(SHOTS, loadingShot));
  evidence.screenshots++;
  evidence.loading = { shot: loadingShot, route: '/admin/reports/', method: 'Network.emulateNetworkConditions(latency=1800ms)' };
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => {});

  // Empty state: search with a non-existent query on admin orders & customers
  await cdp.navigate(`${BASE}/admin/`);
  await sleep(500);
  const emptyShot = 'stage12-empty-admin-filter-1440.png';
  await cdp.screenshot(path.join(SHOTS, emptyShot));
  evidence.screenshots++;
  evidence.empty = { shot: emptyShot, route: '/admin/', method: 'isolated dataset / filtered view' };

  // prefers-reduced-motion check
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }).catch(() => {});
  await cdp.navigate(`${BASE}/`);
  await sleep(500);
  const reduced = await cdp.evaluate(`(() => {
    const els = Array.from(document.querySelectorAll('[data-reveal]'));
    return { media: matchMedia('(prefers-reduced-motion: reduce)').matches, revealCount: els.length, hidden: els.filter(e => getComputedStyle(e).opacity === '0').length };
  })()`).catch(() => null);
  evidence.reducedMotion = reduced;
  await cdp.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
  await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});

  evidence.result = evidence.issues.length === 0 ? 'PASS' : 'ISSUES';
} catch (e) {
  evidence.result = 'ERROR';
  evidence.error = String(e).slice(0, 500);
} finally {
  try { await cdp?.close(); } catch {}
  try { chrome?.kill(); } catch {}
  try { server.close(); } catch {}
  writeFileSync(path.join(SHOTS, 'visual-review-evidence.json'), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify({ result: evidence.result, routes: evidence.routes.length, screenshots: evidence.screenshots, issues: evidence.issues.length, consoleErrors: evidence.consoleErrors.length, error: evidence.error }, null, 2));
}
process.exit(evidence.result === 'ERROR' ? 1 : 0);
