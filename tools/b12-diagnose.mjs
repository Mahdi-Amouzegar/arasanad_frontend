/**
 * Batch 12 / B12-01.02 — تشخیص ریشه‌ای سرریز افقی و خطاهای Hydration.
 *
 * ⚠️ پشتهٔ کاملاً ایزوله: Worker محلی 8787 + SQLite محلی + Export استاتیک 3000
 *    + Chrome Headless مستقل 9333. نشستهای CDP 9222/9224 لمس نمیشوند.
 * ⚠️ فقط خواندن DOM/Console؛ هیچ تغییری در کد یا Production ایجاد نمیکند.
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
const EVID = path.resolve(ROOT, '..', 'arasanad_backend', 'docs', 'ui-ux-review', 'batch12');
mkdirSync(EVID, { recursive: true });

const BASE = 'http://localhost:3000';
const API = 'http://127.0.0.1:8787/api/v1';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROFILE = path.resolve(ROOT, '..', '.uat-tmp', 'b12-diagnose-profile');
const PORT = 9333;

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

const CASES = [
  { route: '/admin/reports/', width: 390, height: 844, role: 'admin' },
  { route: '/admin/settings/', width: 390, height: 844, role: 'admin' },
  { route: '/dev/components/', width: 1024, height: 768, role: 'public' },
  { route: '/dev/components/', width: 390, height: 844, role: 'public' },
];

const HYDRATION_ROUTES = [
  '/404/', '/admin/reports/', '/admin/settings/', '/dev/components/',
  '/services/', '/panel/wallet/', '/admin/audit/', '/', '/calculator/',
];

const report = { measuredAt: new Date().toISOString(), stack: 'isolated local (8787 / 3000 / 9333)', overflow: [], hydration: [], notes: [] };

async function login(code, label) {
  const res = await fetch(`${API}/auth/otp`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, deviceId: `b12-diagnose-${label}`, deviceName: `B12 ${label}` }),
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

const OVERFLOW_PROBE = `(() => {
  const vw = document.documentElement.clientWidth;
  const base = document.documentElement.getBoundingClientRect().left;
  const bad = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed') continue;
    /* نرمالسازی نسبت به ریشه تا جبران اسکرول RTL پنهان نشود */
    const right = Math.round(r.right - base), left = Math.round(r.left - base);
    if (right > vw + 1 || left < -1 || (el.scrollWidth > el.clientWidth + 1 && cs.overflowX === 'visible')) {
      bad.push({
        tag: el.tagName.toLowerCase(),
        id: el.id || '',
        cls: (el.className && typeof el.className === 'string' ? el.className : '').slice(0, 160),
        right, left, w: Math.round(r.width), scrollW: el.scrollWidth, clientW: el.clientWidth,
        minWidth: cs.minWidth, whiteSpace: cs.whiteSpace, overflowX: cs.overflowX,
        display: cs.display, gridCols: cs.gridTemplateColumns,
        text: (el.textContent || '').trim().slice(0, 70),
      });
    }
  }
  return {
    vw, docScrollW: document.documentElement.scrollWidth, bodyScrollW: document.body.scrollWidth,
    dir: document.documentElement.dir, scrollX: window.scrollX,
    offenders: bad.slice(0, 120),
    totalOffenders: bad.length,
  };
})()`;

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
  await cdp.send('Log.enable').catch(() => {});
  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error' || p.type === 'warning') {
      consoleLog.push({ type: p.type, text: p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 800), frame: p.stackTrace?.callFrames?.[0]?.url ?? '' });
    }
  });
  cdp.on('Log.entryAdded', (p) => {
    if (p.entry.level === 'error' || p.entry.level === 'warning') {
      consoleLog.push({ type: p.entry.level, text: (p.entry.text ?? '').slice(0, 800), frame: p.entry.url ?? '' });
    }
  });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => { window.__b12Errors = []; window.addEventListener('error', e => window.__b12Errors.push({message:String(e.message||'error'), filename:e.filename||'', lineno:e.lineno||0, stack:String(e.error&&e.error.stack||'').slice(0,900)})); })();`,
  });

  const codes = execFileSync(process.execPath, ['--import', './tests/support/cloudflare-loader.mjs', 'tools/uat/local-stack.mjs', 'codes'], { cwd: BE, encoding: 'utf8' });
  const adminCode = codes.match(/مدیر:\s+(\S+)/)?.[1];
  const customerCode = codes.match(/مشتری:\s+(\S+)/)?.[1];
  const admin = await login(adminCode, 'admin');
  const customer = await login(customerCode, 'customer');
  report.roles = { admin: admin.user.role, customer: customer.user.role };

  async function setRole(role) {
    await cdp.navigate(`${BASE}/login/`);
    await sleep(300);
    await cdp.evaluate(`(() => { localStorage.setItem('arasanad_token', ${JSON.stringify(role === 'admin' ? admin.token : role === 'customer' ? customer.token : '')}); localStorage.setItem('arasanad_device_id', ${JSON.stringify('b12-' + role)}); return true; })()`);
  }

  let role = null;
  async function view(route, width, height, wantedRole, settle = 900) {
    if (wantedRole !== role) { await setRole(wantedRole); role = wantedRole; }
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width <= 480 });
    consoleLog.length = 0;
    await cdp.navigate(`${BASE}${route}`);
    await sleep(settle);
    const dom = await cdp.evaluate(OVERFLOW_PROBE);
    const errors = await cdp.evaluate('window.__b12Errors || []');
    const msgs = consoleLog.slice();
    return { dom, errors, msgs };
  }

  for (const c of CASES) {
    const r = await view(c.route, c.width, c.height, c.role);
    report.overflow.push({ ...c, ...r.dom, errors: r.errors, msgs: r.msgs });
    console.log(`[overflow] ${c.route} @${c.width}: doc=${r.dom.docScrollW} vw=${r.dom.vw} offenders=${r.dom.totalOffenders}`);
  }

  // تشخیص Hydration: هر مسیر چند بار با عرض متفاوت، همراه جزئیات Console
  for (const route of HYDRATION_ROUTES) {
    const wantedRole = route.startsWith('/admin/') ? 'admin' : route.startsWith('/panel/') ? 'customer' : 'public';
    for (const width of [1440, 390]) {
      const r = await view(route, width, width === 390 ? 844 : 900, wantedRole, 800);
      const relevant = r.errors.filter((e) => /418|hydrat/i.test(e.message));
      const consoleRelevant = r.msgs.filter((m) => /418|hydrat|did not match|tree hydrated/i.test(m.text));
      if (relevant.length || consoleRelevant.length) {
        report.hydration.push({ route, width, errors: relevant, console: consoleRelevant });
        console.log(`[hydration] ${route} @${width}: ${relevant.length} error(s), ${consoleRelevant.length} console msg(s)`);
      }
    }
  }
} catch (e) {
  report.error = String(e).slice(0, 600);
  console.error('diagnose error:', e);
} finally {
  try { await cdp?.close(); } catch { /* ignore */ }
  try { chrome?.kill(); } catch { /* ignore */ }
  try { worker?.kill(); } catch { /* ignore */ }
  try { server.close(); } catch { /* ignore */ }
  writeFileSync(path.join(EVID, 'b12-baseline-diagnosis.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ overflow: report.overflow.length, hydration: report.hydration.length, error: report.error }, null, 2));
}
