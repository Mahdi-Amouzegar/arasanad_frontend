/**
 * Batch 8 / زیرفاز ۲۱ — آزمون‌های نظام آیکن، مرجع معنایی، سازگاری عقب‌رو،
 * RTL و دسترس‌پذیری. کامپوننت واقعی Icon با tsc کامپایل و با react-dom/server
 * رندر می‌شود تا رفتار DOM (نه فقط متن سورس) بررسی شود.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const src = path.join(root, 'src');

/* ─────────── کامپایل و رندر واقعی Icon ─────────── */
const outDir = path.join(root, '.test-build', 'icons-b8');
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, 'package.json'), JSON.stringify({ type: 'module' }));
writeFileSync(
  path.join(outDir, 'tsconfig.json'),
  JSON.stringify({
    extends: '../../tsconfig.json',
    compilerOptions: {
      noEmit: false,
      incremental: false,
      jsx: 'react-jsx',
      outDir: '.',
      rootDir: '../../src',
    },
    include: ['../../src/components/ui/Icon.tsx'],
  }),
);
execFileSync(
  process.execPath,
  [path.join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', path.join(outDir, 'tsconfig.json')],
  { cwd: root, stdio: 'pipe' },
);

function fixImports(dir) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      fixImports(full);
      continue;
    }
    if (!entry.endsWith('.js')) continue;
    let text = readFileSync(full, 'utf8');
    text = text.replace(/from ['"](@\/lib\/[^'"]+)['"]/g, (_m, spec) => {
      const target = path.join(outDir, 'lib', `${spec.slice('@/lib/'.length)}.js`);
      let rel = path.relative(path.dirname(full), target).replaceAll('\\', '/');
      if (!rel.startsWith('.')) rel = `./${rel}`;
      return `from '${rel}'`;
    });
    text = text.replace(/from ['"](\.[^'"]+)['"]/g, (m, spec) =>
      /\.[a-z]+$/i.test(spec) ? m : `from '${spec}.js'`,
    );
    writeFileSync(full, text);
  }
}
fixImports(outDir);

const iconModule = await import(pathToFileURL(path.join(outDir, 'components', 'ui', 'Icon.js')).href);
const { Icon } = iconModule;
const outline = await import(pathToFileURL(path.join(outDir, 'lib', 'icons', 'tabler-outline.js')).href);
const filled = await import(pathToFileURL(path.join(outDir, 'lib', 'icons', 'tabler-filled.js')).href);
const semantics = await import(pathToFileURL(path.join(outDir, 'lib', 'icons', 'semantics.js')).href);
const legacy = await import(pathToFileURL(path.join(outDir, 'lib', 'icons', 'legacy.js')).href);

const { TABLER_OUTLINE } = outline;
const { TABLER_FILLED } = filled;
const { ICON_SEMANTICS, ICON_SEMANTIC_KEYS } = semantics;
const { LEGACY_ICON_MAP, LEGACY_ICON_NAMES } = legacy;

const render = (props) => renderToStaticMarkup(React.createElement(Icon, props));

/* ─────────── ۱. یکپارچگی رجیستری معنایی ─────────── */
test('B8-ICON-01: هر مفهوم معنایی یک آیکن معتبر، برچسب و دسته دارد', () => {
  const categories = new Set([
    'navigation', 'actions', 'status', 'finance', 'files', 'users', 'notifications',
    'security', 'reports', 'messages', 'settings', 'theme', 'ui', 'connectivity',
  ]);
  assert.ok(ICON_SEMANTIC_KEYS.length >= 80, `تعداد مفاهیم: ${ICON_SEMANTIC_KEYS.length}`);
  for (const key of ICON_SEMANTIC_KEYS) {
    assert.match(key, /^[a-z]+(\.[a-zA-Z]+)+$/, `کلید نامعتبر: ${key}`);
    const def = ICON_SEMANTICS[key];
    assert.ok(def.icon in TABLER_OUTLINE, `${key}: گلیف outline «${def.icon}» موجود نیست`);
    if (def.activeIcon) {
      assert.ok(def.activeIcon in TABLER_FILLED, `${key}: گلیف filled «${def.activeIcon}» موجود نیست`);
    }
    assert.ok(def.label.trim().length > 0, `${key}: برچسب خالی است`);
    assert.ok(categories.has(def.category), `${key}: دسته نامعتبر «${def.category}»`);
  }
  // مفاهیم جهت‌دار باید علامت‌گذاری شده باشند.
  assert.equal(ICON_SEMANTICS['actions.next'].directional, true);
  assert.equal(ICON_SEMANTICS['actions.previous'].directional, true);
  assert.equal(ICON_SEMANTICS['ui.chevronRight'].directional, true);
  assert.equal(ICON_SEMANTICS['ui.chevronLeft'].directional, true);
});

/* ─────────── ۲. سازگاری عقب‌رو ─────────── */
test('B8-ICON-02: تمام ۵۲ نام قدیمی به گلیف معتبر Tabler نگاشت می‌شوند', () => {
  assert.ok(LEGACY_ICON_NAMES.length >= 52, `تعداد نام‌های قدیمی: ${LEGACY_ICON_NAMES.length}`);
  for (const name of LEGACY_ICON_NAMES) {
    assert.ok(LEGACY_ICON_MAP[name] in TABLER_OUTLINE, `${name} → ${LEGACY_ICON_MAP[name]} موجود نیست`);
  }
  const checkCircle = render({ name: 'checkCircle' });
  assert.match(checkCircle, /data-icon="circle-check"/);
  const activityBell = render({ name: 'activityBell' });
  assert.match(activityBell, /data-icon="bell-ringing"/);
  const chevronLeft = render({ name: 'chevronLeft' });
  assert.match(chevronLeft, /data-icon="chevron-left"/);
});

/* ─────────── ۳. رفتار واقعی رندر، filled و دسترس‌پذیری ─────────── */
test('B8-ICON-03: رندر معنایی، filled، aria-hidden و label درست عمل می‌کنند', () => {
  const decorative = render({ semantic: 'status.approved', size: 13 });
  assert.match(decorative, /data-icon="circle-check"/);
  assert.match(decorative, /aria-hidden="true"/);
  assert.doesNotMatch(decorative, /role="img"/);
  assert.match(decorative, /width="13"/);
  assert.match(decorative, /viewBox="0 0 24 24"/);
  assert.match(decorative, /stroke-width="1.8"/);

  const labeled = render({ semantic: 'status.approved', label: 'تأیید‌شده' });
  assert.match(labeled, /role="img"/);
  assert.match(labeled, /aria-label="تأیید‌شده"/);
  assert.doesNotMatch(labeled, /aria-hidden="true"/);
  assert.match(labeled, /focusable="false"/);

  const active = render({ semantic: 'navigation.dashboard', filled: true });
  assert.match(active, /data-icon="layout-dashboard"/);
  assert.match(active, /fill="currentColor"/);
  assert.match(active, /stroke="none"/);

  // گلیف بدون نسخهٔ filled نباید خراب رندر شود.
  const noFill = render({ semantic: 'navigation.wallet', filled: true });
  assert.match(noFill, /data-icon="wallet"/);
  assert.match(noFill, /fill="none"/);
  assert.match(noFill, /stroke="currentColor"/);
});

/* ─────────── ۴. RTL و آیکن‌های جهت‌دار ─────────── */
test('B8-ICON-04: آیکن‌های جهت‌دار فقط در حالت semantic آینه می‌شوند', () => {
  const semanticNext = render({ semantic: 'actions.next' });
  assert.match(semanticNext, /icon--directional/);
  // نام قدیمی دست‌نخورده می‌ماند تا انتخاب دستی جهت در کامپوننت‌های موجود نشکند.
  const legacyChevron = render({ name: 'chevronRight' });
  assert.doesNotMatch(legacyChevron, /icon--directional/);
  const css = read('src/styles/components.css');
  assert.match(css, /\[dir='rtl'\] \.icon--directional\s*\{\s*transform: scaleX\(-1\);/);
});

/* ─────────── ۵. خانوادهٔ بصری، مجوز و بودجهٔ حجم ─────────── */
test('B8-ICON-05: دادهٔ آیکن تک‌خانواده، دارای مجوز MIT و کم‌حجم است', () => {
  for (const [name, paths] of Object.entries(TABLER_OUTLINE)) {
    assert.ok(Array.isArray(paths) && paths.length > 0, `outline/${name} مسیر ندارد`);
    for (const d of paths) assert.ok(typeof d === 'string' && d.length > 0);
  }
  for (const [name, paths] of Object.entries(TABLER_FILLED)) {
    assert.ok(Array.isArray(paths) && paths.length > 0, `filled/${name} مسیر ندارد`);
    assert.ok(name in TABLER_OUTLINE, `filled/${name} معادل outline ندارد`);
  }
  const outlineSource = read('src/lib/icons/tabler-outline.ts');
  const filledSource = read('src/lib/icons/tabler-filled.ts');
  assert.ok(!outlineSource.includes('fill="#'), 'رنگ خام در دادهٔ آیکن مجاز نیست');
  assert.ok(!filledSource.includes('fill="#'), 'رنگ خام در دادهٔ آیکن مجاز نیست');
  assert.match(outlineSource, /Tabler Icons \(MIT\)/);
  assert.match(filledSource, /Tabler Icons \(MIT\)/);
  const license = read('src/lib/icons/TABLER-LICENSE.txt');
  assert.match(license, /MIT License/);
  assert.match(license, /Paweł Kuna/);
  assert.ok(statSync(path.join(root, 'src/lib/icons/tabler-outline.ts')).size < 80_000);
  assert.ok(statSync(path.join(root, 'src/lib/icons/tabler-filled.ts')).size < 80_000);
});

/* ─────────── ۶. ممنوعیت Emoji و نماد متنی ─────────── */
test('B8-ICON-06: هیچ Emoji یا نماد متنی جایگزین آیکن در رابط نیست', () => {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.(tsx|ts)$/.test(entry)) continue;
      const rel = path.relative(src, full).replaceAll('\\', '/');
      const lines = readFileSync(full, 'utf8').split(/\r?\n/);
      lines.forEach((line, index) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('*') || trimmed.startsWith('//') || trimmed.startsWith('/*')) return;
        if (/[\u{1F300}-\u{1FAFF}]/u.test(line)) offenders.push(`${rel}:${index + 1} emoji`);
        if (/[✓＋]/.test(line)) offenders.push(`${rel}:${index + 1} symbol`);
      });
    }
  };
  walk(src);
  assert.deepEqual(offenders, []);
});

/* ─────────── ۷. کاتالوگ وضعیت‌ها ─────────── */
test('B8-ICON-07: تمام وضعیت‌ها به کلید معنایی معتبر اشاره می‌کنند', () => {
  const status = read('src/lib/status.ts');
  const values = [...status.matchAll(/icon:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(values.length >= 30, `تعداد آیکن وضعیت: ${values.length}`);
  for (const value of values) {
    assert.ok(ICON_SEMANTIC_KEYS.includes(value), `«${value}» کلید معنایی معتبر نیست`);
  }
  assert.match(status, /import type \{ IconSemanticKey \}/);
  const badge = read('src/components/ui/StatusBadge.tsx');
  assert.match(badge, /<Icon semantic=\{meta\.icon\} size=\{13\}/);
  assert.match(badge, /<Icon semantic=\{icon\} size=\{13\}/);
});

/* ─────────── ۸. ناوبری و مصرف‌کننده‌ها ─────────── */
test('B8-ICON-08: ناوبری و پوسته‌ها از کلید معنایی استفاده می‌کنند', () => {
  const nav = read('src/lib/navigation.ts');
  const values = [...nav.matchAll(/icon:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(values.length >= 30, `تعداد آیکن ناوبری: ${values.length}`);
  for (const value of values) {
    assert.ok(ICON_SEMANTIC_KEYS.includes(value), `ناوبری: «${value}» معنایی نیست`);
  }
  assert.match(nav, /icon: IconSemanticKey/);
  const sidebar = read('src/components/layout/Sidebar.tsx');
  assert.match(sidebar, /<Icon semantic=\{item\.icon\} size=\{18\} filled=\{active\}/);
  assert.match(sidebar, /className="sidebar__icon"/);
  const shell = read('src/components/layout/AppShell.tsx');
  assert.match(shell, /<Icon semantic=\{item\.icon\} size=\{20\} filled=\{activeHref === item\.href\}/);
  const bottom = read('src/components/public/PublicBottomNav.tsx');
  assert.match(bottom, /<Icon semantic=\{item\.icon\} size=\{20\} filled=\{active\}/);
  const publicSide = read('src/components/public/SiteSidebar.tsx');
  assert.match(publicSide, /<Icon semantic=\{item\.icon\} size=\{17\}/);
});

/* ─────────── ۹. توکن‌ها و سبک‌ها ─────────── */
test('B8-ICON-09: اندازه‌ها و لحن‌های آیکن از توکن و کلاس مشترک می‌آیند', () => {
  const tokens = read('src/styles/tokens.css');
  for (const token of ['--icon-xs', '--icon-sm', '--icon-md', '--icon-lg', '--icon-xl']) {
    assert.ok(tokens.includes(`${token}:`), `توکن ${token} تعریف نشده`);
  }
  const css = read('src/styles/components.css');
  for (const tone of ['neutral', 'primary', 'success', 'warning', 'danger', 'info']) {
    assert.ok(css.includes(`.icon--tone-${tone}`), `لحن ${tone} تعریف نشده`);
  }
  assert.match(css, /\.icon--spin\s*\{/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  // هیچ رنگ خام hex در Icon.tsx نباشد.
  assert.ok(!/#[0-9a-fA-F]{6}/.test(read('src/components/ui/Icon.tsx')));
});

/* ─────────── ۱۰. داشبورد و کارت‌های آماری ─────────── */
test('B8-ICON-10: کارت‌های داشبورد از نگاشت معنایی مشترک استفاده می‌کنند', () => {
  const cards = read('src/lib/dashboard/cards.ts');
  const values = [...cards.matchAll(/icon:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(values.length >= 8);
  for (const value of values) {
    assert.ok(ICON_SEMANTIC_KEYS.includes(value), `کارت داشبورد: «${value}» معنایی نیست`);
  }
  const admin = read('src/components/admin/AdminPanels.tsx');
  assert.match(admin, /dashboardCardVisual\(card\.id\)/);
  assert.match(admin, /<Icon semantic=\{visual\.icon\} size=\{20\} filled \/>/);
  const customer = read('src/components/panel/CustomerDashboard.tsx');
  assert.match(customer, /dashboardCardVisual\(card\.id\)/);
  assert.match(customer, /stat__icon/);
});
