/**
 * فاز ۱۲٫۶۵ (بخش سوم دستور) — تأیید ورود Sectionها در همهٔ صفحات عمومی.
 *
 * برای هر مسیر:
 *  - شمارش Sectionهای علامت‌خورده و آشکارشده پس از اسکرول
 *  - سرریز افقی
 *  - اسکرین‌شات «قبل» (بالای صفحه) و «بعد» (پس از عبور از همهٔ Sectionها)
 * سپس: ورود مستقیم با Anchor، اجرای یک‌باره، reduced-motion و بدون JavaScript.
 *
 * خروجی: docs/ui-ux-review/shots/ + گزارش JSON روی stdout
 */
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openSession, sleep } from './uat-session.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, '../docs/ui-ux-review/shots');
mkdirSync(OUT, { recursive: true });

const BASE = 'https://arasanad.ir';
const ROUTES = [
  ['home', '/'],
  ['about', '/about/'],
  ['services', '/services/'],
  ['pricing', '/pricing/'],
  ['portfolio', '/portfolio/'],
  ['contact', '/contact/'],
  ['faq', '/faq/'],
  ['terms', '/terms/'],
  ['privacy', '/privacy/'],
  ['revision-policy', '/revision-policy/'],
  ['projects', '/projects/'],
  ['profile', '/profile/'],
  ['calculator', '/calculator/'],
  ['login', '/login/'],
];

const session = await openSession(9222, { urlIncludes: 'arasanad.ir' });
const page = session.page;
const report = { routes: [], anchor: null, once: null, reducedMotion: null, noJs: null };

for (const [name, path] of ROUTES) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle', timeout: 90000 });
  await sleep(900);

  const before = await page.evaluate(() => ({
    total: document.querySelectorAll('[data-reveal]').length,
    revealed: document.querySelectorAll('[data-reveal][data-revealed="true"]').length,
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    hasRevealClass: document.documentElement.classList.contains('has-reveal'),
  }));

  await page.screenshot({ path: resolve(OUT, `${name}_before.png`), fullPage: false });

  const after = await page.evaluate(async () => {
    const step = window.innerHeight * 0.75;
    const height = document.body.scrollHeight;
    for (let y = 0; y < height; y += step) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 110));
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 350));
    const items = [...document.querySelectorAll('[data-reveal]')];
    const hidden = items.filter((el) => getComputedStyle(el).opacity === '0');
    return {
      revealed: items.filter((el) => el.dataset.revealed === 'true').length,
      stillHidden: hidden.length,
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });

  await page.screenshot({ path: resolve(OUT, `${name}_after.png`), fullPage: false });
  report.routes.push({ name, path, before, after });
  await sleep(250);
}

/* ورود مستقیم به بخش میانی صفحهٔ اصلی */
await page.goto(`${BASE}/#services`, { waitUntil: 'networkidle', timeout: 90000 });
await sleep(1600);
report.anchor = await page.evaluate(() => {
  const target = document.getElementById('services');
  if (!target) return { found: false };
  const rect = target.getBoundingClientRect();
  return {
    found: true,
    inViewport: rect.top < window.innerHeight && rect.bottom > 0,
    revealed: target.dataset.revealed,
    opacity: getComputedStyle(target).opacity,
    sectionsAboveRevealed: [...document.querySelectorAll('[data-reveal]')]
      .filter((el) => el.getBoundingClientRect().top + window.scrollY <= rect.top + window.scrollY + 8)
      .every((el) => el.dataset.revealed === 'true'),
  };
});

/* اجرای یک‌باره */
await page.goto(`${BASE}/about/`, { waitUntil: 'networkidle', timeout: 90000 });
await sleep(800);
report.once = await page.evaluate(async () => {
  const items = [...document.querySelectorAll('[data-reveal]')];
  const last = items.at(-1);
  if (!last) return { error: 'no-sections' };
  last.scrollIntoView({ behavior: 'instant', block: 'center' });
  await new Promise((r) => setTimeout(r, 900));
  const first = { revealed: last.dataset.revealed, opacity: getComputedStyle(last).opacity };
  window.scrollTo({ top: 0, behavior: 'instant' });
  await new Promise((r) => setTimeout(r, 500));
  last.scrollIntoView({ behavior: 'instant', block: 'center' });
  await new Promise((r) => setTimeout(r, 600));
  const second = { revealed: last.dataset.revealed, opacity: getComputedStyle(last).opacity };
  return { first, second, total: items.length };
});

/* کاهش حرکت */
await page.emulateMedia({ reducedMotion: 'reduce' });
await page.goto(`${BASE}/pricing/`, { waitUntil: 'networkidle', timeout: 90000 });
await sleep(1000);
report.reducedMotion = await page.evaluate(() => {
  const items = [...document.querySelectorAll('[data-reveal]')];
  return {
    total: items.length,
    hidden: items.filter((el) => getComputedStyle(el).opacity === '0').length,
    media: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
});
await page.emulateMedia({ reducedMotion: 'no-preference' });

/* بدون JavaScript */
const cdp = session.cdp;
await cdp.send('Emulation.setScriptExecutionDisabled', { value: true });
await page.goto(`${BASE}/services/`, { waitUntil: 'domcontentloaded', timeout: 90000 });
await sleep(1200);
const html = await page.content();
await cdp.send('Emulation.setScriptExecutionDisabled', { value: false });
report.noJs = {
  hasRevealClassInHtml: /class="[^"]*has-reveal/.test(html),
  revealAttributes: (html.match(/data-reveal/g) ?? []).length,
};

console.log(JSON.stringify(report, null, 1));
await session.detach();
process.exit(0);
