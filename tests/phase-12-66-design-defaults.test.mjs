/** نگهبان‌های قرارداد بستهٔ ۴؛ اجرای سبک و بدون مرورگر. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BACKEND = join(ROOT, '..', 'arasanad_backend');
const read = (base, rel) => readFileSync(join(base, rel), 'utf8');

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? sourceFiles(full) : [full];
  }).filter((file) => /\.(ts|tsx|mjs|js)$/.test(file));
}

test('P1266-FD01: هیچ نسخهٔ ثابت مستقل طراحی در Frontend باقی نمی‌ماند', () => {
  const offenders = sourceFiles(join(ROOT, 'src')).filter((file) => readFileSync(file, 'utf8').includes('DEFAULT_DESIGN_SPEC'));
  assert.deepEqual(offenders, []);
});

test('P1266-FD02: سایت و تیزپا پیش‌فرض زندهٔ Site Config را مصرف می‌کنند', () => {
  const config = read(ROOT, 'src/lib/site-config.ts');
  assert.match(config, /designDefaults/);
  assert.match(config, /API_BASE\}\/site\/config/);
  assert.match(config, /cache:\s*'no-store'/);
  const form = read(ROOT, 'src/components/projects/ProjectNewForm.tsx');
  assert.match(form, /designDefaults\?\.spec/);
  assert.match(form, /designUnavailable/);
  const tizpa = read(ROOT, 'src/components/tizpa/TizpaLauncher.tsx');
  assert.match(tizpa, /designDefaults/);
  assert.match(tizpa, /پیش‌فرض طراحی از سرور دریافت نشد/);
});

test('P1266-FD03: هر سه مسیر از Snapshot سرور و مسیر مشترک استفاده می‌کنند', { skip: !existsSync(BACKEND) }, () => {
  const projects = read(BACKEND, 'src/routes/projects.ts');
  assert.match(projects, /resolveDesignSnapshot\(c\.env\.DB/);
  assert.match(projects, /designSpecJson: designSnapshot\.specJson/);
  const tizpa = read(BACKEND, 'src/routes/tizpa.ts');
  assert.match(tizpa, /getDefaultDesignMode/);
  assert.doesNotMatch(tizpa, /TIZPA_DEFAULTS\.designMode/);
  const telegram = read(BACKEND, 'src/lib/telegram-bot.ts');
  assert.match(telegram, /getDefaultDesignMode/);
  assert.match(telegram, /createProjectWithSideEffects/);
  assert.doesNotMatch(telegram, /TIZPA_DEFAULTS\.designMode/);
});

test('P1266-FD04: کارت مستقل مدیریت الگو و فیلدهای واقعی در تنظیمات حاضرند', () => {
  const panels = read(ROOT, 'src/components/admin/AdminPanels.tsx');
  assert.match(panels, /<DesignDefaultsCard\s*\/>/);
  assert.match(panels, /<AdminDesignPresets\s*\/>/);
  const catalog = read(ROOT, 'src/components/admin/AdminCatalog.tsx');
  for (const field of ['marginsTop', 'marginsBottom', 'marginsLeft', 'marginsRight', 'paragraphIndent']) {
    assert.ok(catalog.includes(field), field);
  }
  assert.match(catalog, /reset: true/);
  assert.match(catalog, /displayName/);
});

test('P1266-FD05: نام فارسی فقط نمایشی است و Snapshot تورفتگی را نشان می‌دهد', () => {
  const labels = read(ROOT, 'src/components/projects/ui-utils.ts');
  assert.match(labels, /azad:\s*'دانشگاه آزاد'/);
  const snapshot = read(ROOT, 'src/components/projects/DesignSpecSnapshot.tsx');
  assert.match(snapshot, /paragraphIndent:\s*'تورفتگی'/);
  const script = read(ROOT, 'scripts/fetch-site-config.mjs');
  assert.match(script, /designDefaults:\s*\{/);
});
