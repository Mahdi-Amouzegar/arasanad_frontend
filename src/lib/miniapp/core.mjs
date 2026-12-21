/**
 * Stage 10 / Subphase 19 — pure helpers for the Telegram Mini App shell.
 *
 * English comments are intentional: the Persian typography validator scans
 * every source file. All user-visible strings are Persian with real ZWNJ.
 *
 * No React, no DOM, no fetch — safe to run in node:test.
 */

export const MINIAPP_VIEWS = ['dashboard', 'analytics', 'customers', 'orders', 'settlements'];

/** Telegram puts the signed initData inside the launch hash as tgWebAppData. */
export function parseInitDataFromHash(hash) {
  if (typeof hash !== 'string' || !hash.startsWith('#') || hash.length < 2) return null;
  const raw = hash.slice(1);
  if (!raw) return null;
  try {
    const params = new URLSearchParams(raw);
    const value = params.get('tgWebAppData');
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Prefer the SDK value when Telegram WebApp is actually present; otherwise
 * fall back to the launch hash. Never read identity from query parameters.
 */
export function resolveInitData(webAppInitData, hash) {
  if (typeof webAppInitData === 'string' && webAppInitData.trim()) return webAppInitData.trim();
  return parseInitDataFromHash(hash);
}

/** Parse optional tgWebAppThemeParams JSON from the launch hash; colors only. */
export function parseThemeFromHash(hash) {
  if (typeof hash !== 'string' || !hash.startsWith('#') || hash.length < 2) return null;
  const raw = hash.slice(1);
  try {
    const params = new URLSearchParams(raw);
    const themeRaw = params.get('tgWebAppThemeParams');
    if (!themeRaw) return null;
    const parsed = JSON.parse(themeRaw);
    if (!parsed || typeof parsed !== 'object') return null;
    const safe = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)) safe[key] = value;
    }
    return Object.keys(safe).length > 0 ? safe : null;
  } catch {
    return null;
  }
}

export function isSafeTelegramColor(value) {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
}

/** Shape check before sending anything to the backend (server re-validates). */
export function looksLikeInitData(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < 20 || trimmed.length > 8192) return false;
  return trimmed.includes('hash=') && trimmed.includes('auth_date=') && trimmed.includes('user=');
}

export const ANALYTICS_METRICS = [
  { value: 'payments', label: 'پرداخت قطعی' },
  { value: 'orders', label: 'سفارش‌ها' },
  { value: 'cancelled', label: 'لغوشده' },
];

export function metricLabel(metric) {
  return ANALYTICS_METRICS.find((item) => item.value === metric)?.label ?? 'پرداخت قطعی';
}

export function formatPercentFa(percent) {
  if (percent === null || percent === undefined || !Number.isFinite(Number(percent))) return '—';
  const value = Number(percent);
  const abs = Math.abs(value);
  const rounded = Math.round(abs * 10) / 10;
  const text = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(rounded);
  if (value > 0) return `+${text}٪`;
  if (value < 0) return `−${text}٪`;
  return `${text}٪`;
}

export function clampPeriodIndex(next, count) {
  const max = Math.max(0, Number(count) - 1);
  const value = Number.isFinite(Number(next)) ? Math.trunc(Number(next)) : 0;
  if (value < 0) return 0;
  if (value > max) return max;
  return value;
}

/** Build the analytics query string shared with the website filter contract. */
export function buildAnalyticsQuery({ metric, from, to, customerIds } = {}) {
  const params = new URLSearchParams();
  if (metric) params.set('metric', metric);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  if (Array.isArray(customerIds) && customerIds.length > 0) {
    params.set('customerIds', customerIds.join(','));
  }
  return params.toString();
}

/** Percentage width for the monthly bar chart; always clamped to 0..100. */
export function barWidthPercent(value, max) {
  const v = Number(value);
  const m = Number(max);
  if (!Number.isFinite(v) || !Number.isFinite(m) || m <= 0 || v <= 0) return 0;
  return Math.max(2, Math.min(100, Math.round((v / m) * 100)));
}
