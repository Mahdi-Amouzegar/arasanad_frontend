/**
 * فاز ۱۲٫۵۳ — انضباط Design System: هیچ رنگ خام در کامپوننت‌ها نباشد.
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
    else if (entry.endsWith('.tsx')) out.push(full);
  }
  return out;
}

// تنها استثنای مجاز: متاتگ theme-color در layout که رنگ برند را برای مرورگر می‌فرستد.
const ALLOWED = new Set(['app/layout.tsx']);

test('P1253-D01: کامپوننت‌ها از توکن استفاده می‌کنند و رنگ خام ندارند', () => {
  const offenders = [];
  for (const file of walk(src)) {
    const rel = path.relative(src, file).replaceAll('\\', '/');
    if (ALLOWED.has(rel)) continue;
    const text = readFileSync(file, 'utf8');
    const matches = text.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
    if (matches.length > 0) offenders.push(`${rel}: ${matches.slice(0, 3).join(', ')}`);
  }
  assert.deepEqual(offenders, [], `رنگ خام در کامپوننت‌ها: ${offenders.join(' | ')}`);
});

test('P1253-D02: توکن‌های اصلی در tokens.css تعریف شده‌اند', () => {
  const tokens = readFileSync(path.join(src, 'styles', 'tokens.css'), 'utf8');
  for (const name of [
    '--c-primary', '--c-surface', '--c-border', '--c-text',
    '--sp-1', '--sp-4', '--r-md', '--radius-md', '--fs-body', '--fs-sm',
  ]) {
    assert.ok(tokens.includes(`${name}:`), `توکن ${name} تعریف نشده`);
  }
});

test('P1253-D03: احترام به کاهش حرکت تعریف شده است', () => {
  const css = ['components.css', 'chat.css', 'activities.css']
    .map((name) => readFileSync(path.join(src, 'styles', name), 'utf8'))
    .join('\n');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test('P1253-D04: آیکن‌ها یک خانواده‌ی واحد با viewBox مشترک دارند', () => {
  const icon = readFileSync(path.join(src, 'components', 'ui', 'Icon.tsx'), 'utf8');
  assert.match(icon, /viewBox="0 0 24 24"/);
  assert.match(icon, /stroke-width.*1\.8|strokeWidth.*1\.8|stroke-width: 1\.8/);
  assert.ok(!icon.includes('fill="#'), 'آیکن تو‌پر یا دو‌رنگ مجاز نیست');
});
