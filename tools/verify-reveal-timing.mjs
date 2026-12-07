/**
 * فاز ۱۲٫۶۵-۳ — اثبات تجربهٔ واقعی Reveal.
 *
 * ۱. برای هر Section، لحظهٔ شروع انیمیشن ثبت می‌شود (اسکرول پله‌ای ۴۰px) و
 *    «میزان محتوای دیده‌شده در آن لحظه» محاسبه می‌شود.
 * ۲. برای یک Section نمونه، opacity/transform در طول زمان نمونه‌برداری می‌شود
 *    تا ثابت شود حرکت واقعاً دیده می‌شود (نه یک پرش لحظه‌ای).
 * ۳. اسکرین‌شات «در میانهٔ انیمیشن» گرفته می‌شود.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, '../docs/ui-ux-review/shots');
mkdirSync(OUT, { recursive: true });

const BASE = 'https://arasanad.ir';
const cdp = await connect(9222, { urlIncludes: 'arasanad.ir' });
await cdp.bringToFront();
await cdp.send('Page.enable');

const report = { viewport: null, sections: [], animation: null };

for (const vp of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.name === 'mobile',
  });
  await cdp.navigate(`${BASE}/services/`);
  await sleep(1200);

  const measured = await cdp.evaluate(`(async () => {
    const items = [...document.querySelectorAll('[data-reveal]')].map((el) => ({
      el,
      top: el.getBoundingClientRect().top + scrollY,
      height: el.getBoundingClientRect().height,
      trigger: null,
    }));
    const vh = innerHeight;
    const step = 40;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => r()));
      for (const item of items) {
        if (item.trigger !== null) continue;
        if (item.el.dataset.revealed === 'true') {
          const rect = item.el.getBoundingClientRect();
          item.trigger = {
            scrollY: Math.round(y),
            topInViewport: Math.round(rect.top),
            visiblePx: Math.round(Math.min(vh, rect.bottom) - Math.max(0, rect.top)),
            visibleRatio: Number((Math.min(vh, rect.bottom) - Math.max(0, rect.top)) / Math.min(rect.height, vh)).toFixed(2),
          };
        }
      }
      if (items.every((i) => i.trigger !== null)) break;
    }
    return {
      vh,
      ratioTarget: Number((0.78).toFixed(2)),
      sections: items.map((i) => ({
        height: Math.round(i.height),
        trigger: i.trigger,
      })),
    };
  })()`);

  report.sections.push({ viewport: vp.name, ...measured });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
}

/* نمونه‌برداری از خودِ انیمیشن روی صفحهٔ اصلی */
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await cdp.navigate(`${BASE}/about/`);
await sleep(1000);
const anim = await cdp.evaluate(`(async () => {
  const target = [...document.querySelectorAll('[data-reveal]')].find(
    (el) => el.getBoundingClientRect().top > innerHeight * 0.9,
  );
  if (!target) return { error: 'no-target' };
  // اسکرول تا درست بالای آستانه
  const top = target.getBoundingClientRect().top + scrollY;
  scrollTo({ top: Math.max(0, top - innerHeight * 0.95), behavior: 'instant' });
  await new Promise((r) => setTimeout(r, 300));
  const samples = [];
  const started = performance.now();
  // یک گام کوچک تا عبور از آستانه
  scrollTo({ top: Math.max(0, top - innerHeight * 0.70), behavior: 'instant' });
  for (const at of [0, 90, 180, 300, 450, 600, 750]) {
    const wait = at - (performance.now() - started);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const cs = getComputedStyle(target);
    samples.push({ t: Math.round(performance.now() - started), opacity: Number(cs.opacity).toFixed(2), transform: cs.transform });
  }
  return { samples, revealed: target.dataset.revealed };
})()`);
report.animation = anim;

/* اسکرین‌شات در میانهٔ انیمیشن */
await cdp.navigate(`${BASE}/about/`);
await sleep(900);
await cdp.evaluate(`(async () => {
  const target = [...document.querySelectorAll('[data-reveal]')].find(
    (el) => el.getBoundingClientRect().top > innerHeight * 0.9,
  );
  const top = target.getBoundingClientRect().top + scrollY;
  scrollTo({ top: Math.max(0, top - innerHeight * 0.70), behavior: 'instant' });
  await new Promise((r) => setTimeout(r, 160));
  return true;
})()`);
await cdp.screenshot(resolve(OUT, 'reveal-mid-animation.png'));

await cdp.send('Emulation.clearDeviceMetricsOverride');
writeFileSync('./reveal-timing.json', JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
await cdp.close();
process.exit(0);
