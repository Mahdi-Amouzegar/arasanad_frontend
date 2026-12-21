/**
 * Stage 10 — Local browser UAT for the Telegram Financial Manager Mini App.
 *
 * ⚠️ Local isolated stack only: Worker on 8787 + static export on 3000 +
 *    isolated headless Chrome on 9333. Owner browsers (9222/9224) are untouched.
 * ⚠️ initData is signed with the local `.dev.vars` test bot token; no real
 *    Telegram token, no production data, no financial mutation.
 * ⚠️ This is browser simulation of the Mini App WebView contract, NOT a real
 *    Telegram WebView run (reported separately).
 */

import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';
import { signTelegramInitDataForTests } from '../../arasanad_backend/.test-build/lib/telegram-webapp.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BACKEND = path.resolve(ROOT, '..', 'arasanad_backend');
const OUT_DIR = path.join(ROOT, 'out');
const BASE = 'http://localhost:3000';
const SHOTS = path.join(ROOT, 'docs/ui-ux-review/screenshots/phase-12.66-stage10-2026-12-21');
mkdirSync(SHOTS, { recursive: true });

function readDevVars() {
  const out = {};
  const raw = readFileSync(path.join(BACKEND, '.dev.vars'), 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i < 0) continue;
    out[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}

function loadLocalIdentities() {
  const db = new DatabaseSync(path.join(BACKEND, '.wrangler', 'uat-local', 'uat.sqlite'));
  try {
    const admin = db.prepare("SELECT id FROM users WHERE username='uat_admin'").get();
    const customer = db.prepare("SELECT id FROM users WHERE username='uat_customer'").get();
    const adminIdents = db.prepare("SELECT provider_user_id FROM auth_identities WHERE user_id=? AND provider='telegram'").all(admin.id);
    const customerIdents = db.prepare("SELECT provider_user_id FROM auth_identities WHERE user_id=? AND provider='telegram'").all(customer.id);
    const pickClean = (rows) => rows.map((row) => row.provider_user_id).find((value) => /^\d+$/.test(String(value))) ?? null;
    const adminIdent = { provider_user_id: pickClean(adminIdents) };
    const customerIdent = { provider_user_id: pickClean(customerIdents) };
    return {
      adminTelegramId: adminIdent?.provider_user_id ?? null,
      customerTelegramId: customerIdent?.provider_user_id ?? null,
    };
  } finally {
    db.close();
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.ico': 'image/x-icon',
  '.txt': 'text/plain', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json',
};

const server = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  let f = path.join(OUT_DIR, p);
  if (p.endsWith('/')) f = path.join(f, 'index.html');
  if (!existsSync(f) && existsSync(`${f}.html`)) f = `${f}.html`;
  if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!existsSync(f)) { res.statusCode = 404; res.end('nf'); return; }
  res.setHeader('content-type', MIME[path.extname(f)] ?? 'application/octet-stream');
  res.setHeader('cache-control', 'no-store');
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(3000, '127.0.0.1', r));

const env = readDevVars();
const botToken = env.TELEGRAM_BOT_TOKEN;
if (!botToken) throw new Error('TELEGRAM_BOT_TOKEN missing in .dev.vars');
const ids = loadLocalIdentities();
if (!ids.adminTelegramId) throw new Error('uat_admin has no telegram identity in local DB');

const now = Math.floor(Date.now() / 1000);
const adminInit = await signTelegramInitDataForTests({
  botToken,
  user: { id: Number(ids.adminTelegramId), first_name: 'مدیر', username: 'uat_admin' },
  authDate: now,
});
const customerInit = ids.customerTelegramId
  ? await signTelegramInitDataForTests({
      botToken,
      user: { id: Number(ids.customerTelegramId), first_name: 'مشتری', username: 'uat_customer' },
      authDate: now,
    })
  : null;
const tamperedInit = adminInit.replace(/(user=)([^&]+)/, (m, p) => `${p}${encodeURIComponent('{"id":999999,"first_name":"x"}')}`);

const evidence = {
  measuredAt: new Date().toISOString(),
  mode: 'browser simulation (headless Chrome 9333, local Worker 8787 + static export 3000)',
  notRealTelegramWebView: true,
  scenarios: [],
  viewportChecks: [],
  errors: [],
  limitations: [
    'Real Telegram WebView (iOS/Android/Desktop/Web) execution was not performed; this run simulates the WebApp initData hash contract in Chrome.',
  ],
};
const errors = [];
const views = [
  { name: '1440', width: 1440, height: 900, mobile: false },
  { name: '1280', width: 1280, height: 800, mobile: false },
  { name: '1024', width: 1024, height: 768, mobile: false },
  { name: '768', width: 768, height: 1024, mobile: false },
  { name: '390', width: 390, height: 844, mobile: true },
];

async function openPage(hash) {
  const cdp = await connect(9333, { fallbackToFirst: true });
  await cdp.send('Page.enable').catch(() => {});
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }).catch(() => {});
  const url = `${BASE}/telegram/${hash ? `#${hash}` : ''}`;
  await cdp.send('Page.navigate', { url: 'about:blank' }).catch(() => {});
  await sleep(150);
  await cdp.send('Page.navigate', { url }).catch(() => {});
  await sleep(1200);
  return cdp;
}

async function waitText(cdp, needle, timeout = 12000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const text = await cdp.evaluate('document.body?.innerText || ""').catch(() => '');
    if (text.includes(needle)) return true;
    await sleep(200);
  }
  return false;
}

async function screenshot(cdp, name) {
  const file = path.join(SHOTS, `${name}.png`);
  await cdp.screenshot(file);
  return path.basename(file);
}

async function clickButton(cdp, label) {
  return cdp.evaluate(`(() => {
    const el = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim().includes(${JSON.stringify(label)}));
    if (!el) return false;
    el.click();
    return true;
  })()`).catch(() => false);
}

async function overflow(cdp) {
  return cdp.evaluate(`(() => ({
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    title: document.querySelector('.ma-header__title')?.textContent?.trim() || document.querySelector('.ma-gate__title')?.textContent?.trim() || null,
    h1: document.querySelector('h1')?.textContent?.trim() || null,
  }))()`).catch(() => null);
}

try {
  // 1. No launch hash → gate
  {
    const cdp = await openPage(null);
    const ok = await waitText(cdp, 'فقط از داخل تلگرام');
    const file = await screenshot(cdp, 'miniapp-gate-no-initdata-390');
    evidence.scenarios.push({ name: 'gate:no-initdata', status: ok ? 'PASS' : 'FAIL', file });
    if (!ok) errors.push('gate no-initdata missing');
    await cdp.close();
  }

  // 2. Tampered initData → gate
  {
    const cdp = await openPage(`tgWebAppData=${encodeURIComponent(tamperedInit)}&tgWebAppVersion=7.0&tgWebAppPlatform=web`);
    const ok = await waitText(cdp, 'نامعتبر یا منقضی');
    const file = await screenshot(cdp, 'miniapp-gate-tampered-390');
    evidence.scenarios.push({ name: 'gate:tampered', status: ok ? 'PASS' : 'FAIL', file });
    if (!ok) errors.push('gate tampered missing');
    await cdp.close();
  }

  // 3. Customer identity → denied
  if (customerInit) {
    const cdp = await openPage(`tgWebAppData=${encodeURIComponent(customerInit)}&tgWebAppVersion=7.0&tgWebAppPlatform=web`);
    const ok = await waitText(cdp, 'فقط برای مدیر');
    const file = await screenshot(cdp, 'miniapp-gate-customer-denied-390');
    evidence.scenarios.push({ name: 'gate:customer-denied', status: ok ? 'PASS' : 'FAIL', file });
    if (!ok) errors.push('customer denial gate missing');
    await cdp.close();
  }

  // 4. Admin flow
  const hash = `tgWebAppData=${encodeURIComponent(adminInit)}&tgWebAppVersion=7.0&tgWebAppPlatform=web&tgWebAppThemeParams=${encodeURIComponent(JSON.stringify({ bg_color: '#f6f8fc', text_color: '#172033' }))}`;
  const cdp = await openPage(hash);
  const ready = await waitText(cdp, 'درآمد تحقق‌یافته');
  evidence.scenarios.push({ name: 'admin:session+dashboard', status: ready ? 'PASS' : 'FAIL' });
  if (!ready) errors.push('admin dashboard did not load');

  // five viewports of dashboard
  for (const view of views) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.mobile }).catch(() => {});
    await sleep(450);
    const dom = await overflow(cdp);
    const file = await screenshot(cdp, `miniapp-dashboard-${view.name}`);
    evidence.viewportChecks.push({ name: 'dashboard', viewport: view.name, file, ...dom });
    if (dom?.overflowX) errors.push(`dashboard overflowX at ${view.name}`);
  }

  // back to mobile for interaction flow
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }).catch(() => {});
  await sleep(300);

  const navChecks = [
    { label: 'روند', expect: 'جمع دوره', shot: 'miniapp-analytics-390' },
    { label: 'مشتریان', expect: 'جمع بدهی', shot: 'miniapp-customers-390' },
    { label: 'سفارش‌ها', expect: 'تعداد نتیجه', shot: 'miniapp-orders-390' },
    { label: 'تسویه', expect: 'تسویه', shot: 'miniapp-settlements-390' },
  ];
  for (const item of navChecks) {
    const clicked = await clickButton(cdp, item.label);
    const ok = clicked && await waitText(cdp, item.expect);
    const dom = await overflow(cdp);
    const file = await screenshot(cdp, item.shot);
    evidence.scenarios.push({ name: `nav:${item.label}`, status: ok ? 'PASS' : 'FAIL', file, overflowX: dom?.overflowX ?? null });
    if (!ok) errors.push(`nav ${item.label} failed`);
    if (dom?.overflowX) errors.push(`nav ${item.label} overflowX at 390`);
  }

  // Drill-down: customers → first customer detail → settlement
  {
    await clickButton(cdp, 'مشتریان');
    await waitText(cdp, 'جمع بدهی');
    const opened = await clickButton(cdp, 'جزئیات');
    const detailOk = opened && await waitText(cdp, 'سفارش‌های مشتری');
    const file1 = await screenshot(cdp, 'miniapp-customer-detail-390');
    evidence.scenarios.push({ name: 'drilldown:customer', status: detailOk ? 'PASS' : 'FAIL', file: file1 });
    if (!detailOk) errors.push('customer drilldown failed');

    const settleBtn = await clickButton(cdp, 'گزارش از آخرین تسویه');
    const settleOk = settleBtn && await waitText(cdp, 'ماندهٔ ابتدای دوره');
    const file2 = await screenshot(cdp, 'miniapp-settlement-390');
    evidence.scenarios.push({ name: 'drilldown:settlement', status: settleOk ? 'PASS' : 'FAIL', file: file2 });
    if (!settleOk) errors.push('settlement drilldown failed');
  }

  // Refresh + logout
  {
    // The refresh control is an icon button (aria-label only, no visible text).
    const refreshed = await cdp.evaluate(`(() => {
      const btn = document.querySelector('button[aria-label="به‌روزرسانی"]');
      if (!btn) return false; btn.click(); return true;
    })()`).catch(() => false);
    await sleep(900);
    const stillOk = refreshed && await waitText(cdp, 'ماندهٔ ابتدای دوره');
    evidence.scenarios.push({ name: 'refresh', status: stillOk ? 'PASS' : 'FAIL' });
    if (!stillOk) errors.push('refresh did not keep the settlement view');
    const loggedOut = await cdp.evaluate(`(() => {
      const btn = document.querySelector('button[aria-label="خروج"]');
      if (!btn) return false; btn.click(); return true;
    })()`).catch(() => false);
    const gate = loggedOut && await waitText(cdp, 'از حساب خارج شدید');
    const file = await screenshot(cdp, 'miniapp-logout-gate-390');
    evidence.scenarios.push({ name: 'logout', status: gate ? 'PASS' : 'FAIL', file });
    if (!gate) errors.push('logout gate missing');
  }

  await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  await cdp.navigate('about:blank').catch(() => {});
  await cdp.close();

  evidence.errors = errors;
  evidence.result = errors.length === 0 ? 'PASS' : 'FAIL';
} catch (error) {
  evidence.result = 'ERROR';
  evidence.limitations.push(String(error).slice(0, 400));
}

writeFileSync(path.join(SHOTS, 'uat-local-evidence.json'), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, scenarios: evidence.scenarios.length, viewports: evidence.viewportChecks.length, errors }, null, 2));
server.close();
process.exit(evidence.result === 'PASS' ? 0 : 1);
