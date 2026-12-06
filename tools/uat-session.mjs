/**
 * ابزار مشترک نشست UAT — فاز ۱۲٫۶۵ (بخش چهارم دستور).
 *
 * ⚠️ محدودیت محیط: `Add-Type` و COM (`WScript.Shell`) توسط سندباکس مسدود
 *    شده‌اند، بنابراین فعال‌سازی پنجره با Windows API ممکن نیست. روش معادل و
 *    مطمئن استفاده می‌شود:
 *      ۱. `Page.bringToFront` در CDP (همان کاری که کلیک روی Tab می‌کند)
 *      ۲. انتظار تا `document.visibilityState === 'visible'`
 *      ۳. سنجش ضربان رندرکننده با requestAnimationFrame (۳ فریم در ۲ ثانیه)
 *    اگر این سه شرط برقرار نشود، مرورگر «پاسخ‌گو» تلقی نمی‌شود و هیچ دستور
 *    تعاملی اجرا نمی‌شود.
 *
 * ⚠️ این ابزار مرورگر را نمی‌بندد، Profile را تغییر نمی‌دهد و Session را
 *    بازنشانی نمی‌کند؛ فقط اتصال CDP را باز می‌کند.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(
  'C:/Users/any/.workbuddy-ai/binaries/node/versions/22.22.2-6/node_modules/@playwright/cli/node_modules/playwright-core',
);

export const PORTS = { admin: 9222, customer: 9224 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * اتصال و آماده‌سازی یک نشست.
 * @param {number} port
 * @param {{ urlIncludes?: string, createIfMissing?: string }} options
 */
export async function openSession(port, options = {}) {
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 60000 });
  const context = browser.contexts()[0];
  if (!context) throw new Error(`no context on ${port}`);

  const pages = context.pages();
  let page = options.urlIncludes
    ? pages.find((p) => p.url().includes(options.urlIncludes))
    : pages.find((p) => p.url().startsWith('https://arasanad.ir'));

  if (!page && options.createIfMissing) {
    page = await context.newPage();
    await page.goto(options.createIfMissing, { waitUntil: 'domcontentloaded', timeout: 60000 });
  }
  if (!page) throw new Error(`no usable page on ${port}`);

  const cdp = await context.newCDPSession(page);

  // ۱) فعال‌سازی واقعی Tab در مرورگر
  await cdp.send('Page.bringToFront').catch(() => {});
  await page.bringToFront().catch(() => {});

  // ۲) انتظار برای visible شدن
  let visible = false;
  for (let attempt = 0; attempt < 25; attempt += 1) {
    visible = await page.evaluate(() => document.visibilityState === 'visible').catch(() => false);
    if (visible) break;
    await sleep(200);
  }

  // ۳) ضربان رندرکننده — سه فریم واقعی
  const heartbeat = await page.evaluate(() => new Promise((resolve) => {
    const frames = [];
    let done = false;
    const start = performance.now();
    const tick = (now) => {
      frames.push(now);
      if (frames.length >= 3) {
        done = true;
        resolve({ ok: true, frames: frames.length, spanMs: Math.round(now - start) });
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(() => { if (!done) resolve({ ok: false, frames: frames.length, spanMs: -1 }); }, 2000);
  })).catch(() => ({ ok: false, frames: 0, spanMs: -1 }));

  const readyState = await page.evaluate(() => document.readyState).catch(() => 'unknown');

  return {
    browser,
    context,
    page,
    cdp,
    port,
    diagnostics: {
      port,
      visible,
      readyState,
      heartbeat,
      url: page.url(),
    },
    /** بستن فقط اتصال CDP؛ مرورگر و Profile دست‌نخورده می‌مانند. */
    async detach() {
      await cdp.detach().catch(() => {});
      await browser.close().catch(() => {});
    },
  };
}

/** انتظار برای یک انتخابگر با Polling صریح (بدون اتکا به خودکار Playwright). */
export async function waitForSelector(page, selector, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const count = await page.locator(selector).count().catch(() => 0);
    if (count > 0) return true;
    await sleep(250);
  }
  return false;
}

/** مکث کوتاه بین مجموعه‌عملیات سنگین. */
export { sleep };
