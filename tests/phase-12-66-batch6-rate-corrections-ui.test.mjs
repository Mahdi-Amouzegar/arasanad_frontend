/**
 * فاز ۱۲٫۶۶ — بستهٔ ۶ / زیرفاز ۱۵: نگهبان رابط کاربری «اصلاح نرخ».
 *
 * ⚠️ این تست فقط قرارداد منبع را قفل می‌کند؛ جای UAT مرورگری را نمی‌گیرد.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(root, 'src', relative), 'utf8');

const panel = read('components/finance/RateCorrectionPanel.tsx');
const api = read('lib/finance/api.ts');
const detail = read('components/projects/ProjectDetail.tsx');

test('P1266-RUI01: کارت اصلاح نرخ از مسیرهای سرور استفاده می‌کند', () => {
  assert.match(panel, /createFinanceApi\(/);
  assert.match(panel, /api\.rateCorrections\(projectId\)/);
  assert.match(panel, /api\.correctRate\(projectId, input\)/);
  assert.match(api, /rateCorrections\(projectId: string\): Promise<RateCorrectionHistory>/);
  assert.match(api, /correctRate\(projectId: string, input: RateCorrectionInput\)/);
  // شناسه پیش از ساخت URL کدگذاری می‌شود.
  assert.match(api, /\/projects\/\$\{encodeURIComponent\(projectId\)\}\/rate-corrections/);
});

test('P1266-RUI02: هیچ محاسبهٔ مالی موازی و هیچ ادعای تأیید/رد در رابط نیست', () => {
  // مبلغ، مانده و اثر را سرور تعیین می‌کند؛ فرانت فقط ورودی را پاک‌سازی می‌کند.
  assert.doesNotMatch(panel, /تأیید شد/);
  assert.doesNotMatch(panel, /رد شد/);
  assert.doesNotMatch(panel, /remaining\s*[-+*/]/);
  // تنها تبدیل مجاز: جداکردن رقم‌ها از ورودی کاربر.
  assert.match(panel, /replace\(\/\[\^\\d\]\/g, ''\)/);
});

test('P1266-RUI03: دلیل اجباری است و دکمه تا آماده‌نشدن غیرفعال می‌ماند', () => {
  assert.match(panel, /reason\.trim\(\)\.length >= 3/);
  assert.match(panel, /disabled=\{!canSubmit\}/);
  assert.match(panel, /required/);
  // برچسب دلیل، ثبت در سابقهٔ حسابرسی را توضیح می‌دهد.
  assert.match(panel, /دلیل/);
  assert.match(panel, /حسابرسی/);
});

test('P1266-RUI04: فرم فقط برای مدیر رندر می‌شود ولی تصمیم با سرور است', () => {
  assert.match(panel, /canCorrect/);
  assert.match(panel, /canCorrect \? \(/);
  // پیام موفقیت، صریحاً می‌گوید درخواست‌های در انتظار تغییر نکردند.
  assert.match(panel, /درخواست‌های در انتظار تغییر نکرد/);
  assert.match(detail, /canCorrect=\{isAdmin && !isCancelled\}/);
});

test('P1266-RUI05: تاریخچه شمسی و بدون هویت/دلیل برای مشتری رندر می‌شود', () => {
  assert.match(panel, /<JalaliDate value=\{row\.createdAt\}/);
  // شرطی بودن فیلدهای مدیر: اگر سرور نفرستد، رندر نمی‌شوند.
  assert.match(panel, /row\.reason \?/);
  assert.match(panel, /row\.actor \?/);
  // حالت خالی برای سفارشی که اصلاحی نداشته است.
  assert.match(panel, /اصلاحی ثبت نشده است/);
});

test('P1266-RUI06: کارت در صفحهٔ سفارش سوار شده و پس از اصلاح داده را تازه می‌کند', () => {
  assert.match(detail, /<RateCorrectionPanel/);
  assert.match(detail, /projectId=\{project\.id\}/);
  assert.match(detail, /onChanged=\{\(\) => \{ void load\(\); \}\}/);
});

test('P1266-RUI06: پیام مازاد کاهش پیش از تسویه تنها از پاسخ سرور می‌آید (زیرفاز ۱۶)',
  () => {
    assert.match(panel, /surplusToWallet/);
    assert.match(panel, /new Intl\.NumberFormat\('fa-IR'\)\.format\(surplus\)/);
    assert.match(panel, /مازاد واقعی به کیف پول موجود مشتری منتقل شد/);
    // فرانت نباید مازاد را خودش محاسبه کند (فقط عدد برگشتی سرور را می‌خواند).
    assert.doesNotMatch(panel, /surplus\s*=\s*[A-Za-z_$][\w$]*\s*-\s*[A-Za-z_$][\w$]*/);
    assert.doesNotMatch(panel, /depositAmount\s*-\s*finalAmount/);
  });
