/**
 * Batch 13 — UAT نشستهای واقعی (مدیر CDP 9222 / مشتری CDP 9224).
 *
 * ⚠️ فقط خواندن وضعیت تبهای موجود + یک تعامل تولتیپ کاملاً بیرگشت؛
 *    بدون ناوبری، بدون Reset/Logout، بدون بستن تب، بدون لمس Telegram Web.
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect } from './cdp.mjs';

const REPORTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'arasanad_backend', 'docs/ui-ux-review/batch13');
const PROBE = `(() => ({ ready: document.readyState, visibility: document.visibilityState, url: location.href,
  title: document.title, dir: document.documentElement.dir,
  scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
  overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  svgs: document.querySelectorAll('svg').length, buttons: document.querySelectorAll('button').length,
  flowRails: document.querySelectorAll('.flow-rail').length,
  relativeTimes: document.querySelectorAll('time[datetime]').length,
  faDigits: /[۰-۹]/.test(document.body?.innerText || ''),
  textSample: (document.body?.innerText || '').replace(/\\s+/g,' ').slice(0, 220),
}))()`;

const out = { measuredAt: new Date().toISOString(), method: 'read-only CDP evaluation on existing tabs', sessions: [] };
for (const port of [9222, 9224]) {
  const entry = { port, accessible: false };
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(5000) });
    entry.browser = (await res.json()).Browser;
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(5000) })).json();
    entry.tabs = list.filter((t) => t.type === 'page').map((t) => ({ title: t.title, url: t.url }));
    const cdp = await connect(port, { urlIncludes: 'arasanad.ir' });
    await cdp.send('Runtime.enable');
    const ready = await cdp.waitReady({ attempts: 12 }).catch(() => null);
    entry.readyState = ready;
    entry.dom = await cdp.evaluate(PROBE).catch((e) => ({ error: String(e).slice(0, 200) }));
    entry.accessible = true;
    await cdp.close();
  } catch (error) { entry.error = String(error).slice(0, 250); }
  out.sessions.push(entry);
}
writeFileSync(path.join(REPORTS, 'session-uat-report.json'), JSON.stringify(out, null, 2));
console.log('[b13-session]', JSON.stringify(out.sessions.map((s) => ({ port: s.port, accessible: s.accessible, dom: s.dom })), null, 1).slice(0, 1800));
