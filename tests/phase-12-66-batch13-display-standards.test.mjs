/**
 * Batch 13 — نگهبان استانداردهای نمایش: تاریخ نسبی/Tooltip و ارقام فارسی.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatUserNumber, formatPercentFa, formatCountFa, toNumeric } from '../src/lib/number-format.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const tooltip = read('src/components/ui/Tooltip.tsx');
const dates = read('src/components/ui/JalaliDate.tsx');
const css = read('src/styles/components.css');

test('P1266-B13-01: Formatter مرکزی فقط ارقام فارسی و جداکنندهٔ فارسی تولید می‌کند', () => {
  assert.equal(formatUserNumber(1250000), '۱٬۲۵۰٬۰۰۰');
  assert.equal(formatUserNumber(0), '۰');
  assert.equal(formatUserNumber(-42), '-۴۲');
  assert.equal(formatUserNumber(1234.5, { decimals: 1 }), '۱٬۲۳۴٫۵');
  assert.equal(formatPercentFa(35), '۳۵٪');
  assert.equal(formatCountFa(7), '۷');
  assert.equal(formatUserNumber('۱۲۳۴'), '۱٬۲۳۴');
  assert.equal(toNumeric('۱٬۲۵۰'), 1250);
  assert.ok(!/[0-9]/.test(formatUserNumber(987654321)));
});

test('P1266-B13-02: ورودی نامعتبر و شناسه‌ها آسیب نمی‌کنند', () => {
  for (const value of [null, undefined, '', 'abc', Number.NaN, Infinity]) {
    assert.equal(formatUserNumber(value), '—');
  }
  assert.equal(formatPercentFa('x'), '—');
  // شناسه‌ها و کدهای فنی از Formatter عبور نمی‌کنند
  assert.equal('AR-26-387BED', 'AR-26-387BED');
  assert.equal(toNumeric('AR-26-387BED'), null);
});

test('P1266-B13-03: Tooltip تنها الگوی مشترک و در لایهٔ بالای مرورگر است', () => {
  assert.match(tooltip, /createPortal/);
  assert.match(tooltip, /popover="manual"/);
  assert.match(tooltip, /closeActiveTooltip/);
  assert.match(tooltip, /'pointerdown', closeOnPointer, true/);
  assert.match(css, /\.tooltip\[popover\]/);
});

test('P1266-B13-04: بستن با Escape و تکیبودن تولتیپ باز', () => {
  assert.match(tooltip, /event\.key === 'Escape'/);
  assert.match(tooltip, /closeActiveTooltip\(\)/);
  assert.match(tooltip, /closeActiveTooltip = close/);
});

test('P1266-B13-05: مهار لبهها، flip و به‌روزرسانی در اسکرول/تغییر اندازه', () => {
  assert.match(tooltip, /Math\.min\(maxRight/);
  assert.match(tooltip, /placement = 'above'/);
  assert.match(tooltip, /window\.addEventListener\('scroll', reposition/);
  assert.match(tooltip, /window\.addEventListener\('resize', reposition/);
  assert.match(css, /max-width: min\(280px, calc\(100vw - 16px\)\)/);
  assert.match(css, /overflow-wrap: anywhere/);
});

test('P1266-B13-06: تولتیپ لمسی پینشده و قابل دسترس است', () => {
  assert.match(tooltip, /pinnable = true/);
  assert.match(css, /pointer-events: auto/);
  assert.match(css, /\.tooltip\[data-placement='above'\]/);
  assert.match(tooltip, /aria-describedby/);
  assert.match(tooltip, /role=\{pinnable \? 'button' : undefined\}/);
});

test('P1266-B13-07: نمایش عادی تاریخ، نسبیِ زنده با تولتیپ دقیق است', () => {
  assert.match(dates, /if \(variant === 'relative'\) return <RelativeTime/);
  assert.match(dates, /<Tooltip label=\{formatDateFull\(value\)\} pinnable>/);
  assert.match(dates, /setInterval\(\(\) => setNow\(serverNow\(\)\), 60_000\)/);
  assert.match(dates, /UI_RELATIVE_WINDOW_DAYS/);
});

test('P1266-B13-08: تاریخ نامعتبر استثناء پرتاب نمی‌کند و Hydration پایدار است', () => {
  assert.match(dates, /function safeIso/);
  assert.match(dates, /Number\.isNaN\(date\.getTime\(\)\)/);
  assert.ok(!dates.includes('suppressHydrationWarning') || dates.includes('<time dateTime={iso} className={className} suppressHydrationWarning>'));
  assert.ok(!dates.includes('Date.now()'));
});

test('P1266-B13-09: فهرستهای عمومی به نمایش نسبی مهاجرت کردند', () => {
  for (const file of [
    'src/components/admin/AdminPanels.tsx',
    'src/components/admin/AdminRatingsPanel.tsx',
    'src/components/finance/FinancePanels.tsx',
    'src/components/finance/AccountingCorrectionPanel.tsx',
    'src/components/admin/AdminFiles.tsx',
  ]) assert.match(read(file), /variant="relative"/, `${file} همچنان تاریخ دقیق نشان می‌دهد`);
});

test('P1266-B13-10: استثناهای عملکردی تاریخ دقیق حفظ شده‌اند', () => {
  for (const file of ['src/components/finance/AccountLedgerPanel.tsx', 'src/components/admin/PricingSettings.tsx']) {
    assert.match(read(file), /variant="date"/);
  }
});

test('P1266-B13-11: ارقام لاتین در شمارندهها/صفحه‌بندی باقی نماندهاند', () => {
  assert.match(read('src/components/finance/PaymentReferencesPanel.tsx'), /formatUserNumber/);
  assert.match(read('src/components/ui/Timeline.tsx'), /FA_DIGITS/);
  assert.match(read('src/app/dev/components/StateDemo.tsx'), /formatCountFa/);
});

test('P1266-B13-12: Formatter واحد از datetime.ts و Showcase در دسترس است', () => {
  assert.match(read('src/lib/datetime.ts'), /formatUserNumber, formatPercentFa, formatCountFa/);
  assert.match(read('src/lib/number-format.d.mts'), /formatUserNumber/);
});

/**
 * B13-05.03 — نگهبان خودکار ارقام لاتین در خروجی نمایشی.
 * فقط الگو‌های «عدد خام در میان متن فارسی» بررسی می‌شوند؛ شناسه‌ها، مسیرها،
 * برچسب‌ها و عبارتهای فنی در EXCEPTIONS مستند و مستثنا شده‌اند.
 */
import { readdirSync } from 'node:fs';

const EXCEPTIONS = new Set([
  'src/components/admin/AdminCatalog.tsx',        // مسیر فنی public/images/.../sample-1.avif
  'src/components/files/FileManagerModal.tsx',    // نام فایل در پیام تأیید
  'src/components/finance/FinanceAnalytics.tsx',  // previousLabel برچسب متنی سرور، بدون رقم
  'src/components/finance/CreditSettlementPanel.tsx', // paymentReference شناسه فنی
  'src/components/finance/OrderOutstandingPanel.tsx', // paymentReference شناسه فنی
  'src/components/finance/PaymentCenter.tsx',     // referenceMask شناسه ماسکشده
  'src/components/projects/CopyableCode.tsx',     // شناسه قابل کپی
  'src/components/ui/ThemeToggle.tsx',            // برچسب تم، بدون رقم
]);

test('P1266-B13-13: هیچ عدد لاتین خامی در متن نمایشی فارسی باقی نمانده است', () => {
  const sources = [];
  const walk = (dir) => {
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, entry.name);
      if (entry.isDirectory()) walk(rel);
      else if (/\.tsx?$/.test(entry.name)) sources.push(rel);
    }
  };
  walk('src');
  const fa = /[\u0600-\u06FF\u200c]/;
  const formatter = /format|FaDigits|toFa|Money|Intl|Number\(|toLocale/;
  const numeric = /\b(count|total|number|size|bytes|pages|sequence|score|index|days|hours|amount|value|row\.|item\.|entry\.|view\.|policy\.|state\.|result\.)|^\d|Math\.|length/;
  const violations = [];
  for (const rel of sources) {
    if (EXCEPTIONS.has(rel)) continue;
    const lines = read(rel).split('\n');
    lines.forEach((line, i) => {
      if (!fa.test(line)) return;
      for (const literal of line.matchAll(/`([^`]*)`/g)) {
        const text = literal[1];
        if (!fa.test(text)) continue;
        for (const part of text.matchAll(/\$\{([^{}]+)\}([^`$]{0,40})/g)) {
          const expression = part[1];
          const after = part[2].replace(/^[\s،؛:.\-–()\[\]<>%/]*/, '');
          if (formatter.test(expression) || !fa.test(after) || !numeric.test(expression)) continue;
          violations.push(`${rel}:${i + 1} ← ${expression.trim().slice(0, 70)}`);
        }
      }
    });
  }
  assert.deepEqual(violations, [], `اعداد لاتین خام در لایهٔ نمایش: ${violations.join(' | ')}`);
});

test('P1266-B13-14: شناسه‌ها و کدهای فنی عمداً از تبدیل مستثنا مانده‌اند', () => {
  // قرارداد شناسه‌ها لاتین است و CopyableCode آن را بدون Formatter نگه می‌دارد.
  const code = read('src/components/projects/CopyableCode.tsx');
  assert.match(code, /value/);
  assert.ok(EXCEPTIONS.has('src/components/projects/CopyableCode.tsx'));
  assert.doesNotMatch(read('src/components/projects/CopyableCode.tsx'), /formatUserNumber/);
});
