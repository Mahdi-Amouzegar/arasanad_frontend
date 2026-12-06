/**
 * فاز ۱۲٫۵۳ — کارت مدیریت وضعیت سفارش و پیش‌تنظیم عبور از بیعانه.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(root, 'src', relative), 'utf8');
const manager = read('components/projects/ProjectStatusManager.tsx');
const detail = read('components/projects/ProjectDetail.tsx');
const dialog = read('components/projects/ManualTransitionDialog.tsx');
const css = read('styles/activities.css');

test('P1253-S01: کارت مدیریت وضعیت سه اقدام را یک‌جا ارائه می‌کند', () => {
  assert.match(manager, /مدیریت وضعیت سفارش/);
  assert.match(manager, /تغییر وضعیت/);
  assert.match(manager, /انتقال به اجرا بدون دریافت بیعانه/);
  assert.match(manager, /لغو سفارش و تقسیم وجه/);
  // مسیر موازی نمی‌سازد: از دیالوگهای موجود استفاده می‌کند.
  assert.ok(!manager.includes('/status'), 'فراخوانی مستقیم API ندارد');
});

test('P1253-S02: عبور از بیعانه فقط در وضعیت‌های مجاز پیشنهاد می‌شود', () => {
  assert.match(manager, /SKIP_DEPOSIT_STATUSES/);
  assert.match(manager, /allowedTransitions\.includes\('in_progress'\)/);
  assert.match(manager, /canSkipDeposit \?/);
});

test('P1253-S03: پیش‌تنظیم دیالوگ، مرحلهٔ بیعانه را رد می‌کند', () => {
  assert.match(dialog, /presetSkipDeposit/);
  assert.match(dialog, /setSkipped\(presetSkipDeposit \? \['deposit', 'deposit_confirmation'\] : \[\]\)/);
  assert.match(dialog, /setTarget\(presetSkipDeposit \? 'in_progress' : ''\)/);
});

test('P1253-S04: کارت در صفحهٔ جزئیات جای‌گذاری شده و دکمهٔ قبلی حذف شده است', () => {
  assert.match(detail, /<ProjectStatusManager/);
  assert.match(detail, /presetSkipDeposit=\{skipDepositPreset\}/);
  assert.ok(!detail.includes('انتقال دستی مراحل'), 'دکمهٔ تکراری حذف شده است');
  assert.match(css, /\.prj-status-manager \{/);
});
