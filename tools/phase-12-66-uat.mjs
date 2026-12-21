/**
 * فاز ۱۲٫۶۶ — بستهٔ ۱: UAT واقعی مرورگر برای اصلاحات محتوا/نمایش.
 *
 * قواعد مالک: پیش از هر تعامل، Tab در Foreground قرار می‌گیرد، آمادهبودن واقعی
 * پنجره (readyState + visibility + ضربان rAF) سنجیده می‌شود، سپس عنصر هدف
 * منتظر می‌ماند. تست‌ها ترتیبی و با فاصله اجرا می‌شوند؛ هیچ Buildای هم‌زمان نیست.
 * نشست‌ها و پروفایل‌ها Reset نمی‌شوند.
 */

import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'docs', 'ui-ux-review', 'shots');
const BASE = 'https://arasanad.ir';
const results = [];
const c = await connect(9222, { fallbackToFirst: true });

async function ready(label) {
  await c.bringToFront();
  const state = await c.waitReady({ attempts: 40 });
  if (!state) throw new Error(`${label}: browser did not become responsive`);
  await sleep(400);
  return state;
}

async function waitFor(expression, label, attempts = 30) {
  for (let i = 0; i < attempts; i += 1) {
    const ok = await c.evaluate(expression, { timeoutMs: 8000 }).catch(() => false);
    if (ok) return true;
    await sleep(350);
  }
  throw new Error(`${label}: target element never became available`);
}

async function setViewport(width, height) {
  await c.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: width < 600,
  });
  await sleep(500);
}

async function open(url, waitExpression, label) {
  await c.navigate(url);
  const state = await ready(label);
  if (waitExpression) await waitFor(waitExpression, label);
  return state;
}

async function step(name, fn) {
  try {
    const data = await fn();
    results.push({ name, ok: true, ...data });
    console.log(`PASS ${name}`, JSON.stringify(data));
  } catch (error) {
    results.push({ name, ok: false, error: String(error.message ?? error).slice(0, 300) });
    console.log(`FAIL ${name}`, String(error.message ?? error).slice(0, 300));
  }
}

const typeiranCard = `(() => {
  const cards = [...document.querySelectorAll('.channel-card')];
  const card = cards.find((node) => (node.innerText || '').includes('تایپیران'));
  if (!card) return false;
  const link = card.querySelector('a');
  return Boolean(link && link.textContent.trim() === 'ورود به پنل');
})()`;

try {
  await ready('initial');

  await step('contact-1440', async () => {
    await setViewport(1440, 900);
    await open(`${BASE}/contact/`, typeiranCard, 'contact-1440');
    const data = await c.evaluate(`(() => {
      const cards = [...document.querySelectorAll('.channel-card')];
      const card = cards.find((node) => (node.innerText || '').includes('تایپیران'));
      const link = card?.querySelector('a') ?? null;
      const footer = [...document.querySelectorAll('.public-footer__list li')]
        .find((li) => (li.innerText || '').includes('تایپیران'));
      const footerLink = footer?.querySelector('a') ?? null;
      const body = document.body.innerText;
      return {
        cardLabel: card?.querySelector('.channel-card__label')?.textContent?.trim() ?? null,
        cardLinkText: link?.textContent?.trim() ?? null,
        cardHref: link?.getAttribute('href') ?? null,
        cardTarget: link?.getAttribute('target') ?? null,
        cardRel: link?.getAttribute('rel') ?? null,
        footerText: footer?.innerText?.trim() ?? null,
        footerLinkText: footerLink?.textContent?.trim() ?? null,
        footerHref: footerLink?.getAttribute('href') ?? null,
        footerRel: footerLink?.getAttribute('rel') ?? null,
        legacyLabelVisible: body.includes('لینک تایپیران'),
        rawUrlVisible: body.includes('https://typeiran.com/user/18673'),
        overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        readyState: document.readyState,
        visibility: document.visibilityState,
      };
    })()`);
    await c.screenshot(path.join(SHOTS, 'typeiran_contact_after_1440.png'));
    if (data.cardLinkText !== 'ورود به پنل' || data.cardHref !== 'https://typeiran.com/user/18673') {
      throw new Error(`contact card link mismatch: ${JSON.stringify(data)}`);
    }
    if (data.cardTarget !== '_blank' || !String(data.cardRel).includes('noopener')) {
      throw new Error(`external link is not safe: ${JSON.stringify(data)}`);
    }
    if (data.legacyLabelVisible || data.rawUrlVisible) throw new Error('legacy TypeIran text still visible');
    if (data.footerLinkText !== 'ورود به پنل' || data.footerText?.includes('http')) {
      throw new Error(`footer link mismatch: ${JSON.stringify(data)}`);
    }
    if (data.overflowPx > 1) throw new Error(`horizontal overflow ${data.overflowPx}px`);
    return data;
  });

  await step('pricing-1440', async () => {
    await setViewport(1440, 900);
    await open(`${BASE}/pricing/`, `Boolean(document.querySelector('.pricing-matrix'))`, 'pricing-1440');
    const data = await c.evaluate(`(() => ({
      tableVisible: getComputedStyle(document.querySelector('.pricing-matrix__table')).display !== 'none',
      mobileVisible: getComputedStyle(document.querySelector('.pricing-matrix__mobile')).display !== 'none',
      languages: [...document.querySelectorAll('.pricing-matrix__lang')].length,
      columns: document.querySelectorAll('.pricing-matrix__table thead th').length,
      overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    }))()`);
    await c.screenshot(path.join(SHOTS, 'pricing_after_1440.png'));
    if (!data.tableVisible || data.mobileVisible || data.columns < 2) {
      throw new Error(`desktop matrix missing: ${JSON.stringify(data)}`);
    }
    if (data.overflowPx > 1) throw new Error(`horizontal overflow ${data.overflowPx}px`);
    return data;
  });

  await step('pricing-390', async () => {
    await setViewport(390, 844);
    await open(`${BASE}/pricing/`, `Boolean(document.querySelector('.pricing-matrix__mobile'))`, 'pricing-390');
    const data = await c.evaluate(`(() => ({
      tableVisible: getComputedStyle(document.querySelector('.pricing-matrix__table')).display !== 'none',
      mobileVisible: getComputedStyle(document.querySelector('.pricing-matrix__mobile')).display !== 'none',
      languages: [...document.querySelectorAll('.pricing-matrix__lang')].length,
      rows: document.querySelectorAll('.pricing-matrix__list li').length,
      overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    }))()`);
    await c.screenshot(path.join(SHOTS, 'pricing_after_390.png'));
    if (data.tableVisible || !data.mobileVisible || data.languages < 1) {
      throw new Error(`mobile rate sheet missing: ${JSON.stringify(data)}`);
    }
    if (data.overflowPx > 1) throw new Error(`horizontal overflow ${data.overflowPx}px`);
    return data;
  });

  await step('contact-390', async () => {
    await setViewport(390, 844);
    await open(`${BASE}/contact/`, typeiranCard, 'contact-390');
    const data = await c.evaluate(`(() => ({
      linkText: [...document.querySelectorAll('.channel-card a')]
        .map((a) => a.textContent.trim()).find((t) => t === 'ورود به پنل') ?? null,
      overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    }))()`);
    await c.screenshot(path.join(SHOTS, 'typeiran_contact_after_390.png'));
    if (data.linkText !== 'ورود به پنل' || data.overflowPx > 1) {
      throw new Error(`mobile contact failed: ${JSON.stringify(data)}`);
    }
    return data;
  });

  await step('home-footer-1440', async () => {
    await setViewport(1440, 900);
    await open(`${BASE}/`, `Boolean(document.querySelector('.public-footer__list'))`, 'home-footer');
    const data = await c.evaluate(`(() => {
      const li = [...document.querySelectorAll('.public-footer__list li')]
        .find((node) => (node.innerText || '').includes('تایپیران'));
      const a = li?.querySelector('a') ?? null;
      return {
        text: li?.innerText?.trim() ?? null,
        linkText: a?.textContent?.trim() ?? null,
        href: a?.getAttribute('href') ?? null,
        target: a?.getAttribute('target') ?? null,
        rel: a?.getAttribute('rel') ?? null,
        legacyVisible: document.body.innerText.includes('لینک تایپیران'),
        rawUrlVisible: document.body.innerText.includes('https://typeiran.com/user/18673'),
      };
    })()`);
    await c.screenshot(path.join(SHOTS, 'typeiran_footer_after_1440.png'));
    if (data.linkText !== 'ورود به پنل' || data.target !== '_blank' || !String(data.rel).includes('noopener')) {
      throw new Error(`footer link failed: ${JSON.stringify(data)}`);
    }
    if (data.legacyVisible || data.rawUrlVisible) throw new Error('legacy text visible in home footer');
    return data;
  });

  await step('admin-order-detail-file-size', async () => {
    await setViewport(1440, 900);
    await open(`${BASE}/admin/projects/`, `document.querySelectorAll('a[href*="projects/detail"]').length > 0`, 'admin-projects');
    const href = await c.evaluate(`(() => {
      const a = [...document.querySelectorAll('a[href*="projects/detail"]')][0];
      return a ? a.getAttribute('href') : null;
    })()`);
    if (!href) return { skipped: true, reason: 'no project link available in this session' };
    const url = href.startsWith('http') ? href : `${BASE}${href}`;
    await open(url, `document.querySelectorAll('.fm-item--uploaded').length > 0`, 'admin-project-detail');
    const data = await c.evaluate(`(() => {
      const rows = [...document.querySelectorAll('.fm-item--uploaded')];
      const first = rows[0];
      first?.scrollIntoView({ block: 'center', behavior: 'instant' });
      const meta = first?.querySelector('.fm-item__meta') ?? null;
      const sizeTexts = meta ? [...meta.querySelectorAll('*')]
        .filter((node) => node.children.length === 0 && /بایت|کیلوبایت|مگابایت/.test(node.textContent || ''))
        .map((node) => node.textContent.trim()) : [];
      return {
        rows: rows.length,
        sizeOccurrences: sizeTexts.length,
        sizeTexts,
        hasCode: Boolean(meta?.querySelector('.prj-code--copy')),
        hasUploader: Boolean(meta?.querySelector('.fm-uploader__name')),
        hasDate: Boolean(meta?.querySelector('time') || meta?.textContent?.match(/[۰-۹]/)),
      };
    })()`);
    await sleep(600);
    await c.screenshot(path.join(SHOTS, 'order_detail_filesize_after_1440.png'));
    if (data.rows === 0) return { skipped: true, reason: 'no attached-file row in the first project' };
    if (data.sizeOccurrences !== 1) throw new Error(`file size shown ${data.sizeOccurrences} times`);
    if (!data.hasCode || !data.hasUploader || !data.hasDate) {
      throw new Error(`code/date/uploader was lost: ${JSON.stringify(data)}`);
    }
    return data;
  });
} finally {
  await c.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  writeFileSync(path.join(SHOTS, 'phase-12-66-uat.json'), JSON.stringify({
    date: new Date().toISOString(), base: BASE, session: 'CDP 9222 (admin)', results,
  }, null, 2));
  await c.close();
  console.log('SUMMARY', JSON.stringify({ total: results.length, passed: results.filter((r) => r.ok).length }));
  process.exit(0);
}
