/**
 * فاز ۱۲٫۶۵ (بخش سوم دستور) — تأیید ورود Sectionها در همهٔ صفحات عمومی.
 *
 * برای هر مسیر: شمارش Sectionها، وضعیت آشکارسازی پس از اسکرول تند (تست نگهبان
 * پرش)، سرریز افقی، و اسکرین‌شات «قبل» و «بعد» در docs/ui-ux-review/shots/.
 * سپس: Anchor، اجرای یک‌باره، reduced-motion و بدون JavaScript.
 */
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, '../docs/ui-ux-review/shots');
mkdirSync(OUT, { recursive: true });

const BASE = 'https://arasanad.ir';
const ROUTES = [
  ['home', '/'], ['about', '/about/'], ['services', '/services/'], ['pricing', '/pricing/'],
  ['portfolio', '/portfolio/'], ['contact', '/contact/'], ['faq', '/faq/'], ['terms', '/terms/'],
  ['privacy', '/privacy/'], ['revision-policy', '/revision-policy/'], ['projects', '/projects/'],
  ['profile', '/profile/'], ['calculator', '/calculator/'], ['login', '/login/'],
];

const cdp = await connect(9222, { urlIncludes: 'arasanad.ir' });
await cdp.bringToFront();
await cdp.send('Page.enable');
const report = { routes: [], anchor: null, once: null, reducedMotion: null, noJs: null };

const stateExpr = `(() => {
  const items = [...document.querySelectorAll('[data-reveal]')];
  const unrevealed = items.filter((el) => el.dataset.revealed !== 'true');
  const doc = document.documentElement;
  return {
    total: items.length,
    revealed: items.length - unrevealed.length,
    stillHidden: unrevealed.length,
    overflowX: doc.scrollWidth - doc.clientWidth,
    armed: doc.classList.contains('reveal-armed'),
  };
})()`;

for (const [name, path] of ROUTES) {
  await cdp.navigate(`${BASE}${path}`);
  await sleep(1000);
  const before = await cdp.evaluate(stateExpr);
  await cdp.screenshot(resolve(OUT, `${name}_before.png`));

  // اسکرول تند عمدی (۰٫۷۵ صفحه، ۱۱۰ms) برای آزمون نگهبان عبور از دید.
  await cdp.evaluate(`(async () => {
    const step = innerHeight * 0.75;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 110));
    }
    scrollTo({ top: 0, behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 420));
    return true;
  })()`);
  const after = await cdp.evaluate(stateExpr);
  await cdp.screenshot(resolve(OUT, `${name}_after.png`));

  report.routes.push({ name, path, before, after });
  await sleep(200);
}

/* Anchor */
await cdp.navigate(`${BASE}/#services`);
await sleep(1600);
report.anchor = await cdp.evaluate(`(() => {
  const target = document.getElementById('services');
  if (!target) return { found: false };
  const rect = target.getBoundingClientRect();
  const items = [...document.querySelectorAll('[data-reveal]')];
  const targetTop = rect.top + scrollY;
  return {
    found: true,
    inViewport: rect.top < innerHeight && rect.bottom > 0,
    revealed: target.dataset.revealed,
    opacity: getComputedStyle(target).opacity,
    aboveRevealed: items
      .filter((el) => el.getBoundingClientRect().top + scrollY <= targetTop + 8)
      .every((el) => el.dataset.revealed === 'true'),
  };
})()`);

/* اجرای یک‌باره */
await cdp.navigate(`${BASE}/about/`);
await sleep(900);
report.once = await cdp.evaluate(`(async () => {
  const items = [...document.querySelectorAll('[data-reveal]')];
  const last = items.at(-1);
  if (!last) return { error: 'no-sections' };
  last.scrollIntoView({ behavior: 'instant', block: 'center' });
  await new Promise((r) => setTimeout(r, 900));
  const first = { revealed: last.dataset.revealed, opacity: getComputedStyle(last).opacity };
  scrollTo({ top: 0, behavior: 'instant' });
  await new Promise((r) => setTimeout(r, 500));
  last.scrollIntoView({ behavior: 'instant', block: 'center' });
  await new Promise((r) => setTimeout(r, 700));
  return {
    first,
    second: { revealed: last.dataset.revealed, opacity: getComputedStyle(last).opacity },
    total: items.length,
  };
})()`);

/* کاهش حرکت */
await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await cdp.navigate(`${BASE}/pricing/`);
await sleep(1100);
report.reducedMotion = await cdp.evaluate(`(() => {
  const items = [...document.querySelectorAll('[data-reveal]')];
  return {
    total: items.length,
    hidden: items.filter((el) => getComputedStyle(el).opacity === '0').length,
    media: matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
})()`);
await cdp.send('Emulation.setEmulatedMedia', { features: [] });

/* بدون JavaScript */
await cdp.send('Emulation.setScriptExecutionDisabled', { value: true });
await cdp.navigate(`${BASE}/services/`);
await sleep(1200);
report.noJs = await cdp.evaluate(`(() => {
  const doc = document.documentElement;
  const items = [...document.querySelectorAll('[data-reveal]')];
  return {
    armed: doc.classList.contains('reveal-armed'),
    revealAttributes: items.length,
    hiddenByOpacity: items.filter((el) => getComputedStyle(el).opacity === '0').length,
  };
})()`);
await cdp.send('Emulation.setScriptExecutionDisabled', { value: false });

console.log(JSON.stringify(report, null, 1));
await cdp.close();
process.exit(0);
