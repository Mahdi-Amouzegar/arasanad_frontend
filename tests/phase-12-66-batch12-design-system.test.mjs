/**
 * Batch 12 / Stage 12 — نگهبان خودکار Design System و قراردادهای ساختاری.
 * از پراکندگی توکن‌ها، کامپوننت‌های موازی، ناپایداری SSR و حذف قابلیتها جلوگیری می‌کند.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { balancedRows, columnsForWidth } from '../src/lib/balanced-layout.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const tokens = read('src/styles/tokens.css');
const components = read('src/styles/components.css');
const useConnectivity = read('src/lib/connectivity/useConnectivity.ts');
const bootstrap = read('src/components/system/ConnectivityBootstrap.tsx');
const nav = read('src/lib/navigation.ts');
const settings = read('src/components/admin/AdminPanels.tsx');
const adminPage = read('src/app/admin/[[...slug]]/page.tsx');
const showcase = read('src/app/dev/components/page.tsx');

test('P1266-B12-01: توکن‌های چیدمان، ارتفاع و حرکت در مرجع واحد تعریف شده‌اند', () => {
  for (const name of [
    '--grid-card-min', '--grid-form-min', '--grid-panel-min', '--grid-gap', '--grid-cols-max',
    '--elev-1', '--elev-4', '--t-dialog', '--t-view', '--ease-out', '--stagger-step',
  ]) assert.ok(tokens.includes(`${name}:`), `توکن ${name} تعریف نشده`);
});

test('P1266-B12-02: لایهٔ تکمیلی DS در همان components.css است، نه سیستم موازی', () => {
  assert.match(components, /Batch 12 \/ Stage 12 — لایهٔ تکمیلی Design System مرکزی/);
  assert.ok(!existsSync(path.join(root, 'src/styles/batch12.css')), 'فایل طراحی موازی مجاز نیست');
  assert.match(components, /\.balanced-grid/);
  assert.match(components, /\.state-panel/);
  assert.match(components, /\.settings-index/);
});

test('P1266-B12-03: الگوریتم چیدمان متوازن ۵ کارت را ۳+۲ و ردیف‌ها را متوازن می‌کند', () => {
  assert.deepEqual(balancedRows(5, 3), [3, 2]);
  assert.deepEqual(balancedRows(7, 4), [4, 3]);
  assert.deepEqual(balancedRows(8, 3), [3, 3, 2]);
  assert.deepEqual(balancedRows(0, 3), []);
  assert.deepEqual(balancedRows(4, 4), [4]);
  for (const n of [1, 2, 3, 5, 6, 9, 11]) {
    const rows = balancedRows(n, 3);
    assert.equal(rows.reduce((a, b) => a + b, 0), n);
    assert.ok(Math.max(...rows) - Math.min(...rows) <= 1, 'تفاوت ردیف‌ها بیش از ۱');
    assert.ok(Math.max(...rows) <= 3);
  }
});

test('P1266-B12-04: تعداد ستون‌ها از عرض نگهدارنده و سقف مجاز پیروی می‌کند', () => {
  assert.equal(columnsForWidth(390, 180, 4), 2);
  assert.equal(columnsForWidth(1440, 180, 4), 4);
  assert.equal(columnsForWidth(120, 180, 4), 1);
  assert.equal(columnsForWidth(0, 180, 4), 1);
  assert.equal(columnsForWidth(Number.NaN, 180, 4), 1);
});

test('P1266-B12-05: عکس SSR در useSyncExternalStore منجمد و پایدار است', () => {
  assert.match(useConnectivity, /NETWORK_SSR_SNAPSHOT/);
  assert.match(useConnectivity, /SERVER_TIME_SSR_SNAPSHOT/);
  assert.match(useConnectivity, /const serverSnapshot = \(\) => NETWORK_SSR_SNAPSHOT/);
  assert.match(useConnectivity, /const timeServerSnapshot = \(\) => SERVER_TIME_SSR_SNAPSHOT/);
  assert.ok(!useConnectivity.includes('const serverSnapshot = getNetworkSnapshot'));
  assert.ok(!useConnectivity.includes('suppressHydrationWarning'));
  const net = read('src/lib/connectivity/network.mjs');
  const time = read('src/lib/connectivity/server-time.mjs');
  assert.match(net, /export const NETWORK_SSR_SNAPSHOT = INITIAL_STATE/);
  assert.match(time, /export const SERVER_TIME_SSR_SNAPSHOT = INITIAL_STATE/);
});

test('P1266-B12-06: بوتاسترپ اتصال تا پس از Hydration به تعویق می‌افتد', () => {
  assert.match(bootstrap, /document\.readyState === 'complete'/);
  assert.match(bootstrap, /setTimeout\(boot, 0\)/);
  assert.match(bootstrap, /addEventListener\('load', boot/);
  assert.match(bootstrap, /removeEventListener\('load', boot\)/);
});

test('P1266-B12-07: مهار سرریز ساختاری و اسکرول محدود به نگهدارندهٔ جدول', () => {
  assert.match(components, /min-width: 0/);
  assert.match(components, /overflow-wrap: anywhere/);
  assert.match(components, /\.table-wrap,\s*\.prj-table-wrap,\s*\.rpt-table-wrap\s*\{/);
  assert.match(components, /overflow-x: auto/);
  const publicCss = read('src/styles/public.css');
  assert.match(publicCss, /\.pc-type-grid\.balanced-grid/);
});

test('P1266-B12-08: ناوبری گروهبندی شد ولی همهٔ مسیرها حفظ شدند', () => {
  for (const label of ['نمای کلی', 'مالی', 'ارتباطات', 'مالی و حسابداری', 'سامانه، کاربران و دسترسی', 'فایل‌ها و حساب', 'نمای کلی و صف کاری', 'قیمت‌گذاری و نمونه‌کارها']) {
    assert.ok(nav.includes(`label: '${label}'`), `گروه ${label} یافت نشد`);
  }
  for (const href of [
    '/admin', '/admin/projects', '/admin/payments', '/admin/messages', '/admin/chat',
    '/admin/payment-references', '/admin/wallets', '/admin/refunds', '/admin/reconciliation',
    '/admin/reports', '/admin/ledger', '/admin/balance-reminders', '/panel/notifications',
    '/admin/pricing', '/pricing', '/admin/users', '/admin/files', '/portfolio', '/admin/storage',
    '/admin/settings', '/admin/audit', '/admin/danger', '/panel', '/panel/projects',
    '/panel/projects/new', '/panel/projects/operations', '/panel/projects/delivery',
    '/panel/wallet', '/panel/reports', '/panel/pay', '/panel/messages', '/panel/files', '/panel/profile',
  ]) assert.ok(nav.includes(`href: '${href}'`), `مسیر ${href} حذف شده`);
});

test('P1266-B12-09: تنظیمات دسته‌بندی شدند، بدون پنهان‌سازی و بدون حذف فرم ذخیره', () => {
  for (const id of ['settings-general', 'settings-site', 'settings-finance', 'settings-display', 'settings-revision']) {
    assert.ok(settings.includes(`id="${id}"`) || adminPage.includes(`id="${id}"`), `گروه ${id} یافت نشد`);
  }
  assert.match(adminPage, /<SettingsIndex groups=\{SETTINGS_GROUPS\}/);
  assert.match(settings, /ذخیره تنظیمات/);
  assert.match(adminPage, /<RevisionPolicySettings \/>/);
  const sections = read('src/components/ui/SettingsSections.tsx');
  assert.match(sections, /SETTINGS_GROUPS/);
  assert.ok(!sections.includes('role="tablist"'), 'Tab پنهانکننده مجاز نیست');
});

test('P1266-B12-10: Showcase رسمی DS، وضعیت‌ها و کاهش حرکت پوشش دارند', () => {
  assert.match(showcase, /مرجع رسمی و زندهٔ Design System/);
  assert.match(showcase, /<BalancedDemo \/>/);
  assert.match(showcase, /<StateDemo \/>/);
  const statePanel = read('src/components/ui/StatePanel.tsx');
  for (const variant of ['loading', 'empty', 'error', 'success', 'pending', 'disabled']) {
    assert.ok(statePanel.includes(`'${variant}'`), `وضعیت ${variant} پوشش ندارد`);
  }
  assert.match(components, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(tokens, /--t-dialog: 0ms/);
});
