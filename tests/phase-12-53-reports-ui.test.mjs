/**
 * فاز ۱۲٫۵۳ — صفحهٔ گزارش‌های مالی مدیر و Drill-down.
 *
 * ساختار جدید (۴ نما): داشبورد ← مشتریان ← سفارش‌های مشتری ← گردش مالی سفارش
 * و مسیر موازی داشبورد ← سفارش‌ها (فیلترپذیر) ← گردش مالی سفارش.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (r) => readFileSync(path.join(root, 'src', r), 'utf8');
const panel = read('components/finance/AdminReportsPanel.tsx');
const page = read('app/admin/[[...slug]]/page.tsx');
const api = read('lib/finance/api.ts');
const nav = read('lib/navigation.ts');
const panelPage = read('app/panel/[[...slug]]/page.tsx');
const customerPanel = read('components/finance/CustomerFinanceReport.tsx');

test('P1253-RP01: سه سطح Drill-down وجود دارد', () => {
  assert.match(panel, /name: 'root'/);
  assert.match(panel, /name: 'customer'/);
  assert.match(panel, /name: 'ledger'/);
  assert.match(panel, /reportCustomers\(\)/);
  assert.match(panel, /reportCustomer\(view\.id\)/);
  assert.match(panel, /reportLedger\(view\.id\)/);
});

test('P1253-RP02: محاسبهٔ مالی در فرانت انجام نمی‌شود', () => {
  // هیچ جمع/تفریق مالی روی اعداد سرور وجود ندارد.
  assert.ok(!panel.includes('effectivePaid -'), 'تفریق دستی مجاز نیست');
  assert.ok(!panel.includes('orderValue -'), 'محاسبهٔ مانده در فرانت مجاز نیست');
  assert.match(panel, /همهٔ اعداد از/);
});

test('P1253-RP03: کیفیت داده و ماندهٔ نامعلوم نمایش داده می‌شود', () => {
  assert.match(panel, /dataQuality !== 'verified'/);
  assert.match(panel, /remainingAfter < 0 \? '—'/);
});

test('P1253-RP04: مسیر و منو ثبت شده و کلاینت API کامل است', () => {
  assert.match(page, /href === '\/admin\/reports'/);
  assert.match(nav, /href: '\/admin\/reports'/);
  assert.match(api, /reportCustomers\(\): Promise<ReportCustomerSummary\[\]>/);
  assert.match(api, /reportLedger\(projectId: string\): Promise<ReportLedger>/);
});

test('P1253-RP05: داشبورد مالی مدیر از API سرور تغذیه می‌شود', () => {
  assert.match(panel, /reportOverview\(\)/);
  assert.match(api, /reportOverview\(\): Promise<ReportOverview>/);
  // شاخص‌های تفکیک‌شده باید در داشبورد حاضر باشند.
  for (const key of [
    'orderValue', 'effectivePaid', 'openBalance', 'revenueSettled',
    'escrowHeld', 'pendingDeclared', 'walletAvailable', 'walletReserved',
  ]) {
    assert.ok(panel.includes(`overview.money.${key}`), `شاخص ${key} در داشبورد نیست`);
  }
});

test('P1253-RP06: فیلتر و مرتب‌سازی و صفحه‌بندی سمت سرور است', () => {
  assert.match(panel, /reportOrders\(\{/);
  assert.match(api, /reportOrders\(query = \{\}\)/);
  assert.match(api, /\/admin\/reports\/orders/);
  // فرانت نباید ردیف‌ها را برای فیلتر مالی دست‌کاری کند.
  assert.ok(!panel.includes('.filter((row) => row.openBalance'), 'فیلتر مالی محلی مجاز نیست');
});

test('P1253-RP07: گزارش مالی مشتری فقط از مسیر خودش می‌خواند', () => {
  assert.match(customerPanel, /reportMine\(\)/);
  assert.match(customerPanel, /reportMyLedger\(/);
  assert.ok(!customerPanel.includes('/admin/'), 'مسیر مدیر در پنل مشتری مجاز نیست');
  assert.match(api, /reportMyLedger\(projectId: string\): Promise<ReportLedger>/);
  assert.match(panelPage, /'\/panel\/reports': 'reports'/);
  assert.match(nav, /href: '\/panel\/reports'/);
});
