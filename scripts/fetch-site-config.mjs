/**
 * Build-time snapshot of public site config.
 *
 * Phase 12.3.A: the browser no longer calls api.arasanad.ir for this config,
 * because that host is unreachable for visitors inside Iran without a VPN.
 * This script refreshes public/site-config.json during `npm run build`; if the
 * API is unreachable in CI, the committed snapshot is kept as a safe fallback.
 */

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const OUTPUT = fileURLToPath(new URL('../public/site-config.json', import.meta.url));
const API_URL = 'https://api.arasanad.ir/api/v1/site/config';

/** Phase 12.37 fallback only; real values come from the DB-backed API. */
const DEFAULT_CONTACT = {
  title: 'آراسند',
  description: 'خدمات تایپ تخصصی، ویرایش، صفحه\u200cآرایی و آماده\u200cسازی حرفه\u200cای اسناد دانشگاهی، اداری و تجاری.',
  hours: 'هر روز، ۸ الی ۱۳ و ۱۷ الی ۲۱',
  address: '',
  email: 'mhdamouz@gmail.com',
  phone: '۰۹۳۶۴۲۷۲۸۹۹',
  channels: [
    { key: 'telegram', label: 'تلگرام', value: '@mehdi_amouz', href: 'https://t.me/mehdi_amouz', icon: 'send', external: true },
    { key: 'bale', label: 'بله', value: '@mehdi_amouz', href: 'https://ble.ir/mehdi_amouz', icon: 'message', external: true },
    { key: 'phone', label: 'تلفن', value: '۰۹۳۶۴۲۷۲۸۹۹', href: 'tel:+989364272899', icon: 'card' },
    { key: 'email', label: 'ایمیل', value: 'mhdamouz@gmail.com', href: 'mailto:mhdamouz@gmail.com', icon: 'receipt' },
    { key: 'typeiran', label: 'پنل کاربری تایپیران', value: 'ورود به پنل', linkText: 'ورود به پنل', href: 'https://typeiran.com/user/18673', icon: 'user', external: true },
  ],
};

// فاز ۱۲٫۳۱: هنگام دردسترس نبودن API، اسنپشات موجود (شامل `order`) دقیقاً
// حفظ می‌شود. مقدارهای پیش‌فرض خروجی فقط از بکند می‌آیند و در فرانت تکرار
// نمی‌شوند؛ نوشتن Fallback بدون `order` چکباکسهای تیزپا را ناپدید می‌کرد.
async function committedSnapshot() {
  try {
    const parsed = JSON.parse(await readFile(OUTPUT, 'utf8'));
    if (parsed && typeof parsed === 'object') {
      return { ...parsed, contact: normalizeContact(parsed.contact) ?? DEFAULT_CONTACT };
    }
  } catch {
    /* فایل موجود نیست یا قابلخواندن نیست */
  }
  return {
    adminTelegram: 'mehdi_amouz',
    botUsername: 'ArasanadBot',
    contact: DEFAULT_CONTACT,
  };
}

/** fetch فقط هدرها را پوشش می‌دهد؛ خواندن بدنه هم نیاز به مهلت جدا دارد. */
function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timeout`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

function isHandle(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_]{3,32}$/.test(value);
}

function asText(value) {
  return typeof value === 'string' ? value : '';
}

function normalizeContact(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const channels = Array.isArray(raw.channels)
    ? raw.channels.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const key = asText(item.key);
      const label = asText(item.label);
      const value = asText(item.value);
      const href = asText(item.href);
      if (!key || !label || !value || !href) return [];
      const linkText = asText(item.linkText).trim();
      return [{
        key,
        label,
        value,
        href,
        icon: asText(item.icon) || 'message',
        ...(item.external === true ? { external: true } : {}),
        ...(linkText ? { linkText } : {}),
      }];
    })
    : [];
  if (channels.length === 0) return null;
  return {
    title: asText(raw.title),
    description: asText(raw.description),
    hours: asText(raw.hours),
    address: asText(raw.address),
    email: asText(raw.email),
    phone: asText(raw.phone),
    channels,
  };
}

let next = await committedSnapshot();
try {
  const response = await withTimeout(
    fetch(API_URL, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(6000) }),
    6000,
    'fetch',
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = JSON.parse(await withTimeout(response.text(), 6000, 'body'));
  const data = payload?.data ?? {};
  const adminTelegram = String(data.adminTelegram ?? '').replace(/^@/, '');
  const botUsername = String(data.botUsername ?? '').replace(/^@/, '');
  const allowed = Array.isArray(data.order?.allowedOutputFormats)
    ? data.order.allowedOutputFormats.filter((value) => typeof value === 'string')
    : [];
  const preferred = data.order?.defaultOutputFormat;
  const designPresetId = typeof data.defaultDesignPresetId === 'string'
    ? data.defaultDesignPresetId
    : '';
  const design = data.designDefaults;
  const validDesign = design && (design.mode === 'standard' || design.mode === 'custom')
    && (design.mode === 'custom' || (typeof design.presetId === 'string' && design.presetId
      && design.spec && typeof design.spec === 'object' && !Array.isArray(design.spec)
      && Object.keys(design.spec).length > 0));
  const contact = normalizeContact(data.contact) ?? next.contact ?? DEFAULT_CONTACT;
  if (isHandle(adminTelegram) && isHandle(botUsername) && allowed.length > 0
      && typeof preferred === 'string' && allowed.includes(preferred) && validDesign) {
    next = {
      adminTelegram,
      botUsername,
      // فاز ۱۲٫۳۲-D: همان پیش‌فرض مرکزی طراحی که بکند منتشر می‌کند.
      ...(designPresetId ? { defaultDesignPresetId: designPresetId } : {}),
      designDefaults: {
        mode: design.mode,
        presetId: typeof design.presetId === 'string' ? design.presetId : null,
        presetName: typeof design.presetName === 'string' ? design.presetName : null,
        spec: design.spec && typeof design.spec === 'object' && !Array.isArray(design.spec) ? design.spec : null,
        available: design.available === true,
      },
      order: { defaultOutputFormat: preferred, allowedOutputFormats: allowed },
      // فاز ۱۲٫۳۷: مرجع واحد اطلاعات سایت و تماس از D1.
      contact,
    };
  } else {
    console.warn('[site-config] unexpected API payload; keeping committed snapshot');
  }
} catch (error) {
  console.warn(`[site-config] API unavailable, keeping committed snapshot: ${error.message}`);
}

await writeFile(OUTPUT, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
console.log(`[site-config] wrote ${OUTPUT} for @${next.adminTelegram} (default ${next.order?.defaultOutputFormat ?? 'from snapshot'})`);
