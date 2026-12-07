/**
 * فاز ۱۲٫۵۴ — متن‌ها: لینک تایپیران و نیم‌فاصلهٔ واقعی.
 *
 * ⚠️ در JSX، مقدار اتریبیوت داخل گیومه یک رشتهٔ ساده است و `\u200c` در آن
 *    تفسیر نمی‌شود؛ نتیجه، نمایش خام «\u200c» در صفحه است. این تست جلوی
 *    بازگشت آن را می‌گیرد.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith('.tsx') || entry.endsWith('.ts')) out.push(full);
  }
  return out;
}

test('P1254-TXT01: هیچ فایل منبعی دنبالهٔ خام \\u200c ندارد', () => {
  const offenders = [];
  for (const file of walk(src)) {
    const text = readFileSync(file, 'utf8');
    if (text.includes('\\u200c')) offenders.push(path.relative(src, file).replaceAll('\\', '/'));
  }
  assert.deepEqual(offenders, [], `دنبالهٔ خام نیم‌فاصله: ${offenders.join(', ')}`);
});

test('P1254-TXT02 / P1266-C01: پنل تایپیران متن انسانی دارد و آدرس خام نمایش داده نمی‌شود', () => {
  const config = readFileSync(path.join(src, 'lib', 'site-config.ts'), 'utf8');
  assert.match(config, /label: 'پنل کاربری تایپیران'/);
  assert.match(config, /linkText: 'ورود به پنل'/);
  assert.doesNotMatch(config, /value: 'https:\/\/typeiran\.com\/user\/18673'/);
  const content = readFileSync(path.join(src, 'content', 'site.ts'), 'utf8');
  assert.match(content, /label: 'پنل کاربری تایپیران'/);
  assert.match(content, /linkText: 'ورود به پنل'/);
});

test('P1254-TXT03: پاورقی متن تکراری چاپ نمی‌کند', () => {
  const footer = readFileSync(path.join(src, 'components', 'public', 'SiteFooter.tsx'), 'utf8');
  assert.match(footer, /channel\.label !== channel\.value/);
});
