/**
 * لایه‌ی ارتباط با API.
 *
 * ⚠️ آدرس پیش‌فرض فقط در یک نقطه تعریف می‌شود: `DEFAULT_API_BASE_URL`
 *    در `src/lib/config.ts` (= `https://api.arasanad.ir/api/v1`).
 * ⚠️ `NEXT_PUBLIC_API_BASE_URL` فقط پوشش اختیاری است (مثلاً استقرار آزمایشی)
 *    و در workflow استقرار عمداً تزریق نمی‌شود؛ بنابراین همیشه مرجع بالا
 *    استفاده می‌شود. گارد `postbuild.mjs` هر نشانی قدیمی تزریقشده را در
 *    خروجی شناسایی و بیلد را با پیام روشن متوقف می‌کند.
 */

import { DEFAULT_API_BASE_URL } from './config';
import { noteRequestOutcome } from './connectivity/index.mjs';

const DEFAULT_BASE = DEFAULT_API_BASE_URL;

/**
 * ⚠️ شرط صریح «غیرخالی» لازم است، نه `??`:
 *    برخی محیطها متغیر تعریف‌نشده را به‌صورت رشته‌ی خالی تزریق می‌کنند و
 *    `??` رشته‌ی خالی را معتبر می‌داند — نتیجه: آدرس نسبی و درخواست
 *    به خود سایت (خطای ۴۰۵).
 */
const RAW_BASE = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();

export const API_BASE = (RAW_BASE && RAW_BASE.length > 0 ? RAW_BASE : DEFAULT_BASE).replace(
  /\/+$/,
  '',
);

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

interface Envelope<T> {
  ok: boolean;
  data: T | null;
  error: { code: string; message: string } | null;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
}

/**
 * فاز ۱۲٫۴۴: لغو درخواست (تغییر صفحه، بستن تب، مهلت) هیچ چیزی درباره‌ی
 * وضعیت شبکه نمی‌گوید و نباید به‌عنوان «آفلاین» ثبت شود.
 */
function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  return (error as { name?: unknown } | null)?.name === 'AbortError';
}

/**
 * فراخوانی API با پاک‌سازی پاکت پاسخ.
 * @throws ApiError برای خطاهای شبکه، HTTP و پاسخ ناموفق
 */
export async function apiRequest<T>(
  path: string,
  { method = 'GET', body, token, signal }: ApiRequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    // ⚠️ نتیجه به کتابخانه‌ی اتصال گزارش می‌شود؛ هیچ تست اتصال
    //    جداگانه‌ای در لایه‌های دیگر تکرار نمی‌شود.
    noteRequestOutcome({ ok: true });
  } catch (error) {
    const aborted = isAbortError(error, signal);
    noteRequestOutcome({
      ok: false,
      reason: aborted ? 'request-aborted' : 'api-request-failed',
      transient: aborted,
    });
    throw new ApiError(
      'NETWORK',
      'ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کنید. در صورت نیاز از ابزار‌های تغییر IP استفاده کنید.',
      0,
    );
  }

  let payload: Envelope<T> | null = null;
  try {
    payload = (await response.json()) as Envelope<T>;
  } catch {
    payload = null;
  }

  if (!payload) {
    throw new ApiError('BAD_RESPONSE', 'پاسخ سرور قابل خواندن نبود', response.status);
  }

  if (!response.ok || !payload.ok || payload.data === null) {
    const code = payload.error?.code ?? 'UNKNOWN';
    const message = payload.error?.message ?? 'خطای نامشخص رخ داد';
    throw new ApiError(code, message, response.status);
  }

  return payload.data;
}

/**
 * فاز ۱۰ (O-99): درخواست شرطی پایش. وقتی نسخه سرور همان ETag ذخیره‌شده
 * باشد، پاسخ ۳۰۴ بدون بدنه است و هیچ بار JSON به شبکه تحمیل نمی‌شود.
 * کش مرورگر عمداً `no-store` است تا نسخه فقط در حافظه همین تب نگهداری شود.
 */
export interface ConditionalGetResult<T> {
  notModified: boolean;
  data: T | null;
  etag: string | null;
}

export async function apiConditionalGet<T>(
  path: string,
  {
    token,
    etag,
    signal,
  }: { token?: string | null; etag?: string | null; signal?: AbortSignal } = {},
): Promise<ConditionalGetResult<T>> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (etag) headers['If-None-Match'] = etag;

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: 'GET',
      headers,
      signal,
      cache: 'no-store',
    });
    noteRequestOutcome({ ok: true });
  } catch (error) {
    const aborted = isAbortError(error, signal);
    noteRequestOutcome({
      ok: false,
      reason: aborted ? 'request-aborted' : 'api-request-failed',
      transient: aborted,
    });
    throw new ApiError('NETWORK', 'ارتباط با سرور برقرار نشد', 0);
  }

  const responseEtag = response.headers.get('ETag') ?? etag ?? null;
  if (response.status === 304) {
    return { notModified: true, data: null, etag: responseEtag };
  }
  if (!response.ok) {
    throw new ApiError('BAD_RESPONSE', 'پاسخ سرور قابل خواندن نبود', response.status);
  }
  let payload: Envelope<T> | null = null;
  try {
    payload = (await response.json()) as Envelope<T>;
  } catch {
    payload = null;
  }
  if (!payload || !payload.ok || payload.data === null) {
    throw new ApiError(
      payload?.error?.code ?? 'BAD_RESPONSE',
      payload?.error?.message ?? 'پاسخ سرور قابل خواندن نبود',
      response.status,
    );
  }
  return { notModified: false, data: payload.data, etag: responseEtag };
}

/* ─────────────────────── شناسه‌ی دستگاه ─────────────────────── */

const DEVICE_KEY = 'arasanad_device_id';

/** شناسه‌ی پایدار دستگاه (در مرورگر) */
export function getDeviceId(): string {
  if (typeof window === 'undefined') return '';
  const existing = window.localStorage.getItem(DEVICE_KEY);
  if (existing) return existing;

  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `dev-${Math.random().toString(36).slice(2)}`;

  window.localStorage.setItem(DEVICE_KEY, id);
  return id;
}

/** نام تقریبی دستگاه برای نمایش در فهرست نشست‌ها */
export function getDeviceName(): string {
  if (typeof window === 'undefined') return 'دستگاه';
  const ua = window.navigator.userAgent;
  if (/android/i.test(ua)) return 'اندروید';
  if (/iphone|ipad|ipod/i.test(ua)) return 'آیفون';
  if (/windows/i.test(ua)) return 'ویندوز';
  if (/mac os/i.test(ua)) return 'مک';
  if (/linux/i.test(ua)) return 'لینوکس';
  return 'مرورگر';
}
