/**
 * فاز ۱۲٫۶۵-۱۷ — سنجش Performance با روش مورد توافق مالک.
 *
 * ⚠️ روش: چند اجرا در شرایط ثابت، سپس **میانه**. مقادیر پرت و اجراهای نامعتبر
 *    حذف می‌شوند. Cold Cache و Warm Cache جدا اندازه‌گیری می‌شوند.
 * ⚠️ سخت‌افزار مرجع مستقل در دسترس نیست؛ مشخصات همین دستگاه ثبت می‌شود و
 *    اعداد به‌عنوان «اندازه‌گیری روی دستگاه UAT» گزارش می‌شوند، نه معیار
 *    قطعی Production.
 */
import { connect, sleep } from './cdp.mjs';
import { writeFileSync } from 'node:fs';

const BASE = 'https://arasanad.ir';
const RUNS = 5;
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true },
];
const PAGES = [
  { name: 'home', path: '/' },
  { name: 'pricing', path: '/pricing/' },
  { name: 'admin-dashboard', path: '/admin/' },
];

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};

const cdp = await connect(9222, { urlIncludes: 'arasanad.ir' });
await cdp.bringToFront();
await cdp.send('Page.enable');
await cdp.send('Network.enable');

const perfScript = `(() => {
  window.__perf = { lcp: 0, cls: 0, longTasks: 0, longMs: 0, ttfb: 0, transfer: 0, requests: 0 };
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.lcp = e.startTime; })
      .observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!e.hadRecentInput) window.__perf.cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) { window.__perf.longTasks += 1; window.__perf.longMs += e.duration; }
    }).observe({ type: 'longtask', buffered: true });
  } catch {}
  return true;
})()`;

const collect = `(() => {
  const nav = performance.getEntriesByType('navigation')[0];
  const res = performance.getEntriesByType('resource');
  const p = window.__perf || {};
  return {
    lcp: Math.round(p.lcp || 0),
    cls: Number((p.cls || 0).toFixed(4)),
    longTasks: p.longTasks || 0,
    longMs: Math.round(p.longMs || 0),
    ttfb: Math.round(nav?.responseStart || 0),
    domContentLoaded: Math.round(nav?.domContentLoadedEventEnd || 0),
    load: Math.round(nav?.loadEventEnd || 0),
    requests: res.length,
    transferKB: Math.round(res.reduce((sum, r) => sum + (r.transferSize || 0), 0) / 1024),
  };
})()`;

// ⚠️ اسکریپت اندازه‌گیری یک‌بار ثبت می‌شود و روی هر ناوبری بعدی اجرا می‌شود؛
// ثبت مکرر آن چند Observer تکراری می‌ساخت و اعداد را متورم می‌کرد.
await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: perfScript });

const results = [];

for (const vp of VIEWPORTS) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.mobile,
  });
  for (const page of PAGES) {
    for (const cache of ['cold', 'warm']) {
      const runs = [];
      for (let i = 0; i < RUNS; i += 1) {
        if (cache === 'cold') await cdp.send('Network.clearBrowserCache').catch(() => {});
        await cdp.navigate('about:blank').catch(() => {});
        await cdp.navigate(`${BASE}${page.path}`);
        await sleep(2600);
        const metrics = await cdp.evaluate(collect).catch(() => null);
        if (metrics && metrics.lcp > 0) runs.push(metrics);
        await sleep(350);
      }
      if (runs.length === 0) continue;
      // حذف پرت‌ها: خارج از ۲ برابر میانه
      const lcps = runs.map((r) => r.lcp);
      const rough = median(lcps);
      const valid = runs.filter((r) => r.lcp <= rough * 2);
      results.push({
        viewport: vp.name,
        page: page.name,
        cache,
        runs: valid.length,
        discarded: runs.length - valid.length,
        lcpMedian: median(valid.map((r) => r.lcp)),
        lcpAll: valid.map((r) => r.lcp),
        clsMedian: median(valid.map((r) => Math.round(r.cls * 10000))) / 10000,
        longTasksMedian: median(valid.map((r) => r.longTasks)),
        ttfbMedian: median(valid.map((r) => r.ttfb)),
        loadMedian: median(valid.map((r) => r.load)),
        requestsMedian: median(valid.map((r) => r.requests)),
        transferKBMedian: median(valid.map((r) => r.transferKB)),
      });
      await sleep(400);
    }
  }
}

await cdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
const out = {
  measuredAt: new Date().toISOString(),
  environment: {
    host: 'Windows 10 Pro — دستگاه UAT مالک (4GB RAM)',
    browser: await cdp.evaluate('navigator.userAgent').catch(() => 'unknown'),
    network: 'اتصال محلی مالک؛ Throttling شبکه اعمال نشد',
    method: `${RUNS} اجرا در هر سناریو، میانه پس از حذف پرت‌ها (>۲× میانه)`,
  },
  results,
};
writeFileSync('./perf-results.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await cdp.close();
process.exit(0);
