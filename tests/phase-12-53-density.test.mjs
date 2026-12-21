/**
 * فاز ۱۲٫۵۳ — کاهش تراکم صفحهٔ جزئیات: فرم یادداشت جمع‌شونده.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (r) => readFileSync(path.join(root, 'src', r), 'utf8');
const detail = read('components/projects/ProjectDetail.tsx');
const css = read('styles/activities.css');

test('P1253-D05: فرم یادداشت جمع‌شونده است و محتوا رندر می‌ماند', () => {
  assert.match(detail, /<details className="prj-note-composer">/);
  assert.match(detail, /<summary>افزودن یادداشت<\/summary>/);
  // فرم داخل details می‌ماند تا مقدار وارد‌شده با بستن نباید از بین برود.
  const block = detail.match(/<details className="prj-note-composer">[\s\S]*?<\/details>/)?.[0] ?? '';
  assert.ok(block.includes('id="prj-note"'), 'textarea داخل details باقی مانده است');
  assert.match(css, /\.prj-note-composer \{/);
});
