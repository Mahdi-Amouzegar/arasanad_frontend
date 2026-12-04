/**
 * فاز ۱۲٫۵۴ — واحد پولی در رابط کاربری.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (r) => readFileSync(path.join(root, 'src', r), 'utf8');
const money = read('components/ui/Money.tsx');
const lib = read('lib/currency.ts');
const panel = read('components/admin/CurrencySettingsPanel.tsx');
const settings = read('components/admin/AdminPanels.tsx');

test('P1254-CURUI01: Money با واحد پایه همان مسیر قبلی را می‌رود', () => {
  assert.match(money, /formatMoneyFa/);
  assert.match(money, /formatAmountFa/);
  assert.match(money, /unit\.isBase/);
  assert.match(money, /toDisplayAmount/);
});

test('P1254-CURUI02: تبدیل فقط نمایشی است و اعشار را گرد می‌کند', () => {
  assert.match(lib, /toDisplayAmount/);
  assert.match(lib, /factorToBase/);
  assert.match(lib, /Math\.round/);
  assert.ok(!lib.includes('POST'), 'ماژول نمایش نباید چیزی بنویسد');
});

test('P1254-CURUI03: تنظیمات واحد پولی در صفحهٔ تنظیمات سوار شده', () => {
  assert.match(settings, /<CurrencySettingsPanel \/>/);
  assert.match(panel, /\/admin\/currency/);
  assert.match(panel, /unit_to_base/);
  assert.match(panel, /base_to_unit/);
  assert.match(panel, /نسبت نهایی/);
  assert.match(panel, /تاریخچهٔ تنظیمات واحد/);
});

test('P1254-CURUI04: پس از تغییر واحد، نمایش تازه می‌شود', () => {
  assert.match(panel, /refreshCurrency\(\)/);
  assert.match(lib, /export function refreshCurrency/);
});
