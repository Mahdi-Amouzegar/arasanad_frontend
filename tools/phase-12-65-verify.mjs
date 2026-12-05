/**
 * فاز ۱۲٫۶۵ — تأیید رفتاری در مرورگر واقعی (Production).
 *
 * ۱. hero__media در موبایل Clip نمی‌شود و پنج ردیف دمو می‌آید.
 * ۲. تغییر وضعیت فقط همان ردیف را به‌روزرسانی می‌کند (بدون بازسازی فهرست).
 * ۳. محاسبه‌گر از ابتدا نتیجه دارد و با تغییر فوریت، Container ناپدید نمی‌شود.
 * ۴. ورود مستقیم به Anchor و اجرای یک‌بارهٔ ورود تدریجی.
 * ۵. بدون JavaScript و با reduced-motion محتوا دیده می‌شود.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(
  'C:/Users/any/.workbuddy-ai/binaries/node/versions/22.22.2-6/node_modules/@playwright/cli/node_modules/playwright-core',
);

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, '../docs/ui-ux-review/screenshots/after');
mkdirSync(OUT, { recursive: true });
const BASE = 'https://arasanad.ir';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9222', { timeout: 120000 });
const context = browser.contexts()[0];
const report = {};

async function newPage() {
  const page = await context.newPage();
  return page;
}

/* ─── ۱) هیرو در موبایل ─── */
{
  const page = await newPage();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('.hero-mock__row:not(.hero-mock__row--skeleton)', { timeout: 20000 });
  await page.waitForTimeout(800);

  report.heroMobile = await page.evaluate(() => {
    const mock = document.querySelector('.hero-mock');
    const body = document.querySelector('.hero-mock__body');
    const rows = [...document.querySelectorAll('.hero-mock__row')];
    const foot = document.querySelector('.hero-mock__foot');
    return {
      rows: rows.length,
      titles: rows.map((row) => row.querySelector('strong')?.textContent?.trim()),
      clipped: mock ? mock.scrollHeight > mock.clientHeight + 1 : null,
      mockHeight: mock?.clientHeight ?? null,
      bodyHeight: body?.clientHeight ?? null,
      footVisible: foot ? foot.getBoundingClientRect().bottom <= mock.getBoundingClientRect().bottom + 1 : null,
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      firstRowBottom: rows[0]?.getBoundingClientRect().bottom ?? null,
      lastRowBottom: rows.at(-1)?.getBoundingClientRect().bottom ?? null,
    };
  });
  await page.screenshot({ path: resolve(OUT, 'hero-mobile_390.png'), fullPage: false });

  /* تغییر وضعیت: فقط ردیف متغیر باید عوض شود */
  report.heroRealtime = await page.evaluate(async () => {
    const list = document.querySelector('.hero-mock__body');
    if (!list) return { error: 'no-list' };
    let childListMutations = 0;
    let characterMutations = 0;
    let mutations = 0;
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        mutations += 1;
        if (record.type === 'childList') childListMutations += 1;
        if (record.type === 'characterData') characterMutations += 1;
      }
    });
    observer.observe(list, { childList: true, subtree: true, characterData: true });
    const before = [...list.querySelectorAll('.hero-mock__row')].map((row) => ({
      key: row.querySelector('strong')?.textContent?.trim(),
      status: row.querySelector('.badge')?.textContent?.trim(),
    }));
    await new Promise((resolve) => setTimeout(resolve, 40000));
    observer.disconnect();
    const after = [...list.querySelectorAll('.hero-mock__row')].map((row) => ({
      key: row.querySelector('strong')?.textContent?.trim(),
      status: row.querySelector('.badge')?.textContent?.trim(),
    }));
    const statusChanges = after.filter((row, index) => before[index] && row.status !== before[index].status).length;
    const added = after.filter((row) => !before.some((old) => old.key === row.key)).length;
    return { before, after, statusChanges, added, childListMutations, characterMutations, mutations };
  });
  await page.close();
}

/* ─── ۲) محاسبه‌گر ─── */
{
  const page = await newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${BASE}/calculator/`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(2500);

  const readResult = () => page.evaluate(() => {
    const box = document.querySelector('.calc-result');
    return {
      exists: Boolean(box),
      state: box?.getAttribute('data-state'),
      estimate: document.querySelector('#calc-estimate')?.textContent?.trim(),
      deposit: document.querySelector('#calc-deposit')?.textContent?.trim(),
      perPage: document.querySelector('#calc-per-page')?.textContent?.trim(),
      announcement: document.querySelector('.sr-only[aria-live]')?.textContent?.trim(),
    };
  });

  const initial = await readResult();
  // شناسهٔ گره برای اثبات عدم unmount
  await page.evaluate(() => {
    const box = document.querySelector('.calc-result');
    if (box) (window).__calcBox = box;
  });

  await page.click('button:has-text("فوری")');
  await page.waitForTimeout(2600);
  const urgent = await readResult();
  const sameNode = await page.evaluate(() => {
    const box = document.querySelector('.calc-result');
    return box === (window).__calcBox;
  });

  await page.screenshot({ path: resolve(OUT, 'calculator_1280.png'), fullPage: false });
  report.calculator = { initial, urgent, sameNode };
  await page.close();
}

/* ─── ۳) ورود تدریجی، Anchor و اجرای یک‌باره ─── */
{
  const page = await newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${BASE}/#services`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1800);

  report.anchor = await page.evaluate(() => {
    const target = document.getElementById('services');
    if (!target) return { found: false };
    const rect = target.getBoundingClientRect();
    return {
      found: true,
      inViewport: rect.top < window.innerHeight && rect.bottom > 0,
      revealed: target.dataset.revealed,
      opacity: getComputedStyle(target).opacity,
    };
  });

  report.revealOnce = await page.evaluate(async () => {
    const sections = [...document.querySelectorAll('[data-reveal]')];
    const last = sections.at(-1);
    if (!last) return { error: 'no-sections' };
    last.scrollIntoView({ behavior: 'instant', block: 'center' });
    await new Promise((resolve) => setTimeout(resolve, 900));
    const first = { revealed: last.dataset.revealed, opacity: getComputedStyle(last).opacity };
    window.scrollTo({ top: 0, behavior: 'instant' });
    await new Promise((resolve) => setTimeout(resolve, 600));
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });
    await new Promise((resolve) => setTimeout(resolve, 700));
    const second = { revealed: last.dataset.revealed, opacity: getComputedStyle(last).opacity };
    return { first, second, total: sections.length };
  });
  await page.close();
}

/* ─── ۴) بدون JavaScript ─── */
{
  const page = await newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setScriptExecutionDisabled', { value: true });
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1200);
  // بدون JS نمی‌توان evaluate کرد؛ از snapshot HTML و CSS استفاده می‌کنیم.
  const html = await page.content();
  const styles = await page.evaluate(() => {
    const sections = [...document.querySelectorAll('[data-reveal]')];
    return {
      hasRevealClass: document.documentElement.classList.contains('has-reveal'),
      sections: sections.length,
      hiddenSections: sections.filter((section) => getComputedStyle(section).opacity === '0').length,
    };
  }).catch(() => null);
  report.noJs = {
    htmlLength: html.length,
    hasRevealClassInHtml: /class="[^"]*has-reveal/.test(html),
    evaluated: styles,
  };
  await cdp.send('Emulation.setScriptExecutionDisabled', { value: false });
  await cdp.detach();
  await page.close();
}

/* ─── ۵) کاهش حرکت ─── */
{
  const page = await newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1200);
  report.reducedMotion = await page.evaluate(() => {
    const sections = [...document.querySelectorAll('[data-reveal]')];
    return {
      hidden: sections.filter((section) => getComputedStyle(section).opacity === '0').length,
      total: sections.length,
      mediaMatches: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.close();
}

console.log(JSON.stringify(report, null, 1));
process.exit(0);
