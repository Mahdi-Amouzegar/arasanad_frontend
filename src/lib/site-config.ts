'use client';

import { useEffect, useState } from 'react';
import type { IconName } from '@/components/ui/Icon';
import { asset } from './config';
import { API_BASE } from './api';

/**
 * پیکربندی عمومی سایت از همان‌دامنه خوانده می‌شود (`/site-config.json`).
 *
 * فاز ۱۲٫۳۰-A: اسکریپت `prebuild` علاوه بر هندل‌تلگرام، شیء `order` را نیز از
 * مرجع مرکزی بکند (`GET /site/config`) در همین‌پرونده می‌نویسد. بنابراین نه
 * پیش‌فرض خروجی و نه فهرست فرمت‌های مجاز در کد فرانت هاردکد نمی‌شوند.
 *
 * فاز ۱۲٫۳۷: همان اسنپشات حاوی بلوک `contact` از مرجع واحد D1 است.
 */

export interface SiteOrderConfig {
  defaultOutputFormat: string;
  allowedOutputFormats: string[];
}

/** Phase 12.37: public channel from the single D1 source. */
export interface SiteContactChannel {
  key: string;
  label: string;
  value: string;
  href: string;
  icon: IconName;
  external?: boolean;
  /** فاز ۱۲٫۶۶-۳: متن لینک وقتی `value` نباید همان متن لینک باشد. */
  linkText?: string;
}

export interface SiteContact {
  title: string;
  description: string;
  hours: string;
  address: string;
  email: string;
  phone: string;
  channels: SiteContactChannel[];
}

export interface SiteDesignDefaults {
  mode: 'standard' | 'custom';
  presetId: string | null;
  presetName: string | null;
  spec: Record<string, unknown> | null;
  available: boolean;
}

interface SiteConfigResponse {
  adminTelegram: string | null;
  botUsername?: string | null;
  order?: Partial<SiteOrderConfig>;
  defaultDesignPresetId?: string | null;
  designDefaults?: Partial<SiteDesignDefaults>;
  contact?: Partial<SiteContact>;
}

export interface SiteConfig {
  adminTelegram: string | null;
  botUsername: string | null;
  order: SiteOrderConfig;
  defaultDesignPresetId: string;
  designDefaults: SiteDesignDefaults | null;
  contact: SiteContact;
}

const FALLBACK_ICONS: Record<string, IconName> = {
  telegram: 'send', bale: 'message', phone: 'card', email: 'receipt', typeiran: 'user',
};

/** Used only when a previously built snapshot does not contain `contact`. */
const FALLBACK_CONTACT: SiteContact = {
  title: 'آراسند',
  description:
    'خدمات تایپ تخصصی، ویرایش، صفحه‌آرایی و آماده‌سازی حرفه‌ای اسناد دانشگاهی، اداری و تجاری.',
  hours: 'هر روز، ۸ الی ۱۳ و ۱۷ الی ۲۱',
  address: '',
  email: 'mhdamouz@gmail.com',
  phone: '۰۹۳۶۴۲۷۲۸۹۹',
  channels: [
    { key: 'telegram', label: 'تلگرام', value: '@mehdi_amouz', href: 'https://t.me/mehdi_amouz', icon: 'send', external: true },
    { key: 'bale', label: 'بله', value: '@mehdi_amouz', href: 'https://ble.ir/mehdi_amouz', icon: 'message', external: true },
    { key: 'phone', label: 'تلفن', value: '۰۹۳۶۴۲۷۲۸۹۹', href: 'tel:+989364272899', icon: 'card' },
    { key: 'email', label: 'ایمیل', value: 'mhdamouz@gmail.com', href: 'mailto:mhdamouz@gmail.com', icon: 'receipt' },
    {
      // فاز ۱۲٫۶۶-۳: نمایش انسانی «پنل کاربری تایپیران: ورود به پنل»؛
      // آدرس خام فقط در `href` است و در رابط چاپ نمی‌شود.
      key: 'typeiran', label: 'پنل کاربری تایپیران', value: 'ورود به پنل',
      linkText: 'ورود به پنل',
      href: 'https://typeiran.com/user/18673', icon: 'user', external: true,
    },
  ],
};

const STATIC_CONFIG_URL = asset('/site-config.json');

let cached: SiteConfig | null = null;
let inFlight: Promise<SiteConfig | null> | null = null;

function parseContact(raw: Partial<SiteContact> | undefined): SiteContact {
  if (!raw || !Array.isArray(raw.channels) || raw.channels.length === 0) return FALLBACK_CONTACT;
  const text = (value: unknown): string => (typeof value === 'string' ? value : '');
  const channels: SiteContactChannel[] = raw.channels.flatMap((item) => {
    const key = text(item?.key);
    const label = text(item?.label);
    const value = text(item?.value);
    const href = text(item?.href);
    if (!key || !label || !value || !href) return [];
    return [{
      key, label, value, href,
      icon: FALLBACK_ICONS[key] ?? 'message',
      ...(item?.external === true ? { external: true } : {}),
      ...(typeof item?.linkText === 'string' && item.linkText.trim()
        ? { linkText: item.linkText.trim() }
        : {}),
    }];
  });
  if (channels.length === 0) return FALLBACK_CONTACT;
  return {
    title: text(raw.title) || FALLBACK_CONTACT.title,
    description: text(raw.description) || FALLBACK_CONTACT.description,
    hours: text(raw.hours) || FALLBACK_CONTACT.hours,
    address: text(raw.address),
    email: text(raw.email),
    phone: text(raw.phone),
    channels,
  };
}

function parseDesignDefaults(raw: Partial<SiteDesignDefaults> | undefined): SiteDesignDefaults | null {
  if (!raw || (raw.mode !== 'standard' && raw.mode !== 'custom')) return null;
  const spec = raw.spec && typeof raw.spec === 'object' && !Array.isArray(raw.spec)
    ? raw.spec as Record<string, unknown> : null;
  const presetId = typeof raw.presetId === 'string' && raw.presetId ? raw.presetId : null;
  const validPreset = presetId !== null && spec !== null && Object.keys(spec).length > 0;
  return {
    mode: raw.mode,
    presetId,
    presetName: typeof raw.presetName === 'string' ? raw.presetName : null,
    spec,
    available: raw.available === true && (raw.mode === 'custom' || validPreset),
  };
}

function parseConfig(data: SiteConfigResponse): SiteConfig {
  const allowed = Array.isArray(data.order?.allowedOutputFormats)
    ? data.order.allowedOutputFormats.filter((item): item is string => typeof item === 'string')
    : [];
  const requested = data.order?.defaultOutputFormat;
  return {
    adminTelegram: typeof data.adminTelegram === 'string' ? data.adminTelegram : null,
    botUsername: typeof data.botUsername === 'string' ? data.botUsername : null,
    order: {
      defaultOutputFormat: typeof requested === 'string' && allowed.includes(requested)
        ? requested
        : (allowed[0] ?? ''),
      allowedOutputFormats: allowed,
    },
    defaultDesignPresetId: typeof data.defaultDesignPresetId === 'string' ? data.defaultDesignPresetId : '',
    designDefaults: parseDesignDefaults(data.designDefaults),
    contact: parseContact(data.contact),
  };
}

async function fetchConfig(url: string, timeoutMs: number): Promise<SiteConfig> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`site config: ${response.status}`);
  const payload = await response.json() as SiteConfigResponse & { data?: SiteConfigResponse };
  return parseConfig(payload.data ?? payload);
}

function loadSiteConfig(): Promise<SiteConfig | null> {
  if (cached) return Promise.resolve(cached);
  if (inFlight) return inFlight;

  // فاز ۱۲٫۶۶-۱۰: تنظیم زنده از همان Site Config؛ Snapshot هم‌دامنه فقط Fallback امن است.
  inFlight = fetchConfig(`${API_BASE}/site/config`, 4000)
    .then((value) => { cached = value; return value; })
    .catch(() => fetchConfig(STATIC_CONFIG_URL, 4000))
    .then((value) => { cached = value; return value; })
    .catch(() => {
      inFlight = null;
      return null;
    });

  return inFlight;
}

/** Backward-compatible alias for older consumers. */
function loadAdminTelegram(): Promise<SiteConfig | null> {
  return loadSiteConfig();
}

if (typeof window !== 'undefined') void loadAdminTelegram();

/** For consumers that only need the admin Telegram handle. */
export function useAdminTelegram(fallback: string): string {
  return (useSiteConfig(fallback).adminTelegram ?? fallback).replace(/^@/, '');
}

/** Central read access to the normalized site configuration. */
export function useSiteConfig(adminFallback: string): SiteConfig {
  const initial = cached;
  const [config, setConfig] = useState<SiteConfig>({
    adminTelegram: (initial?.adminTelegram ?? adminFallback).replace(/^@/, ''),
    botUsername: initial?.botUsername ?? null,
    order: initial?.order ?? { defaultOutputFormat: '', allowedOutputFormats: [] },
    defaultDesignPresetId: initial?.defaultDesignPresetId ?? '',
    designDefaults: initial?.designDefaults ?? null,
    contact: initial?.contact ?? FALLBACK_CONTACT,
  });

  useEffect(() => {
    let alive = true;
    void loadSiteConfig().then((value) => {
      if (!alive || !value) return;
      setConfig({
        ...value,
        adminTelegram: value.adminTelegram
          ? value.adminTelegram.replace(/^@/, '')
          : adminFallback.replace(/^@/, ''),
      });
    });
    return () => {
      alive = false;
    };
  }, [adminFallback]);

  return config;
}

/** The one public site/contact source used by footer, contact page and sidebar. */
export function useSiteContact(): SiteContact {
  return useSiteConfig('').contact;
}
