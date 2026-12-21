/**
 * UAT مرورگری واقعی B7 روی پشتهٔ محلی ایزوله (بدون Production).
 *
 * ⚠️ فقط localhost:8787 (Worker محلی + SQLite محلی) و localhost:3000 (Frontend
 *    محلی) را هدف می‌گیرد. نشست‌های CDP 9222/9224 حفظ می‌شوند؛ فقط آدرس تبها
 *    تغییر می‌کند و در پایان به آدرس قبلی برگردانده می‌شود. هیچ توکن/Cookie در
 *    خروجی چاپ نمی‌شود.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { connect, sleep } from './cdp.mjs';

const BE = 'E:/programming-projects/React/arasanad/arasanad_backend';
const API = 'http://127.0.0.1:8787/api/v1';
const WEB = 'http://127.0.0.1:3000';
const SHOTS = 'docs/ui-ux-review/screenshots/phase-12.66-b7-uat-2026-12-19';
mkdirSync(SHOTS, { recursive: true });

function freshCodes() {
  const out = execFileSync(process.execPath, [
    '--import', './tests/support/cloudflare-loader.mjs', 'tools/uat/local-stack.mjs', 'codes',
  ], { cwd: BE, encoding: 'utf8' });
  const admin = out.match(/مدیر:\s+(\S+)/)?.[1];
  const customer = out.match(/مشتری:\s+(\S+)/)?.[1];
  if (!admin || !customer) throw new Error('نمی‌توان کدهای آزمون محلی را خواند');
  return { admin, customer };
}

async function login(code, label) {
  const res = await fetch(`${API}/auth/otp`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, deviceId: `b7-uat-${label}`, deviceName: `UAT ${label}` }),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`ورود ${label} ناموفق بود`);
  return { token: json.data.token, user: json.data.user };
}

async function api(token, path, method = 'GET', body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, data: json.data ?? json };
}

const evidence = { date: new Date().toISOString(), stack: 'local isolated', scenarios: [] };
const record = (id, status, detail) => {
  evidence.scenarios.push({ id, status, detail });
  console.log(`${status.padEnd(6)} ${id} — ${detail}`);
};

const codes = freshCodes();
const admin = await login(codes.admin, 'admin');
const customer = await login(codes.customer, 'customer');

// دادهٔ آزمایشی محلی: بدهی افتتاحیهٔ مستقل و جدا از کیف پول.
const before = await api(customer.token, '/credit/me');
const opening = await api(admin.token, '/admin/opening-balances', 'POST', {
  customerId: customer.user.id, direction: 'customer_debt', amount: 5000,
  effectiveDate: '2025-03-21', description: 'بدهی آزمون UAT بسته ۷',
  clientNonce: `uat-b7-${Date.now()}`,
});
if (opening.status !== 200) throw new Error(`ایجاد افتتاحیه ناموفق: ${opening.status}`);
const summary = await api(customer.token, '/credit/me');
const delta = summary.data.receivables - before.data.receivables;
record('UAT-B7-01', delta === 5000 ? 'PASS' : 'FAIL',
  `افزایش بدهی محاسبه‌شدهٔ سرور: ${delta} (پیش: ${before.data.receivables}، پس: ${summary.data.receivables})`);

const preview = await api(admin.token, `/admin/balance-reminders/${customer.user.id}/preview`);
record('UAT-B7-02', preview.status === 200 ? 'PASS' : 'FAIL',
  `پیش‌نمایش یادآوری: ${preview.status}؛ بازهٔ مجاز اکنون: ${preview.data?.quietHours?.allowedNow}`);

async function prepare(port, token, deviceId, url) {
  const tab = await connect(port, { fallbackToFirst: true });
  await tab.navigate(`${WEB}/login/`);
  await tab.evaluate(`(() => {
    localStorage.setItem('arasanad_token', ${JSON.stringify(token)});
    localStorage.setItem('arasanad_device_id', ${JSON.stringify(deviceId)});
    return true;
  })()`);
  await tab.navigate(url);
  await tab.waitReady();
  return tab;
}

async function check(tab, id, needles, shot, mobile = false, scrollToBottom = false) {
  if (mobile) {
    await tab.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 1, mobile: true,
    });
  }
  if (scrollToBottom) {
    await tab.evaluate('window.scrollTo(0, document.body.scrollHeight); true');
  }
  let text = '';
  for (let attempt = 0; attempt < 12; attempt += 1) {
    text = String(await tab.evaluate('document.body.innerText') ?? '');
    if (needles.every((needle) => text.includes(needle))) break;
    await sleep(500);
  }
  const missing = needles.filter((needle) => !text.includes(needle));
  await tab.screenshot(join(SHOTS, shot));
  if (scrollToBottom) await tab.evaluate('window.scrollTo(0, 0); true');
  record(id, missing.length === 0 ? 'PASS' : 'FAIL',
    missing.length === 0 ? 'محتوای موردنظر در مرورگر نمایش داده شد' : `پیدا نشد: ${missing.join(' | ')}`);
  if (mobile) {
    await tab.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  }
}

const adminTab = await prepare(9222, admin.token, 'b7-uat-admin', `${WEB}/admin/ledger/`);
await check(adminTab, 'UAT-B7-03', ['دفتر حساب', 'گردش حساب', 'تسویه'], 'admin-ledger-1440.png');
await check(adminTab, 'UAT-B7-04', ['دفتر حساب'], 'admin-ledger-390.png', true);
await adminTab.navigate(`${WEB}/admin/balance-reminders/`);
await adminTab.waitReady();
await check(adminTab, 'UAT-B7-05', ['یادآوری', '۰۹:۰۰', '۲۱:۰۰', 'مشتری آزمون'], 'admin-reminders-1440.png');
await check(adminTab, 'UAT-B7-06', ['یادآوری'], 'admin-reminders-390.png', true);

const customerTab = await prepare(9224, customer.token, 'b7-uat-customer', `${WEB}/panel/pay/?tab=settlement`);
await check(customerTab, 'UAT-B7-07', ['تسویه مانده حساب', 'بدهی', 'کیف پول'], 'customer-pay-1440.png');
const debtLabel = new Intl.NumberFormat('fa-IR').format(summary.data.receivables);
await check(customerTab, 'UAT-B7-08', ['بدهی', debtLabel], 'customer-pay-390.png', true, true);
await customerTab.navigate(`${WEB}/panel/reports/`);
await customerTab.waitReady();
await check(customerTab, 'UAT-B7-09', ['گزارش'], 'customer-reports-1440.png');

// IDOR: مشتری با پارامتر دست‌کاری‌شدهٔ customerId نباید حساب دیگری ببیند.
const idor = await api(customer.token, `/reports/me/account-ledger?customerId=${admin.user.id}`);
record('UAT-B7-10', idor.status === 200 && idor.data?.customer?.id === customer.user.id ? 'PASS' : 'FAIL',
  'شناسهٔ مشتری از نشست سرور استفاده شد');

await adminTab.navigate('https://arasanad.ir/');
await customerTab.navigate('https://arasanad.ir/');
adminTab.close();
customerTab.close();
const { writeFileSync } = await import('node:fs');
writeFileSync(join(SHOTS, 'uat-evidence.json'), JSON.stringify(evidence, null, 2));
console.log(`شواهد: ${SHOTS}`);
