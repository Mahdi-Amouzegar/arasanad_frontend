/**
 * فاز ۱۲٫۵۴ — رابط تحلیل ماهانه، فیلتر کاربران و داشبورد مشتری.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (r) => readFileSync(path.join(root, 'src', r), 'utf8');
const analytics = read('components/finance/FinanceAnalytics.tsx');
const panel = read('components/finance/AdminReportsPanel.tsx');
const customer = read('components/finance/CustomerFinanceReport.tsx');
const api = read('lib/finance/api.ts');

test('P1254-ANUI01: تحلیل در داشبورد مدیر سوار شده و مستقل است', () => {
  assert.match(panel, /<FinanceAnalytics \/>/);
  assert.match(analytics, /reportAnalytics\(/);
  assert.match(api, /reportAnalytics\(query: AnalyticsQuery\): Promise<AnalyticsResult>/);
});

test('P1254-ANUI02: فیلتر کاربران چندانتخابی و سمت سرور است', () => {
  assert.match(analytics, /customerIds: selectedCustomers/);
  assert.match(analytics, /تمام کاربران/);
  // فیلتر مالی محلی روی نتیجهٔ سرور مجاز نیست.
  assert.ok(!analytics.includes('.filter((item) => item.value'), 'فیلتر محلی مقدار مجاز نیست');
});

test('P1254-ANUI03: سه شاخص نمودار و تجمیع سال‌ها', () => {
  for (const label of ['پرداخت‌های قطعی', 'تعداد سفارش‌های ثبت‌شده', 'تعداد سفارش‌های لغوشده']) {
    assert.ok(analytics.includes(label), `شاخص ${label} نیست`);
  }
  assert.match(analytics, /byYear/);
  assert.match(analytics, /تفکیک سال/);
});

test('P1254-ANUI04: درصد تغییر با دورهٔ مبنا صفر مدیریت می‌شود', () => {
  assert.match(analytics, /percent === null/);
  assert.match(analytics, /دورهٔ مبنا صفر است/);
});

test('P1254-ANUI05: داشبورد مشتری امانی و روند دارد و فقط دادهٔ خودش', () => {
  assert.match(customer, /escrowHeld/);
  assert.match(customer, /analytics\.months/);
  assert.match(customer, /reportMine\(\)/);
  assert.ok(!customer.includes('/admin/'), 'مسیر مدیریتی در پنل مشتری مجاز نیست');
});

test('P1254-ANUI06: فیلدهای محدوده تاریخ شمسیاند و شکل پارامترها تغییر نکرده است', () => {
  assert.match(analytics, /<JalaliDatePicker/);
  assert.doesNotMatch(analytics, /type="date"/);
  assert.match(analytics, /from: `\$\{from\}T00:00:00\.000Z`/);
  assert.match(analytics, /to: `\$\{to\}T23:59:59\.999Z`/);
});
