/** UAT مرورگری محدود بستهٔ ۴؛ فقط Localhost و D1 شبیه‌سازی‌شده. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHOTS = join(ROOT, 'docs/ui-ux-review/shots');
mkdirSync(SHOTS, { recursive: true });
const tokens = JSON.parse(readFileSync('C:/Users/any/AppData/Local/Temp/arasanad-uat-tokens.json', 'utf8'));
const evidence = [];
const record = (item) => {
  evidence.push({ ...item, at: new Date().toISOString() });
  writeFileSync(join(SHOTS, 'phase-12-66-design-uat.json'), JSON.stringify(evidence, null, 2));
};

async function newTab(port, token) {
  const response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
  const target = await response.json();
  const tab = await connect(port, { urlIncludes: target.url });
  await tab.bringToFront();
  // توکن باید در اوریجین واقعی ذخیره شود؛ تزریق در about:blank بی‌اثر است.
  await tab.navigate('http://localhost:3000/');
  await tab.evaluate(`localStorage.setItem('arasanad_token', ${JSON.stringify(token)})`);
  return tab;
}

async function waitFor(tab, expression, label, attempts = 60) {
  for (let i = 0; i < attempts; i += 1) {
    const value = await tab.evaluate(expression).catch(() => false);
    if (value) return value;
    await sleep(250);
  }
  throw new Error(`UAT timeout: ${label}`);
}

async function setSelect(tab, label, value) {
  await tab.evaluate(`(() => {
    const field = [...document.querySelectorAll('label.adm-field')].find((el) => el.textContent.includes(${JSON.stringify(label)}));
    const select = field?.querySelector('select');
    if (!select) throw new Error('select not found: ${label}');
    select.value = ${JSON.stringify(value)};
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
}

async function clickText(tab, text) {
  await tab.evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((el) => el.textContent.trim() === ${JSON.stringify(text)} && !el.disabled);
    if (!button) throw new Error('button not found: ${text}');
    button.click(); return true;
  })()`);
}

async function viewport(tab, width, height) {
  await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await sleep(200);
}

async function apiGet(tab, path) {
  return tab.evaluate(`fetch(${JSON.stringify(`http://127.0.0.1:8787/api/v1${path}`)}, { headers: { Authorization: 'Bearer ' + localStorage.getItem('arasanad_token') } }).then(async (r) => ({ status: r.status, body: await r.json() }))`);
}

const admin = await newTab(9222, tokens.admin);
try {
  await admin.navigate('http://localhost:3000/admin/settings/');
  const ready = await admin.waitReady();
  if (!ready) throw new Error('admin tab not ready');
  await waitFor(admin, `document.body.innerText.includes('پیش‌فرض طراحی سفارش')`, 'admin design card');
  const initial = await admin.evaluate(`({
    headings: [...document.querySelectorAll('.card__title, h2, h3')].map((el) => el.textContent.trim()).filter(Boolean),
    presetOptions: [...document.querySelectorAll('label.adm-field')].find((el) => el.textContent.includes('الگوی پیش‌فرض سامانه'))?.querySelector('select')?.textContent,
    width: innerWidth,
    overflow: document.documentElement.scrollWidth > innerWidth,
  })`);
  record({ role: 'admin', port: 9222, path: '/admin/settings/', width: initial.width, test: 'design-management-card', result: initial.overflow ? 'FAIL' : 'PASS', dom: initial });
  await viewport(admin, 1440, 1000);
  await admin.screenshot(join(SHOTS, 'phase-12-66-design-admin-1440.png'));

  await setSelect(admin, 'حالت طراحی', 'standard');
  await setSelect(admin, 'الگوی پیش‌فرض سامانه', 'pnu');
  await clickText(admin, 'ذخیره پیش‌فرض طراحی');
  await waitFor(admin, `document.body.innerText.includes('پیش‌فرض طراحی ذخیره شد')`, 'save defaults toast');
  const config = await apiGet(admin, '/site/config');
  record({ role: 'admin', port: 9222, path: '/admin/settings/', width: 1440, test: 'save-default-design', result: config.body.data?.designDefaults?.presetId === 'pnu' ? 'PASS' : 'FAIL', api: { status: config.status, presetId: config.body.data?.designDefaults?.presetId, mode: config.body.data?.designDefaults?.mode } });

  await clickText(admin, 'ویرایش');
  await waitFor(admin, `document.body.innerText.includes('بازگردانی به پیش‌فرض')`, 'preset editor');
  const fieldsAndNames = await admin.evaluate(`({
    fields: [...document.querySelectorAll('label.adm-field span')].map((el) => el.textContent.trim()),
    faNames: [...document.querySelectorAll('option')].map((el) => el.textContent.trim()),
  })`);
  const fields = fieldsAndNames.fields;
  const required = ['فونت فارسی', 'فونت لاتین', 'اندازه متن', 'فاصله خطوط', 'اندازه کاغذ', 'حاشیه بالا (cm)', 'حاشیه پایین (cm)', 'حاشیه چپ (cm)', 'حاشیه راست (cm)', 'تورفتگی (cm)'];
  record({ role: 'admin', port: 9222, path: '/admin/settings/', width: 1440, test: 'real-spec-fields-and-fa-name', result: required.every((label) => fields.includes(label)) && fieldsAndNames.faNames.includes('دانشگاه آزاد') ? 'PASS' : 'FAIL', fields, faNames: fieldsAndNames.faNames.filter((name) => name.includes('آزاد')) });
  await admin.screenshot(join(SHOTS, 'phase-12-66-design-admin-editor-1440.png'));

  await viewport(admin, 390, 844);
  const mobile = await admin.evaluate(`(() => {
    const card = [...document.querySelectorAll('.card')].find((el) => el.innerText.includes('طراحی سفارش'));
    return {
      width: innerWidth,
      cardOverflow: card ? card.scrollWidth > card.clientWidth + 2 : true,
      cardRight: card ? Math.round(card.getBoundingClientRect().right) : null,
      pageOverflow: document.documentElement.scrollWidth > innerWidth,
      rtl: getComputedStyle(document.documentElement).direction === 'rtl',
    };
  })()`);
  record({ role: 'admin', port: 9222, path: '/admin/settings/', width: 390, test: 'rtl-mobile', result: !mobile.cardOverflow && mobile.cardRight <= 390 && mobile.rtl ? 'PASS' : 'FAIL', dom: mobile, note: mobile.pageOverflow ? 'اسکرول افقی کلی صفحهٔ تنظیمات در نسخهٔ فعلی وجود دارد و مربوط به کارت طراحی نیست' : null });
  await admin.screenshot(join(SHOTS, 'phase-12-66-design-admin-editor-390.png'));
} finally {
  await admin.close();
}

const customer = await newTab(9224, tokens.customer);
try {
  await customer.navigate('http://localhost:3000/panel/projects/new/');
  const ready = await customer.waitReady();
  if (!ready) throw new Error('customer tab not ready');
  await waitFor(customer, `document.querySelector('#prj-design-mode')?.value === 'standard'`, 'customer design defaults');
  const form = await customer.evaluate(`({
    mode: document.querySelector('#prj-design-mode')?.value,
    preset: document.querySelector('#prj-preset')?.value,
    presetText: document.querySelector('#prj-preset')?.selectedOptions[0]?.textContent.trim(),
    font: document.querySelector('#prj-font')?.value,
    bodySize: document.querySelector('#prj-size')?.value,
    width: innerWidth,
    overflow: document.documentElement.scrollWidth > innerWidth,
  })`);
  record({ role: 'customer', port: 9224, path: '/panel/projects/new/', width: form.width, test: 'customer-default-design', result: form.preset === 'pnu' && form.presetText === 'پیام نور' && form.bodySize === '14' && !form.overflow ? 'PASS' : 'FAIL', dom: form });
  await viewport(customer, 1440, 1000);
  await customer.screenshot(join(SHOTS, 'phase-12-66-design-customer-1440.png'));
  await viewport(customer, 390, 844);
  const mobile = await customer.evaluate(`({ width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth })`);
  record({ role: 'customer', port: 9224, path: '/panel/projects/new/', width: 390, test: 'customer-mobile', result: !mobile.overflow ? 'PASS' : 'FAIL', dom: mobile });
  await customer.screenshot(join(SHOTS, 'phase-12-66-design-customer-390.png'));

  await customer.evaluate(`document.querySelector('button[aria-label="ثبت تیزپا"]')?.click()`);
  await waitFor(customer, `document.querySelector('.tizpa-design-default')?.textContent.includes('پیام نور')`, 'tizpa design summary');
  const tizpa = await customer.evaluate(`({ text: document.querySelector('.tizpa-design-default')?.textContent.trim(), width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth })`);
  record({ role: 'customer', port: 9224, path: '/panel/projects/new/', width: tizpa.width, test: 'tizpa-default-design', result: tizpa.text.includes('پیام نور') && !tizpa.overflow ? 'PASS' : 'FAIL', dom: tizpa });
  await customer.screenshot(join(SHOTS, 'phase-12-66-design-tizpa-390.png'));

  await customer.navigate('http://localhost:3000/admin/settings/');
  await waitFor(customer, `document.body.innerText.includes('فقط برای مدیر سامانه')`, 'customer admin denial');
  const denied = await customer.evaluate(`({ denied: document.body.innerText.includes('فقط برای مدیر سامانه'), hasDesignCard: document.body.innerText.includes('پیش‌فرض طراحی سفارش') })`);
  record({ role: 'customer', port: 9224, path: '/admin/settings/', width: 390, test: 'customer-admin-denied', result: denied.denied && !denied.hasDesignCard ? 'PASS' : 'FAIL', dom: denied });
  await customer.screenshot(join(SHOTS, 'phase-12-66-design-customer-denied-390.png'));
} finally {
  await customer.close();
}

console.log(JSON.stringify({ tests: evidence.length, passed: evidence.filter((item) => item.result === 'PASS').length, failed: evidence.filter((item) => item.result === 'FAIL').length }));
