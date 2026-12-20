/**
 * بازتولید دادهٔ آیکن‌های Tabler از بستهٔ محلی (فقط زمان توسعه).
 *
 * ⚠️ این اسکریپت در زمان اجرا/بیلد فراخوانی نمی‌شود؛ خروجی آن
 *    (`src/lib/icons/tabler-outline.ts` و `tabler-filled.ts`) داخل مخزن
 *    نگهداری می‌شود تا سایت هیچ وابستگی خارجی یا CDN نداشته باشد.
 *
 * منبع: Tabler Icons (MIT) — E:\Image\Icons\Tabler Icons\tabler-icons-main
 * اجرا:  node tools/import-tabler-icons.mjs [--source=<path-to-icons-dir>]
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceArg = process.argv.find((a) => a.startsWith('--source='));
const SOURCE =
  sourceArg?.slice('--source='.length) ??
  'E:/Image/Icons/Tabler Icons/tabler-icons-main';
const ICONS_DIR = path.join(SOURCE, 'icons');
const OUT_DIR = path.join(root, 'src', 'lib', 'icons');

/** زیرمجموعهٔ منتخب outline — فقط آیکن‌های مصرفی یا رزرو‌شده در ICON_SEMANTICS. */
export const OUTLINE_ICONS = [
  // ناوبری و صفحات
  'layout-dashboard', 'clipboard-list', 'file-plus', 'activity', 'heartbeat', 'package',
  'truck-delivery', 'folder', 'files', 'messages', 'message', 'wallet', 'report-money',
  'credit-card', 'bell', 'user-circle', 'users', 'settings', 'receipt', 'file-invoice',
  'photo', 'presentation', 'database', 'shield-check', 'bell-ringing', 'book', 'notebook',
  'report-analytics', 'arrow-back-up', 'receipt-refund', 'scale', 'arrows-exchange',
  'alert-triangle', 'home', 'sparkles', 'help-circle', 'info-circle', 'phone', 'file-check',
  'calculator', 'login', 'logout', 'book-2', 'world', 'language', 'adjustments',
  'rosette', 'brand-telegram',
  // اقدامات
  'plus', 'pencil', 'writing', 'trash', 'download', 'upload', 'cloud-upload', 'search',
  'filter', 'refresh', 'copy', 'link', 'send', 'x', 'circle-x', 'circle-check', 'arrow-right',
  'check', 'inbox', 'arrow-forward-up', 'dots-vertical', 'eye', 'eye-off', 'external-link', 'printer',
  'device-floppy', 'pin', 'share-2', 'checks', 'menu-2',
  // وضعیت
  'clock', 'hourglass', 'progress', 'circle-dot', 'flag', 'history',
  // مالی
  'coins', 'chart-pie', 'chart-bar', 'building-bank', 'cash-banknote', 'cash', 'pig-money',
  'receipt-2', 'receipt-tax', 'currency-dollar', 'coin',
  // فایل‌ها
  'file-text', 'file', 'music', 'file-zip', 'archive', 'paperclip',
  // کاربران و امنیت
  'user', 'user-shield', 'user-off', 'user-check', 'lock', 'lock-access', 'shield-lock', 'key',
  'qrcode', 'camera',
  // پیام و اعلان
  'message-circle', 'mail',
  // تم و اتصال
  'sun', 'moon', 'device-desktop', 'device-mobile', 'wifi-off',
  // ناوبری جهت‌دار و کنترل‌های عمومی
  'chevron-down', 'chevron-up', 'chevron-right', 'chevron-left', 'star', 'calendar', 'loader-2',
  // گزارش‌ها و سوابق
  'clipboard-check', 'checklist', 'list-details', 'notes', 'file-analytics', 'file-dollar',
  'file-percent', 'report-search', 'file-certificate',
];

/** زیرمجموعهٔ منتخب filled — فقط برای حالت فعال/تأکید. */
export const FILLED_ICONS = [
  'layout-dashboard', 'clipboard-list', 'folder', 'files', 'messages', 'message', 'report-money',
  'credit-card', 'bell', 'settings', 'receipt', 'file-invoice', 'photo', 'presentation',
  'database', 'shield-check', 'bell-ringing', 'book', 'report-analytics', 'scale',
  'alert-triangle', 'home', 'sparkles', 'file-check', 'calculator', 'pencil', 'trash',
  'download', 'search', 'filter', 'copy', 'link', 'send', 'circle-x', 'circle-check',
  'dots-vertical', 'eye', 'external-link', 'pin', 'clock', 'hourglass', 'chart-pie',
  'cash-banknote', 'file-text', 'archive', 'user', 'lock', 'key', 'message-circle', 'mail',
  'sun', 'moon', 'device-desktop', 'chevron-down', 'chevron-right', 'menu-2', 'star',
  'calendar', 'camera', 'flag', 'coin', 'list-details', 'file-analytics', 'file-dollar',
  'file-percent', 'device-mobile', 'circle-dot', 'adjustments',
];

function readPaths(name, style) {
  const file = path.join(ICONS_DIR, style, `${name}.svg`);
  if (!existsSync(file)) {
    throw new Error(`آیکن «${name}» در ${style} پیدا نشد: ${file}`);
  }
  const svg = readFileSync(file, 'utf8');
  const withoutComments = svg.replace(/<!--[\s\S]*?-->/g, '');
  if (!/viewBox="0 0 24 24"/.test(withoutComments)) {
    throw new Error(`viewBox غیرمنتظره برای ${style}/${name}`);
  }
  const paths = [...withoutComments.matchAll(/<path\b[^>]*\bd="([^"]+)"/g)].map((m) => m[1]);
  if (paths.length === 0) throw new Error(`مسیر SVG برای ${style}/${name} یافت نشد`);
  const other = [...withoutComments.matchAll(/<(?!path\b)(?!svg\b)(?!\/svg\b)([a-zA-Z][\w-]*)/g)]
    .map((m) => m[1]);
  if (other.length > 0) {
    throw new Error(`عنصر غیر path در ${style}/${name}: ${[...new Set(other)].join(', ')}`);
  }
  return paths;
}

function build(style, names) {
  const unique = [...new Set(names)];
  const entries = unique.map((name) => [name, readPaths(name, style)]);
  return entries;
}

function toTs(entries, style) {
  const header = `/**
 * ⚠️ فایل تولیدشده — دستی ویرایش نکنید.
 * منبع: Tabler Icons (MIT) — https://github.com/tabler/tabler-icons
 * بازتولید: node tools/import-tabler-icons.mjs
 * سبک: ${style} — viewBox 0 0 24 24
 */
`;
  const body = entries
    .map(([name, paths]) => {
      const key = /^[a-z][a-z0-9-]*$/.test(name) ? `'${name}'` : name;
      const list = paths.map((d) => `    ${JSON.stringify(d)}`).join(',\n');
      return `  ${key}: [\n${list},\n  ],`;
    })
    .join('\n');
  const constName = style === 'outline' ? 'TABLER_OUTLINE' : 'TABLER_FILLED';
  return `${header}export const ${constName} = {\n${body}\n} as const satisfies Record<string, readonly string[]>;\n\nexport type ${style === 'outline' ? 'TablerOutlineName' : 'TablerFilledName'} = keyof typeof ${constName};\n`;
}

mkdirSync(OUT_DIR, { recursive: true });
const outline = build('outline', OUTLINE_ICONS);
const filled = build('filled', FILLED_ICONS);

writeFileSync(path.join(OUT_DIR, 'tabler-outline.ts'), toTs(outline, 'outline'), 'utf8');
writeFileSync(path.join(OUT_DIR, 'tabler-filled.ts'), toTs(filled, 'filled'), 'utf8');

const licenseFile = path.join(SOURCE, 'LICENSE');
if (existsSync(licenseFile)) {
  copyFileSync(licenseFile, path.join(OUT_DIR, 'TABLER-LICENSE.txt'));
}

console.log(
  `✓ ${outline.length} outline + ${filled.length} filled آیکن در ${path.relative(root, OUT_DIR)} نوشته شد`,
);
