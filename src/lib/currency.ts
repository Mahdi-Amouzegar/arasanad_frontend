'use client';

/**
 * فاز ۱۲٫۵۴ — واحد پولی نمایش در رابط کاربری.
 *
 * ⚠️ قانون: مبالغ در دیتابیس و در همهٔ محاسبات، «واحد پایه» هستند. این ماژول
 *    فقط برای **نمایش** تبدیل می‌کند؛ هیچ مقدار ذخیره‌شده‌ای تغییر نمی‌کند.
 *    تبدیل برگشت‌پذیر است چون فقط تقسیم بر ضریب و گرد کردن به اعشار همان واحد
 *    انجام می‌شود و ورودی‌های فرم همیشه واحد پایه می‌مانند.
 */

import { useEffect, useState } from 'react';
import { DEFAULT_API_BASE_URL } from './config';

export interface CurrencyUnitView {
  code: string;
  name: string;
  symbol: string | null;
  factorToBase: number;
  decimals: number;
  isBase: boolean;
}

export interface CurrencyState {
  display: CurrencyUnitView | null;
  units: CurrencyUnitView[];
  ready: boolean;
}

const FALLBACK: CurrencyState = { display: null, units: [], ready: false };

let cache: CurrencyState = FALLBACK;
let inFlight: Promise<CurrencyState> | null = null;
const listeners = new Set<(state: CurrencyState) => void>();

function publish(next: CurrencyState) {
  cache = next;
  for (const listener of [...listeners]) listener(next);
}

async function load(): Promise<CurrencyState> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const response = await fetch(`${DEFAULT_API_BASE_URL}/site/currency`, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error('currency unavailable');
      const payload = await response.json();
      const data = payload?.data ?? {};
      const next: CurrencyState = {
        display: data.display ?? null,
        units: Array.isArray(data.units) ? data.units : [],
        ready: true,
      };
      publish(next);
      return next;
    } catch {
      publish({ ...FALLBACK, ready: true });
      return cache;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** وضعیت واحد نمایش؛ یک بار در کل صفحه بارگذاری می‌شود. */
export function useCurrency(): CurrencyState {
  const [state, setState] = useState<CurrencyState>(cache);

  useEffect(() => {
    listeners.add(setState);
    if (!cache.ready) void load();
    return () => {
      listeners.delete(setState);
    };
  }, []);

  return state;
}

/** بازخوانی اجباری پس از تغییر تنظیمات توسط مدیر. */
export function refreshCurrency(): void {
  void load();
}

/** تبدیل مبلغ پایه به مقدار نمایشی همان واحد. */
export function toDisplayAmount(baseAmount: number, unit: CurrencyUnitView | null): number {
  if (!unit || !Number.isFinite(baseAmount)) return baseAmount;
  const factor = unit.factorToBase > 0 ? unit.factorToBase : 1;
  const raw = baseAmount / factor;
  const scale = 10 ** Math.min(Math.max(unit.decimals, 0), 6);
  return Math.round(raw * scale) / scale;
}

/** قالب‌بندی عدد با رقم فارسی و اعشار همان واحد (بدون نام واحد). */
export function formatDisplayNumber(value: number, decimals: number): string {
  const digits = Math.min(Math.max(decimals, 0), 6);
  const fixed = digits > 0 ? value.toFixed(digits) : String(Math.round(value));
  const [whole, fraction] = fixed.split('.');
  const grouped = (whole ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  const text = fraction ? `${grouped}٫${fraction}` : grouped;
  return text.replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)] ?? digit);
}
