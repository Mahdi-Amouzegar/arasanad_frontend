/**
 * فاز ۱۲٫۵۴ — راهنمای اصطلاحات مالی و نمایش واحد پول در جداول.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (r) => readFileSync(path.join(root, 'src', r), 'utf8');
const glossary = read('components/finance/FinanceGlossary.tsx');
const panel = read('components/finance/AdminReportsPanel.tsx');
const customer = read('components/finance/CustomerFinanceReport.tsx');

const REQUIRED_TERMS = [
  'پرداخت مؤثر', 'ماندهٔ باز', 'امانی نزد ما', 'کیف پول رزرو', 'درآمد تحقق‌یافته (دفترکل)',
  'دادهٔ تأیید‌شده', 'دادهٔ تاریخی', 'ناسازگار', 'پرداخت اعلام‌شده', 'پرداخت تأیید‌شده',
  'تخصیص به سفارش', 'برگشت به کیف پول', 'مانده قابل پرداخت', 'مبلغ بیعانه',
  'مبلغ تسویه', 'مانده حساب واسط', 'اعتبار کیف پول', 'رزرو کیف پول',
  'آزاد‌سازی رزرو', 'درآمد واقعی سایت',
];

test('P1254-GL01: همهٔ اصطلاحات خواسته‌شده تعریف شده‌اند', () => {
  for (const term of REQUIRED_TERMS) {
    assert.ok(glossary.includes(`title: '${term}'`), `اصطلاح «${term}» نیست`);
  }
});

test('P1254-GL02: هر اصطلاح چهار بخش دارد', () => {
  const entries = glossary.match(/key: '/g) ?? [];
  assert.ok(entries.length >= REQUIRED_TERMS.length);
  for (const field of ['simple:', 'where:', 'how:', 'example:']) {
    const count = (glossary.match(new RegExp(field, 'g')) ?? []).length;
    assert.ok(count >= REQUIRED_TERMS.length, `فیلد ${field} کامل نیست`);
  }
});

test('P1254-GL03: راهنما در پایین داشبورد سوار شده است', () => {
  assert.match(panel, /<FinanceGlossary \/>/);
  assert.match(glossary, /راهنمای اصطلاحات مالی/);
});

test('P1254-GL04: تعریف‌ها از دفتر تخصیص و قرارداد سرور می‌آیند', () => {
  assert.match(glossary, /payment_allocations/);
  assert.match(glossary, /escrow_accounts/);
  assert.match(glossary, /wallets\.reserved/);
});

test('P1254-CUR01: واحد پول در عنوان ستون‌ها است نه در هر سلول', () => {
  for (const header of ['ارزش (تومان)', 'پرداخت مؤثر (تومان)', 'مانده (تومان)', 'مانده پس از رخداد (تومان)']) {
    assert.ok(panel.includes(header), `سرستون «${header}» نیست`);
  }
  assert.ok(panel.includes('withUnit={false}'), 'سلول‌ها باید بدون واحد باشند');
  assert.ok(customer.includes('withUnit={false}'));
});

test('P1254-CUR02: خروجی CSV واحد را در عنوان ستون دارد', () => {
  assert.match(panel, /order_value_toman/);
  assert.match(panel, /effective_paid_toman/);
  assert.match(customer, /open_balance_toman/);
});

test('P1254-ICON01: رخداد مالی آیکن و Tooltip دارد و CSV متن می‌دهد', () => {
  assert.match(panel, /LEDGER_KIND_ICON/);
  assert.match(panel, /<Tooltip label=\{label\}>/);
  assert.match(panel, /header: 'event', value: \(row\) => LEDGER_KIND_LABEL/);
});
