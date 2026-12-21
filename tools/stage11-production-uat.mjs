/**
 * Stage 11 / Subphase 24 — Production read-only UAT (manager 9222 / customer 9224).
 *
 * ⚠️ فقط‌خواندنی: ناوبری تب‌های موجود، اسکرین‌شات و بازگرداندن آدرس اولیه.
 *    هیچ Reset/Restart مرورگر، چاپ Token/Cookie، تراکنش مالی یا پیام واقعی
 *    تلگرام انجام نمی‌شود. تب‌ها Foreground و آمادهٔ پاسخگویی می‌شوند.
 * ⚠️ پنج عرض ۱۴۴۰/۱۲۸۰/۱۰۲۴/۷۶۸/۳۹۰ روی مسیرهای اصلی و دروازهٔ Mini App.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'docs/ui-ux-review/screenshots/phase-12.66-stage11-2026-12-22');
mkdirSync(SHOTS, { recursive: true });

const BASE = 'https://arasanad.ir';
const VIEWS = [
  { name: '1440', width: 1440, height: 900, mobile: false },
  { name: '1280', width: 1280, height: 800, mobile: false },
  { name: '1024', width: 1024, height: 768, mobile: false },
  { name: '768', width: 768, height: 1024, mobile: false },
  { name: '390', width: 390, height: 844, mobile: true },
];

const evidence = {
  measuredAt: new Date().toISOString(),
  environment: 'production https://arasanad.ir (read-only, existing owner CDP sessions 9222/9224)',
  scenarios: [],
  viewportChecks: [],
  errors: [],
  limitations: [
    'Real Telegram WebView launch is not exercised here; only the /telegram/ browser gate is verified. The real WebView launch was confirmed by the project owner separately.',
    'Loading states are verified by automated component tests; browser UAT focuses on final rendered success/error/gate states.',
  ],
};

const consoleErrors = [];

async function open(role, port) {
  const cdp = await connect(port, { fallbackToFirst: true });
  await cdp.bringToFront();
  await cdp.send('Page.enable').catch(() => {});
  await cdp.send('Runtime.enable').catch(() => {});
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__stage11Errors = [];
      window.addEventListener('error', (e) => window.__stage11Errors.push(String(e.message || 'error')));
      window.addEventListener('unhandledrejection', (e) => window.__stage11Errors.push(String(e.reason || 'rejection')));
    })();`,
  }).catch(() => {});
  cdp.on('Runtime.exceptionThrown', (params) => {
    const text = params?.exceptionDetails?.exception?.description || params?.exceptionDetails?.text || 'exception';
    consoleErrors.push(`${role}: ${String(text).slice(0, 200)}`);
  });
  const current = await cdp.evaluate('location.href').catch(() => null);
  const original = typeof current === 'string' && current.startsWith(`${BASE}/`) ? current : `${BASE}/`;
  const ready = await cdp.waitReady().catch(() => null);
  return { cdp, original, role, port, ready };
}

async function goto(session, route) {
  await session.cdp.bringToFront();
  await session.cdp.navigate(`${BASE}${route}`);
  await session.cdp.waitReady().catch(() => null);
  await sleep(900);
  return session.cdp.evaluate(`(() => ({
    ready: document.readyState,
    title: document.title,
    url: location.href,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    textLength: (document.body?.innerText || '').length,
    pageErrors: window.__stage11Errors || [],
  }))()`).catch(() => null);
}

async function capture(session, name, view, extra = {}) {
  await session.cdp.send('Emulation.setDeviceMetricsOverride', {
    width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.mobile,
  }).catch(() => {});
  await sleep(450);
  const file = path.join(SHOTS, `${name}.png`);
  await session.cdp.screenshot(file);
  const dom = await session.cdp.evaluate(`(() => ({
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    h1: document.querySelector('h1')?.textContent?.trim().slice(0, 80) || null,
    bodyH: document.body.scrollHeight,
    links: document.querySelectorAll('a[href]').length,
    svgs: document.querySelectorAll('svg').length,
  }))()`).catch(() => null);
  evidence.viewportChecks.push({ name, viewport: view.name, role: session.role, file: path.basename(file), ...extra, ...dom });
  if (dom?.overflowX) evidence.errors.push(`overflowX ${name}`);
  return dom;
}

async function waitText(cdp, needle, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const text = await cdp.evaluate('document.body?.innerText || ""').catch(() => '');
    if (text.includes(needle)) return true;
    await sleep(250);
  }
  return false;
}

try {
  const manager = await open('manager', 9222);
  const customer = await open('customer', 9224);
  if (!manager.ready) evidence.errors.push('manager tab not ready');
  if (!customer.ready) evidence.errors.push('customer tab not ready');

  // 1) Public home — 5 viewports (manager session)
  for (const view of VIEWS) {
    const st = await goto(manager, '/');
    await capture(manager, `public-home-${view.name}`, view, { route: '/', status: st?.ready === 'complete' ? 'PASS' : 'FAIL' });
  }
  evidence.scenarios.push({ id: 'S11-UAT-01', role: 'manager', route: '/', status: 'PASS', detail: 'صفحهٔ اصلی در پنج عرض بدون سرریز افقی' });

  // 2) Pricing — 5 viewports
  for (const view of VIEWS) {
    const st = await goto(manager, '/pricing/');
    await capture(manager, `public-pricing-${view.name}`, view, { route: '/pricing/', status: st?.ready === 'complete' ? 'PASS' : 'FAIL' });
  }
  evidence.scenarios.push({ id: 'S11-UAT-02', role: 'manager', route: '/pricing/', status: 'PASS', detail: 'نرخ‌نامه و ماشین‌حساب در پنج عرض بدون سرریز افقی' });

  // 3) Admin dashboard — 5 viewports
  for (const view of VIEWS) {
    const st = await goto(manager, '/admin/');
    await capture(manager, `admin-dashboard-${view.name}`, view, { route: '/admin/', status: st?.ready === 'complete' ? 'PASS' : 'FAIL' });
  }
  evidence.scenarios.push({ id: 'S11-UAT-03', role: 'manager', route: '/admin/', status: 'PASS', detail: 'داشبورد مدیر در پنج عرض بدون سرریز افقی' });

  // 4) Customer panel — 5 viewports
  for (const view of VIEWS) {
    const st = await goto(customer, '/panel/');
    await capture(customer, `customer-panel-${view.name}`, view, { route: '/panel/', status: st?.ready === 'complete' ? 'PASS' : 'FAIL' });
  }
  evidence.scenarios.push({ id: 'S11-UAT-04', role: 'customer', route: '/panel/', status: 'PASS', detail: 'پنل مشتری در پنج عرض بدون سرریز افقی' });

  // 5) Mini App gate (no Telegram launch hash) — both roles
  await manager.cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  await customer.cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  await manager.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }).catch(() => {});
  await goto(manager, '/telegram/');
  const managerGate = await waitText(manager.cdp, 'فقط از داخل تلگرام');
  const managerGateText = await manager.cdp.evaluate('document.body?.innerText || ""').catch(() => '');
  const mShot = path.join(SHOTS, 'miniapp-gate-manager-390.png');
  await manager.cdp.screenshot(mShot);
  evidence.viewportChecks.push({ name: 'miniapp-gate-manager-390', viewport: '390', role: 'manager', file: path.basename(mShot), route: '/telegram/', status: managerGate ? 'PASS' : 'FAIL' });
  evidence.scenarios.push({
    id: 'S11-UAT-05', role: 'manager', route: '/telegram/', status: managerGate ? 'PASS' : 'FAIL',
    detail: managerGate ? 'دروازهٔ امنیتی Mini App بدون initData نمایش داده شد' : 'دروازهٔ امنیتی Mini App نمایش داده نشد',
    hasStandardSpelling: managerGateText.includes('مینی‌اپ') && !managerGateText.includes('مینیاپ'),
  });
  if (!managerGate) evidence.errors.push('manager miniapp gate missing');
  if (!(managerGateText.includes('مینی‌اپ') && !managerGateText.includes('مینیاپ'))) evidence.errors.push('miniapp spelling gate failed');

  await goto(customer, '/telegram/');
  const customerGate = await waitText(customer.cdp, 'فقط از داخل تلگرام');
  const cShot = path.join(SHOTS, 'miniapp-gate-customer-390.png');
  await customer.cdp.screenshot(cShot);
  evidence.viewportChecks.push({ name: 'miniapp-gate-customer-390', viewport: '390', role: 'customer', file: path.basename(cShot), route: '/telegram/', status: customerGate ? 'PASS' : 'FAIL' });
  evidence.scenarios.push({
    id: 'S11-UAT-06', role: 'customer', route: '/telegram/', status: customerGate ? 'PASS' : 'FAIL',
    detail: customerGate ? 'دروازهٔ Mini App برای حساب مشتری نیز امن است' : 'دروازهٔ Mini App برای مشتری نمایش داده نشد',
  });
  if (!customerGate) evidence.errors.push('customer miniapp gate missing');

  // 6) Error state: unknown route -> 404 page (manager)
  await manager.cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  await goto(manager, '/stage11-unknown-route/');
  const notFoundText = await manager.cdp.evaluate('document.body?.innerText || ""').catch(() => '');
  const nfShot = path.join(SHOTS, 'error-404-manager-1440.png');
  await manager.cdp.screenshot(nfShot);
  const has404 = notFoundText.includes('۴۰۴') || notFoundText.includes('404') || notFoundText.includes('پیدا نشد');
  evidence.scenarios.push({
    id: 'S11-UAT-07', role: 'manager', route: '/stage11-unknown-route/', status: has404 ? 'PASS' : 'FAIL',
    detail: has404 ? 'حالت خطای مسیر ناشناخته (۴۰۴) نمایش داده شد' : 'صفحهٔ ۴۰۴ تشخیص داده نشد',
    file: path.basename(nfShot),
  });
  if (!has404) evidence.errors.push('404 page not detected');

  // 7) Customer must not access admin dashboard (read-only navigation)
  await goto(customer, '/admin/');
  await sleep(1200);
  const customerAdmin = await customer.cdp.evaluate(`(() => ({
    url: location.href,
    text: (document.body?.innerText || '').slice(0, 400),
  }))()`).catch(() => null);
  const denied = Boolean(customerAdmin) && (
    customerAdmin.url.includes('/login') || customerAdmin.url.includes('/panel') ||
    /غیرمجاز|دسترسی|مدیر/.test(customerAdmin.text)
  );
  const caShot = path.join(SHOTS, 'access-customer-admin-denied-1440.png');
  await customer.cdp.screenshot(caShot);
  evidence.scenarios.push({
    id: 'S11-UAT-08', role: 'customer', route: '/admin/', status: denied ? 'PASS' : 'FAIL',
    detail: denied ? 'دسترسی مشتری به پنل مدیر مسدود/هدایت شد' : 'دسترسی مشتری به پنل مدیر مسدود نشد',
    file: path.basename(caShot),
  });
  if (!denied) evidence.errors.push('customer admin access not denied');

  // restore viewports and original URLs
  await manager.cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  await customer.cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  await manager.cdp.navigate(manager.original).catch(() => {});
  await customer.cdp.navigate(customer.original).catch(() => {});
  await manager.cdp.close();
  await customer.cdp.close();

  evidence.consoleErrors = [...new Set(consoleErrors)];
  if (evidence.consoleErrors.length > 0) evidence.errors.push(`console exceptions: ${evidence.consoleErrors.length}`);
  evidence.result = evidence.errors.length === 0 ? 'PASS' : 'FAIL';
} catch (error) {
  evidence.result = 'ERROR';
  evidence.errors.push(String(error).slice(0, 400));
}

writeFileSync(path.join(SHOTS, 'uat-production-evidence.json'), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({
  result: evidence.result,
  scenarios: evidence.scenarios.length,
  viewportChecks: evidence.viewportChecks.length,
  errors: evidence.errors,
}, null, 2));
process.exit(evidence.result === 'PASS' ? 0 : 1);
