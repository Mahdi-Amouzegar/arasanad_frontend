/**
 * فاز ۱۲٫۶۵-۱۷ — سنجش کنترل‌شدهٔ Performance صفحات عمومی.
 *
 * ⚠️ طبق ضمیمهٔ مالک: کامپیوتر مالک مرجع Performance سایت نیست. این اسکریپت
 *    با CPU Throttling مشخص اجرا می‌شود تا نتیجهٔ «شبیه‌سازی‌شده» جدا از
 *    «سخت‌افزار واقعی مالک» گزارش شود. هیچ نتیجه‌ای به‌عنوان معیار قطعی سایت
 *    تفسیر نمی‌شود.
 *
 * معیارها: LCP، CLS، تعداد Long Task، و هزینهٔ Layout/Paint.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(
  'C:/Users/any/.workbuddy-ai/binaries/node/versions/22.22.2-6/node_modules/@playwright/cli/node_modules/playwright-core',
);

const BASE = 'https://arasanad.ir';
const RATES = [1, 4];

const browser = await chromium.connectOverCDP('http://127.0.0.1:9222', { timeout: 120000 });
const context = browser.contexts()[0];
const results = [];

for (const rate of RATES) {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });

  await page.addInitScript(() => {
    window.__perf = { lcp: 0, cls: 0, longTasks: 0, longTaskMs: 0 };
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.__perf.lcp = entry.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.__perf.cls += entry.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.__perf.longTasks += 1;
          window.__perf.longTaskMs += entry.duration;
        }
      }).observe({ type: 'longtask', buffered: true });
    } catch {
      /* مرورگر بدون پشتیبانی */
    }
  });

  await page.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(2500);

  const metrics = await page.evaluate(async () => {
    // اسکرول کنترل‌شده تا انتها برای فعال‌شدن ورود تدریجی بخش‌ها
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((resolve) => setTimeout(resolve, 90));
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    await new Promise((resolve) => setTimeout(resolve, 400));

    const nav = performance.getEntriesByType('navigation')[0];
    const paint = performance.getEntriesByType('paint');
    const fcp = paint.find((entry) => entry.name === 'first-contentful-paint');
    return {
      lcp: Math.round(window.__perf?.lcp ?? 0),
      cls: Number((window.__perf?.cls ?? 0).toFixed(4)),
      longTasks: window.__perf?.longTasks ?? 0,
      longTaskMs: Math.round(window.__perf?.longTaskMs ?? 0),
      fcp: Math.round(fcp?.startTime ?? 0),
      domContentLoaded: Math.round(nav?.domContentLoadedEventEnd ?? 0),
      loadEvent: Math.round(nav?.loadEventEnd ?? 0),
      transferKB: Math.round(((nav?.transferSize ?? 0) / 1024)),
      revealedSections: document.querySelectorAll('[data-reveal][data-revealed="true"]').length,
      totalSections: document.querySelectorAll('[data-reveal]').length,
    };
  });

  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await cdp.detach();
  results.push({ cpuThrottle: rate, ...metrics });
  await page.close();
}

console.log(JSON.stringify({
  measuredAt: new Date().toISOString(),
  note: 'CPU Throttling روی مرورگر UAT؛ سخت‌افزار مرجع مستقل در دسترس نبود',
  results,
}, null, 1));
process.exit(0);
