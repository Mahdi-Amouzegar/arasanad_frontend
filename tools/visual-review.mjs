/**
 * بازبینی بصری پس از انتشار — فاز ۱۲٫۶۴ / ۵۵٫۴
 *
 * روی نشست واقعی مدیر (CDP 9222) اجرا می‌شود و تصاویر را در
 * docs/ui-ux-review/screenshots/after/ می‌نویسد.
 *
 * ⚠️ مرورگر را نمی‌بندد و پروفایل را تغییر نمی‌دهد؛ فقط Tab تازه باز می‌کند.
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
const VIEWPORTS = [
  { w: 1440, h: 900 },
  { w: 1280, h: 800 },
  { w: 1024, h: 768 },
  { w: 768, h: 1024 },
  { w: 390, h: 844 },
];

const browser = await chromium.connectOverCDP('http://127.0.0.1:9222', { timeout: 120000 });
const context = browser.contexts()[0];

const report = [];

async function openPage(url) {
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  return page;
}

async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(900);
}

// ─── ۱) داشبورد پنل در پنج عرض ───
for (const vp of VIEWPORTS) {
  const page = await openPage(`${BASE}/panel/`);
  await page.setViewportSize({ width: vp.w, height: vp.h });
  await settle(page);

  const info = await page.evaluate(() => {
    const identity = document.querySelector('.topbar__identity');
    const trigger = document.querySelector('.account-menu__trigger');
    const doc = document.documentElement;
    return {
      identity: Boolean(identity),
      trigger: Boolean(trigger),
      triggerLabel: trigger?.getAttribute('aria-label') || null,
      overflowX: doc.scrollWidth > doc.clientWidth + 1 ? doc.scrollWidth - doc.clientWidth : 0,
      loggedIn: !document.querySelector('form[action*="login"]'),
    };
  });

  await page.screenshot({
    path: resolve(OUT, `panel-dashboard_${vp.w}.png`),
    fullPage: false,
  });

  report.push({ shot: `panel-dashboard_${vp.w}.png`, ...info });

  if (vp.w === 1440 || vp.w === 390) {
    const trigger = page.locator('.account-menu__trigger');
    if (await trigger.count()) {
      await trigger.first().click();
      await page.waitForTimeout(420);
      const menu = await page.evaluate(() => {
        const panel = document.querySelector('.account-menu__panel');
        const items = panel ? [...panel.querySelectorAll('.account-menu__item')].map((n) => n.textContent?.trim()) : [];
        return {
          open: Boolean(panel),
          items,
          hasSignOut: items.some((t) => t?.includes('خروج از حساب')),
          role: panel?.getAttribute('role') || null,
        };
      });
      await page.screenshot({ path: resolve(OUT, `account-menu_${vp.w}.png`), fullPage: false });
      report.push({ shot: `account-menu_${vp.w}.png`, ...menu });
      await page.keyboard.press('Escape');
    }
  }

  await page.close();
}

// ─── ۲) تب پرداخت سفارش جاری ───
for (const vp of VIEWPORTS.filter((v) => v.w === 1440 || v.w === 390)) {
  const page = await openPage(`${BASE}/panel/pay/`);
  await page.setViewportSize({ width: vp.w, height: vp.h });
  await settle(page);

  // تب «پرداخت سفارش جاری»: کارت دوم، نه شارژ کیف پول.
  const orderCard = page.locator('.pay-card').nth(1);
  if (await orderCard.count()) {
    await orderCard.click();
    await page.waitForTimeout(2200);
  }

  const info = await page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      name: i.getAttribute('name'),
      id: i.id || null,
      label: i.closest('label')?.textContent?.trim().slice(0, 60) || null,
      inputMode: i.getAttribute('inputmode'),
      value: i.value,
    }));
    const cash = document.querySelector('#pay-cash');
    const wallet = document.querySelector('#pay-wallet');
    return {
      hasCash: Boolean(cash),
      hasWallet: Boolean(wallet),
      inputs: inputs.slice(0, 12),
      bodyText: document.body.innerText.slice(0, 400),
    };
  });

  await page.screenshot({ path: resolve(OUT, `pay-current_${vp.w}.png`), fullPage: true });
  report.push({ shot: `pay-current_${vp.w}.png`, ...info });
  await page.close();
}

// ─── ۳) منوی همبرگری سایت عمومی ───
{
  const page = await openPage(`${BASE}/`);
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page);

  const burger = page.locator('.hamburger');
  const closed = await page.evaluate(() => {
    const b = document.querySelector('.hamburger');
    return { expanded: b?.getAttribute('aria-expanded'), lines: b?.querySelectorAll('.hamburger__line').length };
  });
  await page.screenshot({ path: resolve(OUT, `home-hamburger-closed_390.png`), fullPage: false });

  if (await burger.count()) {
    await burger.first().click();
    await page.waitForTimeout(520);
    const opened = await page.evaluate(() => {
      const b = document.querySelector('.hamburger');
      const drawer = document.querySelector('.public-drawer');
      return {
        expanded: b?.getAttribute('aria-expanded'),
        drawerState: drawer?.getAttribute('data-state'),
        drawerVisible: drawer ? getComputedStyle(drawer).visibility : null,
        bodyOverflow: getComputedStyle(document.body).overflow,
      };
    });
    await page.screenshot({ path: resolve(OUT, `home-drawer-open_390.png`), fullPage: false });
    report.push({ shot: 'home-drawer-open_390.png', closed, ...opened });

    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const afterEsc = await page.evaluate(() => ({
      expanded: document.querySelector('.hamburger')?.getAttribute('aria-expanded'),
      drawerState: document.querySelector('.public-drawer')?.getAttribute('data-state') ?? 'unmounted',
    }));
    report.push({ shot: 'home-drawer-escape_390', ...afterEsc });
  }

  await page.close();
}

console.log(JSON.stringify(report, null, 1));
process.exit(0);
