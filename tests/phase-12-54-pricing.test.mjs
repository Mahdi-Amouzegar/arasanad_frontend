/**
 * فاز ۱۲٫۵۴ — ماتریس نرخ‌نامه (نوع سفارش × زبان).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (r) => readFileSync(path.join(root, 'src', r), 'utf8');
const matrix = read('components/public/PricingMatrix.tsx');
const sheet = read('app/pricing/PricingRateSheet.tsx');

test('P1254-PR01: ماتریس از همان منبع نرخ سرور تغذیه می‌شود', () => {
  assert.match(matrix, /rateFor\(catalog/);
  assert.match(matrix, /catalog\.types\.filter\(\(item\) => item\.isActive\)/);
  assert.match(matrix, /catalog\.languages\.filter\(\(item\) => item\.isActive\)/);
  assert.ok(!matrix.includes('SERVICE_TYPES'), 'کاتالوگ ایستا مجاز نیست');
  assert.match(sheet, /<PricingMatrix catalog=\{catalog\} \/>/);
});

test('P1254-PR02: واحد پول فقط در عنوان است، نه در هر سلول', () => {
  assert.match(matrix, /withUnit=\{false\}/);
  assert.match(matrix, /به تومان/);
  // سلول‌های موبایل یک واحد در کنار مبلغ دارند و جدول بدون واحد است.
  assert.ok(!/تومان\}\}/.test(matrix), 'واحد نباید دستی تکرار شود');
});

test('P1254-PR03: ترکیب بدون نرخ مقدار ساختگی نمی‌گیرد', () => {
  assert.match(matrix, /price === null/);
  assert.match(matrix, /pricing-matrix__empty/);
});

test('P1254-PR04: موبایل انتخاب زبان دارد و جدول ماتریسی پنهان می‌شود', () => {
  assert.match(matrix, /aria-pressed=\{language\.id === selectedLanguage\.id\}/);
  assert.match(matrix, /pricing-matrix__mobile/);
  const css = read('styles/public.css');
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*pricing-matrix__table[\s\S]*display: none/);
  assert.match(css, /pricing-matrix__mobile[\s\S]*display: block/);
});
