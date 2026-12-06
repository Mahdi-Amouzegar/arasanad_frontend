/**
 * فاز ۱۲٫۶۵-۲ — تأیید واقعی دو بخش تنظیمات مدیر.
 *
 * ۱. دیده‌شدن کارت‌ها و کنترل‌های درست (نه Input خام)
 * ۲. ذخیره → بارگذاری مجدد → ماندگاری
 * ۳. اثر واقعی Live روی صفحهٔ اصلی، سپس بازگشت به Demo
 * ۴. کنترل دسترسی: نشست مشتری نباید تنظیمات را بخواند یا بنویسد
 *
 * ⚠️ حالت Live فقط برای چند ثانیه فعال می‌شود و سپس به Demo برمی‌گردد.
 */
import { connect, sleep } from './cdp.mjs';

const BASE = 'https://arasanad.ir';

/** انتظار تا رندر شدن کنترل‌های تنظیمات (Polling صریح، نه اتکا به یک مکث). */
async function waitForControls(cdp, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ready = await cdp.evaluate(`Boolean(
      document.querySelector('[aria-labelledby="hero-mode-label"] button')
      && [...document.querySelectorAll('select')].some((s) => [...s.options].some((o) => o.value === 'Word'))
    )`).catch(() => false);
    if (ready) return true;
    await sleep(300);
  }
  return false;
}

const out = {};

/* ─── ۱) نمای تنظیمات در نشست مدیر ─── */
const admin = await connect(9222, { urlIncludes: 'arasanad.ir' });
await admin.bringToFront();
await admin.navigate(`${BASE}/admin/settings/`);
await waitForControls(admin);

out.form = await admin.evaluate(`(() => {
  const cards = [...document.querySelectorAll('.card')].map((c) => ({
    title: c.querySelector('.card__title, .card__head, h2, h3')?.textContent?.trim()?.slice(0, 50) ?? null,
  }));
  const text = document.body.innerText;
  const select = [...document.querySelectorAll('select')].find((s) =>
    [...s.options].some((o) => ['Word', 'PDF'].includes(o.value)));
  const modeButtons = [...document.querySelectorAll('[aria-labelledby="hero-mode-label"] button')]
    .map((b) => ({ label: b.textContent.trim(), pressed: b.getAttribute('aria-pressed') }));
  const pause = document.querySelector('.adm-check input[type=checkbox]');
  return {
    cardTitles: cards.map((c) => c.title).filter(Boolean),
    hasFormatCard: text.includes('فرمت پیش‌فرض خروجی سفارش'),
    formatOptions: select ? [...select.options].map((o) => o.value) : null,
    formatValue: select ? select.value : null,
    hasHeroCard: text.includes('نمایش سفارش‌ها در صفحهٔ اصلی'),
    modeButtons,
    pausePresent: Boolean(pause),
    pauseChecked: pause ? pause.checked : null,
    rawKeyVisible: text.includes('site.heroMode') || text.includes('order.defaultOutputFormat'),
  };
})()`);

/* ─── ۲) تغییر به Live و ذخیره ─── */
out.toLive = await admin.evaluate(`(async () => {
  const live = [...document.querySelectorAll('[aria-labelledby="hero-mode-label"] button')]
    .find((b) => b.textContent.includes('واقعی'));
  live.click();
  await new Promise((r) => setTimeout(r, 200));
  const pressed = live.getAttribute('aria-pressed');
  // ⚠️ اولین <form> صفحه مربوط به سیاست اصلاح است؛ دکمه را سراسری پیدا می‌کنیم.
  const submit = [...document.querySelectorAll('button')]
    .find((b) => b.textContent.trim() === 'ذخیره تنظیمات');
  submit.click();
  await new Promise((r) => setTimeout(r, 2500));
  return { pressed, toast: document.body.innerText.includes('ذخیره') };
})()`);

/* ─── ۳) ماندگاری پس از بارگذاری مجدد ─── */
await admin.navigate(`${BASE}/admin/settings/`);
await waitForControls(admin);
out.afterReload = await admin.evaluate(`(() => {
  const buttons = [...document.querySelectorAll('[aria-labelledby="hero-mode-label"] button')]
    .map((b) => ({ label: b.textContent.trim(), pressed: b.getAttribute('aria-pressed') }));
  return { buttons, apiMode: null };
})()`);
out.apiMode = await admin.evaluate(`(async () => {
  const r = await fetch('https://api.arasanad.ir/api/v1/site/hero-orders').then((x) => x.json());
  return { mode: r.data.mode, orders: r.data.orders.length };
})()`);

/* ─── ۴) اثر روی صفحهٔ اصلی ─── */
await admin.navigate(`${BASE}/`);
await sleep(3200);
out.homeLive = await admin.evaluate(`(() => {
  const rows = [...document.querySelectorAll('.hero-mock__row:not(.hero-mock__row--skeleton)')];
  return {
    liveBadge: Boolean(document.querySelector('.hero-mock__live')),
    rows: rows.length,
    titles: rows.map((r) => r.querySelector('strong')?.textContent?.trim()).slice(0, 5),
    statuses: rows.map((r) => r.querySelector('.badge')?.textContent?.trim()).slice(0, 5),
    leaksInternalId: /[0-9a-f]{8}-[0-9a-f]{4}-/.test(document.querySelector('.hero-mock')?.innerHTML ?? ''),
  };
})()`);

/* ─── ۵) بازگشت به Demo (پیش‌فرض امن) ─── */
await admin.navigate(`${BASE}/admin/settings/`);
await waitForControls(admin);
out.backToDemo = await admin.evaluate(`(async () => {
  const demo = [...document.querySelectorAll('[aria-labelledby="hero-mode-label"] button')]
    .find((b) => b.textContent.includes('نمایشی'));
  demo.click();
  await new Promise((r) => setTimeout(r, 200));
  [...document.querySelectorAll('button')]
    .find((b) => b.textContent.trim() === 'ذخیره تنظیمات').click();
  await new Promise((r) => setTimeout(r, 2500));
  return { pressed: demo.getAttribute('aria-pressed') };
})()`);
await admin.navigate(`${BASE}/admin/settings/`);
await waitForControls(admin);
out.finalMode = await admin.evaluate(`(async () => {
  const r = await fetch('https://api.arasanad.ir/api/v1/site/hero-orders').then((x) => x.json());
  return r.data.mode;
})()`);

/* ─── ۶) کنترل دسترسی با نشست مشتری ─── */
const customer = await connect(9224, { urlIncludes: 'arasanad.ir' });
await customer.bringToFront();
await sleep(400);
out.customerAccess = await customer.evaluate(`(async () => {
  const token = localStorage.getItem('arasanad_token');
  const call = async (method, body) => {
    const res = await fetch('https://api.arasanad.ir/api/v1/admin/settings', {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return res.status;
  };
  return { get: await call('GET'), patch: await call('PATCH', { settings: { 'site.heroMode': 'live' } }) };
})()`);
out.customerPage = await (async () => {
  await customer.navigate(`${BASE}/admin/settings/`);
  await sleep(2200);
  return customer.evaluate(`(() => ({
    hasFormatCard: document.body.innerText.includes('فرمت پیش‌فرض خروجی سفارش'),
    hasHeroCard: document.body.innerText.includes('نمایش سفارش‌ها در صفحهٔ اصلی'),
    url: location.pathname,
  }))()`);
})();

console.log(JSON.stringify(out, null, 1));
await admin.close();
await customer.close();
process.exit(0);
