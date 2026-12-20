/**
 * Batch 8 / زیرفاز ۲۲ — آزمون‌های سیاست حرکت و کاهش حرکت.
 * بررسی می‌کند انیمیشن‌ها فقط transform/opacity (یا Paint سبک) باشند،
 * هیچ Keyframe ویژگی Layout را انیمیت نکند و prefers-reduced-motion کامل باشد.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stylesDir = path.join(root, 'src', 'styles');
const cssFiles = readdirSync(stylesDir).filter((f) => f.endsWith('.css'));
const readCss = (f) => readFileSync(path.join(stylesDir, f), 'utf8');
const allCss = Object.fromEntries(cssFiles.map((f) => [f, readCss(f)]));

const LAYOUT_PROPS = [
  'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
  'top', 'left', 'right', 'bottom', 'inset', 'inset-block', 'inset-inline',
  'margin', 'margin-top', 'margin-left', 'margin-right', 'margin-bottom',
  'padding', 'padding-top', 'padding-left', 'padding-right', 'padding-bottom',
  'flex', 'flex-basis', 'grid-template-columns', 'grid-template-rows', 'font-size', 'line-height',
];

function keyframesOf(css) {
  const out = [];
  const re = /@keyframes\s+([\w-]+)\s*\{/g;
  let m;
  while ((m = re.exec(css))) {
    let i = m.index + m[0].length;
    let depth = 1;
    while (i < css.length && depth > 0) {
      if (css[i] === '{') depth += 1;
      else if (css[i] === '}') depth -= 1;
      i += 1;
    }
    out.push({ name: m[1], body: css.slice(m.index, i) });
  }
  return out;
}

test('B8-MOTION-01: هیچ Keyframe ویژگی Layout را انیمیت نمی‌کند', () => {
  const offenders = [];
  for (const [file, css] of Object.entries(allCss)) {
    for (const { name, body } of keyframesOf(css)) {
      for (const prop of LAYOUT_PROPS) {
        const re = new RegExp(`(?:^|[;{\\s])${prop}\\s*:`, 'm');
        if (re.test(body)) offenders.push(`${file} @${name} → ${prop}`);
      }
    }
  }
  assert.deepEqual(offenders, [], `انیمیشن Layout مجاز نیست: ${offenders.join(' | ')}`);
});

test('B8-MOTION-02: Skeleton با transform شبیه‌سازی می‌شود نه background-position', () => {
  const components = allCss['components.css'];
  assert.match(components, /\.skeleton::after\s*\{[^}]*transform:\s*translateX\(-100%\)/);
  assert.match(components, /\.skeleton::after\s*\{[^}]*animation:\s*skeleton-shimmer/);
  const frames = keyframesOf(components).find((k) => k.name === 'skeleton-shimmer');
  assert.ok(frames, 'keyframe skeleton-shimmer نیست');
  assert.match(frames.body, /transform:\s*translateX\(100%\)/);
  assert.ok(!frames.body.includes('background-position'), 'Skeleton نباید Paint مکرر بسازد');
  assert.match(components, /\.skeleton::after\s*\{[^}]*will-change:\s*transform/);
});

test('B8-MOTION-03: ورود Tooltip و پنجره‌ها فقط opacity/transform است', () => {
  const components = allCss['components.css'];
  for (const name of ['tooltip-in', 'dialog-enter', 'backdrop-enter']) {
    const frame = keyframesOf(components).find((k) => k.name === name);
    assert.ok(frame, `keyframe ${name} تعریف نشده`);
    assert.match(frame.body, /opacity:/);
  }
  const dialog = keyframesOf(components).find((k) => k.name === 'dialog-enter');
  assert.match(dialog.body, /transform:\s*translateY\(8px\) scale\(0\.985\)/);
  assert.match(components, /dialog\[open\]\s*\{\s*animation:\s*dialog-enter var\(--t-dialog\)/);
  assert.match(components, /\.tooltip\s*\{[^}]*animation:\s*tooltip-in var\(--t-tooltip\)/);
});

test('B8-MOTION-04: شبکهٔ ایمنی سراسری کاهش حرکت در tokens.css وجود دارد', () => {
  const tokens = allCss['tokens.css'];
  const block = tokens.slice(tokens.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(block, /\*,\s*\n?\s*\*::before,\s*\n?\s*\*::after\s*\{/);
  assert.match(block, /animation-duration:\s*0\.01ms\s*!important/);
  assert.match(block, /animation-iteration-count:\s*1\s*!important/);
  assert.match(block, /transition-duration:\s*0\.01ms\s*!important/);
  assert.match(block, /scroll-behavior:\s*auto\s*!important/);
});

test('B8-MOTION-05: هر فایل دارای Keyframe بلوک کاهش حرکت دارد', () => {
  const missing = [];
  for (const [file, css] of Object.entries(allCss)) {
    if (keyframesOf(css).length > 0 && !css.includes('prefers-reduced-motion: reduce')) {
      missing.push(file);
    }
  }
  assert.deepEqual(missing, [], `فایل‌های بدون پشتیبانی کاهش حرکت: ${missing.join(', ')}`);
});

test('B8-MOTION-06: انیمیشن‌های پرتکرار فایل‌ها و چت در کاهش حرکت خاموش می‌شوند', () => {
  const files = allCss['files.css'];
  const filesBlock = files.slice(files.indexOf('@media (prefers-reduced-motion: reduce)'));
  for (const selector of [
    '.fm-spinner', '.fm-spinner--pulse', '.fm-progress--indeterminate .fm-progress__fill',
    '.fm-confirm-dots::after', '.conn-indicator--offline .conn-indicator__dot', '.conn-indicator__spinner',
  ]) {
    assert.ok(filesBlock.includes(selector), `کاهش حرکت برای ${selector} تعریف نشده`);
  }
  assert.match(filesBlock, /animation:\s*none/);

  const chat = allCss['chat.css'];
  const chatBlock = chat.slice(chat.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(chatBlock, /\.chat-launcher__notice/);
  assert.match(chatBlock, /\.chat-skeleton span/);

  const components = allCss['components.css'];
  assert.match(components, /prefers-reduced-motion: reduce[\s\S]*\.btn__spinner\s*\{[\s\S]*animation:\s*none/);
  assert.match(components, /prefers-reduced-motion: reduce[\s\S]*dialog\[open\][\s\S]*animation:\s*none/);
  assert.match(components, /prefers-reduced-motion: reduce[\s\S]*\.tooltip\s*\{[\s\S]*animation:\s*none/);
});

test('B8-MOTION-07: تنها انیمیشن‌های Paint باقی‌مانده محدود و مستندند', () => {
  const paint = [];
  for (const [file, css] of Object.entries(allCss)) {
    for (const { name, body } of keyframesOf(css)) {
      if (/background-position|clip-path/.test(body)) paint.push(`${file}:${name}`);
    }
  }
  assert.deepEqual(paint.sort(), [
    'chat.css:chat-shimmer',
    'public.css:hero-clip-in',
    'timeline.css:timeline-shimmer',
  ]);
});
