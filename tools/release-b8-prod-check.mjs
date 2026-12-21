/**
 * Batch 8 — بررسی Production با همان نشست‌های موجود CDP (فقط خواندنی).
 * هیچ ورود مجدد، پاک‌سازی نشست، تراکنش مالی یا پیام Telegram انجام نمی‌شود.
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, listTargets, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs/ui-ux-review/screenshots/phase-12.66-batch8-2026-12-20/production-verification.json');
const BASE = 'https://arasanad.ir';

const scenarios = [
  { port: 9222, label: 'admin', path: '/admin/', needles: ['نمای کلی سامانه', 'شاخص‌های عملیاتی'] },
  { port: 9222, label: 'admin', path: '/admin/projects/', needles: ['سفارش'] },
  { port: 9224, label: 'customer', path: '/panel/', needles: ['اقدام موردنیاز', 'سفارش‌های اخیر'] },
  { port: 9224, label: 'customer', path: '/panel/pay/', needles: ['پرداخت'] },
];

const results = [];

async function check(spec) {
  const targets = await listTargets(spec.port);
  const target = targets.find((t) => t.url.includes('arasanad.ir'));
  if (!target) {
    results.push({ ...spec, status: 'NOT VERIFIED', reason: 'no production tab' });
    return;
  }
  const tab = await connect(spec.port, { urlIncludes: target.url, fallbackToFirst: false });
  await tab.bringToFront();
  await tab.send('Page.enable');
  await tab.send('Runtime.enable');
  await tab.send('Log.enable');

  const errors = [];
  const offException = tab.on('Runtime.exceptionThrown', (p) => {
    const text = p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? 'exception';
    errors.push(String(text).slice(0, 200));
  });
  const offLog = tab.on('Log.entryAdded', (p) => {
    if (p.entry?.level === 'error') errors.push(String(p.entry.text).slice(0, 200));
  });

  await tab.navigate(`${BASE}${spec.path}`);
  await tab.waitReady();
  let text = '';
  for (let i = 0; i < 25; i += 1) {
    text = String(await tab.evaluate('document.body ? document.body.innerText : ""').catch(() => ''));
    if (spec.needles.every((n) => text.includes(n))) break;
    await sleep(400);
  }
  const stats = await tab.evaluate(`(() => ({
    url: location.href,
    title: document.title,
    icons: document.querySelectorAll('svg.icon').length,
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    text: document.body ? document.body.innerText.slice(0, 20000) : '',
  }))()`);
  const missing = spec.needles.filter((n) => !stats.text.includes(n));
  results.push({
    ...spec,
    status: !missing.length && !stats.overflowX && errors.length === 0 ? 'PASS' : 'FAIL',
    title: stats.title,
    icons: stats.icons,
    overflowX: stats.overflowX,
    missing,
    textStart: text.slice(0, 160),
    consoleErrors: errors,
  });

  offException();
  offLog();
  await tab.navigate(`${BASE}/panel/`).catch(() => {});
  await tab.close();
}

for (const spec of scenarios) await check(spec);

writeFileSync(OUT, JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2), 'utf8');
console.log(JSON.stringify(results.map((r) => ({ role: r.label, route: r.path, status: r.status, icons: r.icons, errors: r.consoleErrors?.length ?? 0, missing: r.missing?.length ?? 0 })), null, 2));
console.log(`شواهد: ${path.relative(ROOT, OUT)}`);
