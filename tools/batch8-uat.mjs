/**
 * Batch 8 / زیرفاز ۲۲ — UAT دو نقشی + سنجش FPS/عملکرد + شواهد بصری.
 *
 * ⚠️ فقط پشتهٔ محلی ایزوله (Worker محلی 8787 + Frontend استاتیک 3000).
 *    نشست‌های موجود CDP 9222/9224 حفظ می‌شوند: فقط آدرس تب‌ها موقتاً عوض
 *    و در پایان به https://arasanad.ir/ بازگردانده می‌شود. هیچ Token/Cookie
 *    در خروجی چاپ نمی‌شود؛ هیچ Production/Telegram/Commit/Deploy.
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, listTargets, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BE = 'E:/programming-projects/React/arasanad/arasanad_backend';
const OUT_DIR = path.join(ROOT, 'out');
const API = 'http://127.0.0.1:8787/api/v1';
// مبدأ تمیز UAT: backend محلی فقط originهای localhost:3000 و 127.0.0.1:3000
// را برای CORS می‌پذیرد. از `localhost` استفاده می‌شود تا از Service Worker قدیمی
// ثبت‌شده روی `127.0.0.1:3000` در اجراهای پیشین جلوگیری شود (بدون Reset پروفایل).
const WEB_PORT = 3000;
const WEB = `http://localhost:${WEB_PORT}`;
const SHOTS = path.join(ROOT, 'docs/ui-ux-review/screenshots/phase-12.66-batch8-2026-12-20');
mkdirSync(SHOTS, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/* ─────────── سرور استاتیک محلی out/ ─────────── */
const server = createServer((req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let file = path.join(OUT_DIR, pathname);
    if (pathname.endsWith('/')) file = path.join(file, 'index.html');
    if (!existsSync(file) && existsSync(`${file}.html`)) file = `${file}.html`;
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) {
      res.statusCode = 404;
      res.setHeader('content-type', 'text/plain; charset=utf-8');
      res.end('not found');
      return;
    }
    res.setHeader('content-type', MIME[path.extname(file)] ?? 'application/octet-stream');
    res.setHeader('cache-control', 'no-store');
    res.end(readFileSync(file));
  } catch {
    res.statusCode = 500;
    res.end('error');
  }
});
await new Promise((resolve) => server.listen(WEB_PORT, '127.0.0.1', resolve));

/* ─────────── ورود محلی با کد تازه (بدون چاپ راز) ─────────── */
execFileSync(
  process.execPath,
  ['--import', './tests/support/cloudflare-loader.mjs', 'tools/uat/local-stack.mjs', 'codes'],
  { cwd: BE, encoding: 'utf8' },
);
const seed = JSON.parse(readFileSync(path.join(BE, '.wrangler/uat-local/seed.json'), 'utf8'));

async function login(code, label) {
  const res = await fetch(`${API}/auth/otp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, deviceId: `b8-uat-${label}`, deviceName: `UAT B8 ${label}` }),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`ورود محلی ${label} ناموفق بود (${res.status})`);
  return json.data.token;
}
const adminToken = await login(seed.otpCodes.admin, 'admin');
const customerToken = await login(seed.otpCodes.customer, 'customer');

/* ─────────── شناسهٔ سفارش نمونه از پایگاه محلی (فقط خواندن) ─────────── */
const db = new DatabaseSync(path.join(BE, '.wrangler/uat-local/uat.sqlite'), { readOnly: true });
const customerProject = db
  .prepare('SELECT id, code FROM projects WHERE customer_id = ? ORDER BY created_at DESC LIMIT 1')
  .get(seed.users.customer.id);
const adminProject = db
  .prepare("SELECT id, code FROM projects WHERE status = 'pending_review' ORDER BY created_at DESC LIMIT 1")
  .get() ?? customerProject;
db.close();

const evidence = {
  date: new Date().toISOString(),
  stack: 'local isolated (Worker 8787 + static out 3000)',
  environment: {},
  scenarios: [],
  fps: [],
  shots: [],
};

const record = (id, status, detail) => {
  evidence.scenarios.push({ id, status, detail });
  console.log(`${status.padEnd(6)} ${id} — ${detail}`);
};

/* ─────────── ابزارهای CDP ─────────── */
const PERF_INIT = `
  window.__b8perf = { lcp: 0, cls: 0, longTasks: 0, longTaskMs: 0 };
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__b8perf.lcp = Math.round(e.startTime);
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__b8perf.cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        window.__b8perf.longTasks += 1;
        window.__b8perf.longTaskMs += e.duration;
      }
    }).observe({ type: 'longtask', buffered: true });
  } catch {}
`;

async function prepareTab(port, token, deviceId) {
  // نشست موجود را حفظ می‌کند؛ فقط تب سایت را انتخاب می‌کند، حتی اگر آدرس فعلی
  //Local UAT باشد (پس از یک اجرای ناتمام). هرگز تب Telegram را انتخاب نمی‌کند.
  const targets = await listTargets(port);
  const site = targets.find((t) => t.url.includes('arasanad.ir'))
    ?? targets.find((t) => t.url.includes('127.0.0.1') || t.url.includes('localhost'))
    ?? targets.find((t) => !t.url.includes('web.telegram.org'));
  if (!site) throw new Error(`no site target on ${port}`);
  const tab = await connect(port, { urlIncludes: site.url, fallbackToFirst: false });
  await tab.bringToFront();
  await tab.send('Page.enable');
  await tab.send('Performance.enable');
  // جلوگیری از کاهش نرخ فریم تب/پنجرهٔ غیرفعال در سنجش FPS
  await tab.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  await tab.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
  await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: PERF_INIT });
  await tab.navigate(`${WEB}/login/`);
  await tab.waitReady();
  await tab.evaluate(`(() => {
    localStorage.setItem('arasanad_token', ${JSON.stringify(token)});
    localStorage.setItem('arasanad_device_id', ${JSON.stringify(deviceId)});
    localStorage.setItem('arasanad-theme', 'light');
    return true;
  })()`);
  return tab;
}

async function setViewport(tab, width, height, mobile) {
  await tab.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile,
    screenWidth: width, screenHeight: height,
  });
  await sleep(350);
}

async function clearViewport(tab) {
  await tab.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  await sleep(200);
}

async function setTheme(tab, theme) {
  await tab.evaluate(`(() => {
    try {
      if (${JSON.stringify(theme)} === 'system') localStorage.removeItem('arasanad-theme');
      else localStorage.setItem('arasanad-theme', ${JSON.stringify(theme)});
    } catch {}
    if (${JSON.stringify(theme)} === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)});
    window.dispatchEvent(new Event('arasanad-theme-change'));
    return document.documentElement.getAttribute('data-theme');
  })()`);
  await sleep(350);
}

async function setWindowState(tab, state) {
  const { windowId } = await tab.send('Browser.getWindowForTarget', {});
  await tab.send('Browser.setWindowBounds', { windowId, bounds: { windowState: state } }).catch(() => {});
}

async function focusForMeasure(tab, otherTab) {
  await setWindowState(otherTab, 'minimized');
  await setWindowState(tab, 'normal');
  await tab.bringToFront();
  await sleep(700);
}

async function waitForText(tab, needles, attempts = 24) {
  let text = '';
  for (let i = 0; i < attempts; i += 1) {
    text = String(await tab.evaluate('document.body ? document.body.innerText : ""').catch(() => ''));
    if (needles.every((n) => text.includes(n))) return { ok: true, text };
    await sleep(400);
  }
  return { ok: false, text };
}

async function pageStats(tab) {
  return await tab.evaluate(`(() => ({
    title: document.title,
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    iconCount: document.querySelectorAll('svg.icon').length,
    svgCount: document.querySelectorAll('svg').length,
    perf: window.__b8perf ? {
      lcp: window.__b8perf.lcp,
      cls: Number(window.__b8perf.cls.toFixed(4)),
      longTasks: window.__b8perf.longTasks,
      longTaskMs: Math.round(window.__b8perf.longTaskMs),
    } : null,
  }))()`);
}

async function metricsSnapshot(tab) {
  const { metrics } = await tab.send('Performance.getMetrics');
  return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
}

function metricDelta(before, after) {
  const keys = [
    'TaskDuration', 'ScriptDuration', 'LayoutCount', 'RecalcStyleCount',
    'LayoutDuration', 'RecalcStyleDuration', 'JSHeapUsedSize', 'Nodes', 'Documents',
  ];
  const out = {};
  for (const key of keys) {
    const delta = Number(after[key] ?? 0) - Number(before[key] ?? 0);
    out[key] = key.includes('Duration') || key === 'JSHeapUsedSize'
      ? Math.round(delta * 1000) / 1000
      : Math.round(delta);
  }
  return out;
}

async function sampleFps(tab, seconds = 2.5, scroll = true) {
  // محافظ داخل صفحه: اگر rAF به علت پوشش پنجره متوقف شد، پرامیس مسدود
  // نمی‌ماند و وضعیت stalled ثبت می‌شود تا نتیجه گمراهکننده به‌عنوان FPS واقعی
  // گزارش نشود.
  const sample = await tab.evaluate(`new Promise((resolve) => {
    const duration = ${Math.round(seconds * 1000)};
    let frames = 0;
    let longFrames = 0;
    let done = false;
    let start = performance.now();
    let last = start;
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const originalY = window.scrollY;
    const finish = (stalled, elapsedOverride) => {
      if (done) return;
      done = true;
      clearTimeout(watchdog);
      if (${scroll ? 'true' : 'false'}) window.scrollTo(0, originalY);
      const elapsed = elapsedOverride ?? (performance.now() - start);
      resolve({
        fps: stalled ? 0 : Math.round((frames / (elapsed / 1000)) * 10) / 10,
        frames,
        elapsedMs: Math.round(elapsed),
        longFrames,
        maxScroll: Math.round(maxScroll),
        stalled,
      });
    };
    const watchdog = setTimeout(() => finish(true, duration), duration + 3000);
    const tick = (now) => {
      if (done) return;
      frames += 1;
      if (now - last > 50) longFrames += 1;
      last = now;
      const t = now - start;
      if (${scroll ? 'true' : 'false'} && maxScroll > 0) {
        const y = Math.round((Math.sin(t / 600) * 0.5 + 0.5) * Math.min(maxScroll, 1400));
        window.scrollTo(0, y);
      }
      if (t < duration) requestAnimationFrame(tick);
      else finish(false, now - start);
    };
    requestAnimationFrame(tick);
  })`, { timeoutMs: Math.round(seconds * 1000) + 20000 });
  return sample;
}

async function sampleFpsStable(tab, id, seconds = 2.5) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const sample = await sampleFps(tab, seconds, true).catch(() => ({ stalled: true, fps: 0, frames: 0, longFrames: 0, elapsedMs: 0, maxScroll: 0 }));
    if (!sample.stalled) return sample;
    // تلاش مجدد پس از بازگرداندن پنجره به پیشزمینه، بدون ریاستارت مرورگر
    await tab.bringToFront().catch(() => {});
    await sleep(500);
  }
  return { stalled: true, fps: 0, frames: 0, longFrames: 0, elapsedMs: 0, maxScroll: 0 };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

async function measureScenario(tab, id, viewport, otherTab) {
  // پنجرهٔ مورد اندازه‌گیری باید واقعاً در پیش‌زمینه باشد؛ وگرنه Chrome نرخ
  // فریم پنجرهٔ پوشیده/غیرفعال را عمداً کاهش می‌دهد و نتیجه معتبر نیست.
  await focusForMeasure(tab, otherTab);
  await tab.evaluate(`document.fonts ? document.fonts.ready.then(() => true) : true`).catch(() => {});
  await sleep(1200);
  const focusState = await tab.evaluate(`({ visibility: document.visibilityState, focused: document.hasFocus() })`);
  // یک اجرای گرم‌کردن (ورود/Reveal اولیه) که در گزارش ثبت نمی‌شود.
  await sampleFpsStable(tab, id);
  await sampleFpsStable(tab, id);
  await sleep(400);
  const runs = [];
  const perfRuns = [];
  for (let i = 0; i < 3; i += 1) {
    const before = await metricsSnapshot(tab);
    const sample = await sampleFpsStable(tab, id);
    const after = await metricsSnapshot(tab);
    runs.push(sample);
    perfRuns.push(metricDelta(before, after));
    await sleep(300);
  }
  const entry = {
    id,
    viewport,
    focusState,
    runs,
    medianFps: median(runs.map((r) => r.fps)),
    medianLongFrames: median(runs.map((r) => r.longFrames)),
    stalled: runs.some((r) => r.stalled),
    perfMedian: {
      TaskDuration: median(perfRuns.map((p) => p.TaskDuration)),
      ScriptDuration: median(perfRuns.map((p) => p.ScriptDuration)),
      LayoutCount: median(perfRuns.map((p) => p.LayoutCount)),
      RecalcStyleCount: median(perfRuns.map((p) => p.RecalcStyleCount)),
      LayoutDuration: median(perfRuns.map((p) => p.LayoutDuration)),
      RecalcStyleDuration: median(perfRuns.map((p) => p.RecalcStyleDuration)),
      JSHeapUsedSize: median(perfRuns.map((p) => p.JSHeapUsedSize)),
    },
  };
  evidence.fps.push(entry);
  console.log(`FPS    ${id} — median ${entry.medianFps} (runs: ${runs.map((r) => r.fps).join(', ')})`);
}

async function visit(tab, spec, otherTab) {
  const { id, path: route, expected = [], width = 1440, height = 900, mobile = false, theme = 'light', shot, fps = false } = spec;
  await setWindowState(tab, 'normal').catch(() => {});
  await setViewport(tab, width, height, mobile);
  await setTheme(tab, theme);
  await tab.bringToFront();
  const target = `${WEB}${route}`;
  const okNav = await tab.navigate(target);
  await tab.waitReady();
  const waited = await waitForText(tab, expected);
  await sleep(600);
  const stats = await pageStats(tab);
  if (shot) {
    const file = path.join(SHOTS, shot);
    await tab.screenshot(file);
    evidence.shots.push({ file: path.relative(ROOT, file).replaceAll('\\', '/'), id, route, theme, width, height, mobile });
  }
  const status = okNav && waited.ok && !stats.overflowX ? 'PASS' : 'FAIL';
  const detail = [
    `route=${route}`,
    `${width}x${height}${mobile ? ' mobile' : ''}`,
    `theme=${theme}`,
    `icons=${stats.iconCount}`,
    `overflowX=${stats.overflowX}`,
    `lcp=${stats.perf?.lcp ?? '-'}ms`,
    `cls=${stats.perf?.cls ?? '-'}`,
    `longTasks=${stats.perf?.longTasks ?? '-'}`,
    waited.ok ? '' : `missing=[${expected.filter((n) => !waited.text.includes(n)).join(' | ')}]`,
  ].filter(Boolean).join(' ');
  record(id, status, detail);
  if (fps) await measureScenario(tab, id, `${width}x${height}`, otherTab ?? OTHER_TAB.get(tab));
  return { stats, ok: status === 'PASS' };
}

const adminTab = await prepareTab(9222, adminToken, 'b8-uat-admin');
const customerTab = await prepareTab(9224, customerToken, 'b8-uat-customer');
const OTHER_TAB = new Map([[adminTab, customerTab], [customerTab, adminTab]]);

try {
  evidence.environment = await adminTab.evaluate(`({
    userAgent: navigator.userAgent,
    language: navigator.language,
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: navigator.deviceMemory ?? null,
    dpr: window.devicePixelRatio,
    online: navigator.onLine,
    serviceWorkerControlled: Boolean(navigator.serviceWorker && navigator.serviceWorker.controller),
  })`);

  /* ─────────── مدیر (9222) ─────────── */
  await visit(adminTab, {
    id: 'UAT-B8-01', path: '/admin/', expected: ['نمای کلی سامانه', 'شاخص‌های عملیاتی'],
    shot: 'admin-dashboard-1440-light.png', fps: true,
  });
  await visit(adminTab, {
    id: 'UAT-B8-02', path: '/admin/', expected: ['نمای کلی سامانه'],
    theme: 'dark', shot: 'admin-dashboard-1440-dark.png',
  });
  await visit(adminTab, {
    id: 'UAT-B8-03', path: '/admin/', expected: ['نمای کلی سامانه'],
    width: 390, height: 844, mobile: true, shot: 'admin-dashboard-390-light.png', fps: true,
  });
  await visit(adminTab, {
    id: 'UAT-B8-04', path: '/admin/projects/', expected: ['سفارش'],
    shot: 'admin-orders-1440-light.png',
  });
  await visit(adminTab, {
    id: 'UAT-B8-05', path: '/admin/projects/', expected: ['سفارش'],
    width: 390, height: 844, mobile: true, shot: 'admin-orders-390-light.png',
  });
  await visit(adminTab, {
    id: 'UAT-B8-06', path: `/admin/projects/detail/?id=${encodeURIComponent(adminProject.id)}`,
    expected: ['سفارش'], shot: 'admin-order-detail-1440-light.png',
  });
  await visit(adminTab, {
    id: 'UAT-B8-07', path: '/admin/reports/', expected: ['گزارش'],
    shot: 'admin-reports-1440-light.png',
  });
  await visit(adminTab, {
    id: 'UAT-B8-08', path: '/admin/ledger/', expected: ['دفتر حساب'],
    shot: 'admin-ledger-1440-light.png',
  });
  await visit(adminTab, {
    id: 'UAT-B8-09', path: '/admin/balance-reminders/', expected: ['یادآوری'],
    shot: 'admin-reminders-1440-light.png',
  });
  await visit(adminTab, {
    id: 'UAT-B8-10', path: '/admin/payments/', expected: ['پرداخت'],
    shot: 'admin-payments-1440-light.png',
  });

  /* ─────────── مشتری (9224) ─────────── */
  await visit(customerTab, {
    id: 'UAT-B8-11', path: '/panel/', expected: ['اقدام موردنیاز', 'سفارش‌های اخیر'],
    shot: 'customer-dashboard-1440-light.png', fps: true,
  });
  await visit(customerTab, {
    id: 'UAT-B8-12', path: '/panel/', expected: ['اقدام موردنیاز'],
    theme: 'dark', shot: 'customer-dashboard-1440-dark.png',
  });
  await visit(customerTab, {
    id: 'UAT-B8-13', path: '/panel/', expected: ['اقدام موردنیاز'],
    width: 390, height: 844, mobile: true, shot: 'customer-dashboard-390-light.png', fps: true,
  });
  await visit(customerTab, {
    id: 'UAT-B8-14', path: '/panel/projects/', expected: ['سفارش'],
    shot: 'customer-orders-1440-light.png',
  });
  await visit(customerTab, {
    id: 'UAT-B8-15', path: '/panel/projects/', expected: ['سفارش'],
    width: 390, height: 844, mobile: true, shot: 'customer-orders-390-light.png',
  });
  await visit(customerTab, {
    id: 'UAT-B8-16', path: `/panel/projects/detail/?id=${encodeURIComponent(customerProject.id)}`,
    expected: ['سفارش'], shot: 'customer-order-detail-1440-light.png',
  });
  await visit(customerTab, {
    id: 'UAT-B8-17', path: '/panel/pay/', expected: ['پرداخت'],
    shot: 'customer-pay-1440-light.png',
  });
  await visit(customerTab, {
    id: 'UAT-B8-18', path: '/panel/pay/', expected: ['پرداخت'],
    width: 390, height: 844, mobile: true, shot: 'customer-pay-390-light.png',
  });
  await visit(customerTab, {
    id: 'UAT-B8-19', path: '/panel/wallet/', expected: ['کیف پول'],
    shot: 'customer-wallet-1440-light.png',
  });
  await visit(customerTab, {
    id: 'UAT-B8-20', path: '/panel/reports/', expected: ['گزارش'],
    shot: 'customer-reports-1440-light.png',
  });
  await visit(customerTab, {
    id: 'UAT-B8-21', path: '/panel/notifications/', expected: ['اعلان'],
    shot: 'customer-notifications-1440-light.png',
  });
  await visit(customerTab, {
    id: 'UAT-B8-22', path: '/panel/messages/', expected: ['پیام'],
    shot: 'customer-messages-1440-light.png',
  });
  await visit(customerTab, {
    id: 'UAT-B8-23', path: '/panel/profile/', expected: ['پروفایل'],
    shot: 'customer-profile-1440-light.png',
  });

  /* ─────────── صفحات عمومی (با تب مشتری) ─────────── */
  await visit(customerTab, {
    id: 'UAT-B8-24', path: '/', expected: ['آراسند'],
    shot: 'public-home-1440-light.png', fps: true,
  });
  await visit(customerTab, {
    id: 'UAT-B8-25', path: '/', expected: ['آراسند'],
    theme: 'dark', shot: 'public-home-1440-dark.png',
  });
  await visit(customerTab, {
    id: 'UAT-B8-26', path: '/', expected: ['آراسند'],
    width: 390, height: 844, mobile: true, shot: 'public-home-390-light.png',
  });
  await visit(customerTab, {
    id: 'UAT-B8-27', path: '/login/', expected: ['ورود'],
    shot: 'public-login-1440-light.png',
  });

  /* ─────────── کاهش حرکت: تأیید عملی در مرورگر ─────────── */
  await setViewport(adminTab, 1440, 900, false);
  await adminTab.navigate(`${WEB}/admin/`);
  await adminTab.waitReady();
  await adminTab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  for (let i = 0; i < 30 && !await adminTab.evaluate(`Boolean(document.querySelector('.stat__icon'))`).catch(() => false); i += 1) {
    await sleep(400);
  }
  const reduced = await adminTab.evaluate(`(() => {
    const el = document.querySelector('.skeleton');
    const after = el ? getComputedStyle(el, '::after') : null;
    const stat = document.querySelector('.stat__icon');
    return {
      skeletonAfterAnimation: after ? after.animationDuration : 'no-skeleton',
      statIconTransition: stat ? getComputedStyle(stat).transitionDuration : 'no-stat',
      match: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
  })()`);
  const reducedDuration = (value) => {
    if (value === 'no-skeleton') return 0;
    const parsed = parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 1;
  };
  const reducedOk = reduced.match
    && reducedDuration(reduced.skeletonAfterAnimation) <= 0.00002
    && reduced.statIconTransition.split(',').every((v) => parseFloat(v) <= 0.00002);
  record('UAT-B8-28', reducedOk ? 'PASS' : 'FAIL', `reduced-motion=${reduced.match} skeleton=${reduced.skeletonAfterAnimation} statTransition=${reduced.statIconTransition}`);
  await adminTab.send('Emulation.setEmulatedMedia', { features: [] });
} finally {
  // شواهد حتی در صورت بروز خطا ذخیره شوند تا وضعیت واقعی قابل بازیابی باشد.
  writeFileSync(path.join(SHOTS, 'uat-evidence.json'), JSON.stringify(evidence, null, 2), 'utf8');
  // پاک‌سازی نشست محلی و بازگرداندن تب‌ها به آدرس قبلی (بدون Reset پروفایل)
  for (const tab of [adminTab, customerTab]) {
    await tab.evaluate(`(() => {
      try {
        localStorage.removeItem('arasanad_token');
        localStorage.removeItem('arasanad_device_id');
        localStorage.removeItem('arasanad-theme');
      } catch {}
      return true;
    })()`).catch(() => {});
    await tab.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await tab.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
    await setWindowState(tab, 'normal').catch(() => {});
    await tab.navigate('https://arasanad.ir/').catch(() => {});
    await tab.close();
  }
  server.close();
}

writeFileSync(path.join(SHOTS, 'uat-evidence.json'), JSON.stringify(evidence, null, 2), 'utf8');
const pass = evidence.scenarios.filter((s) => s.status === 'PASS').length;
console.log(`\nشواهد: ${path.relative(ROOT, SHOTS)} — PASS ${pass}/${evidence.scenarios.length} — شات ${evidence.shots.length}`);
