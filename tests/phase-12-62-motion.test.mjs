/**
 * فاز ۱۲٫۶۲ — توکن‌های حرکت، منوی همبرگری و کاهش حرکت.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (r) => readFileSync(path.join(root, 'src', r), 'utf8');
const tokens = read('styles/tokens.css');
const publicCss = read('styles/public.css');
const adminCss = read('styles/admin.css');
const header = read('components/public/SiteHeader.tsx');

test('P1262-M01: توکن‌های زمان، منحنی و فاصله تعریف شده‌اند', () => {
  for (const token of [
    '--t-fast:', '--t-normal:', '--t-slow:',
    '--t-tooltip:', '--t-popover:', '--t-dialog:', '--t-row:',
    '--ease-out:', '--ease-in:', '--ease-inout:',
    '--move-sm:', '--move-md:', '--scale-enter:', '--stagger-step:',
  ]) {
    assert.ok(tokens.includes(token), `توکن ${token} تعریف نشده است`);
  }
});

test('P1262-M02: توکن‌های زمان فقط مدت هستند، نه میان‌کوت', () => {
  assert.match(tokens, /--t-fast:\s*120ms;/);
  assert.match(tokens, /--t-normal:\s*200ms;/);
  assert.ok(!/--t-fast:\s*\d+ms\s+ease/.test(tokens), 'مدت و منحنی نباید در یک توکن قاطی شوند');
});

test('P1262-M03: نام توکن ناسازگار قبلی تعیین تکلیف شده است', () => {
  assert.ok(!adminCss.includes('--transition-fast'), 'توکن تعریف‌نشده باید حذف شده باشد');
  assert.match(adminCss, /transition: box-shadow var\(--t-fast\)/);
});

test('P1262-M04: کاهش حرکت همهٔ مدت‌ها و فاصله‌ها را صفر می‌کند', () => {
  assert.match(tokens, /prefers-reduced-motion: reduce[\s\S]*--t-dialog:\s*0ms/);
  assert.match(tokens, /prefers-reduced-motion: reduce[\s\S]*--move-lg:\s*0px/);
  assert.match(publicCss, /prefers-reduced-motion: reduce[\s\S]*\.hamburger__line\s*\{\s*transition: none/);
});

test('P1262-M05: همبرگری سه خط دارد و به ضربدر تبدیل می‌شود', () => {
  assert.ok((header.match(/hamburger__line/g) ?? []).length >= 3);
  assert.match(header, /data-open=\{open \|\| undefined\}/);
  assert.match(publicCss, /\.hamburger\[data-open\] \.hamburger__line:nth-child\(1\)[\s\S]*rotate\(45deg\)/);
  assert.match(publicCss, /\.hamburger\[data-open\] \.hamburger__line:nth-child\(2\)[\s\S]*opacity: 0/);
});

test('P1262-M06: دراور و پس‌زمینه ورود/خروج نرم دارند', () => {
  assert.match(header, /data-state=\{open \? 'open' : 'closed'\}/);
  assert.match(header, /setTimeout\(\(\) => setVisible\(false\), 240\)/);
  assert.match(publicCss, /\.public-drawer\[data-state='closed'\][\s\S]*opacity: 0/);
  assert.match(publicCss, /\.sidebar-backdrop\[data-state='closed'\][\s\S]*opacity: 0/);
  assert.match(publicCss, /@keyframes drawer-item-in/);
});

test('P1262-M07: بستن با Escape و قفل اسکرول حفظ شده است', () => {
  assert.match(header, /event\.key === 'Escape'/);
  assert.match(header, /document\.body\.style\.overflow = 'hidden'/);
});
