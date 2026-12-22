'use client';

/**
 * آداپتور ری‌اکت — اختیاری و جدا از هسته.
 *
 * ⚠️ هسته‌ی کتابخانه هیچ importای از react ندارد؛ پروژه‌های دیگر
 *    (Vue، Svelte یا vanilla) می‌توانند مستقیماً از `subscribeNetwork`
 *    و `subscribeServerTime` استفاده کنند.
 */

import { useEffect, useSyncExternalStore } from 'react';
import {
  getNetworkSnapshot,
  getServerTimeSnapshot,
  NETWORK_SSR_SNAPSHOT,
  SERVER_TIME_SSR_SNAPSHOT,
  subscribeNetwork,
  subscribeServerTime,
  syncServerTime,
  type NetworkSnapshot,
  type ServerTimeSnapshot,
} from './index.mjs';

/**
 * Batch 12 / B12-02.03 — عکس سرور باید ثابت و منجمد باشد.
 * ⚠️ پیش از این `getServerSnapshot` همان گتر زندهٔ انبار بود؛ چون
 *    `ConnectivityBootstrap` انبارها را در `useEffect` و حین Hydration تغییر
 *    می‌داد، فراخوانی دوبارهٔ ری‌اکت از عکس «سرور» نتیجهای متفاوت از HTML
 *    استاتیک SSR می‌داد و خطای تصادفی #418 در مسیرهای کاملاً نامرتبط رخ می‌داد.
 *    اکنون نخستین رندر کلاینت دقیقاً همان عکس SSR است و تغییرات انبار فقط
 *    پس از Hydration و از طریق subscribe اعمال می‌شوند.
 */
const serverSnapshot = () => NETWORK_SSR_SNAPSHOT;
const timeServerSnapshot = () => SERVER_TIME_SSR_SNAPSHOT;

/** وضعیت زنده‌ی شبکه برای هر کامپوننت. */
export function useNetworkStatus(): NetworkSnapshot {
  return useSyncExternalStore(subscribeNetwork, getNetworkSnapshot, serverSnapshot);
}

/**
 * وضعیت زنده‌ی زمان سرور.
 *
 * ⚠️ فاز `checking` و `searching` یعنی «هنوز زمان نرسیده است»؛
 *    همین مقدار باید اسپینر بخش تاریخ جاری را روشن نگه دارد.
 * ⚠️ `syncServerTime` idempotent است؛ چند کامپوننت می‌توانند
 *    هم‌زمان این هوک را صدا بزنند بدون این‌که درخواست تکراری برود.
 */
export function useServerTime(): ServerTimeSnapshot {
  useEffect(() => {
    void syncServerTime();
  }, []);
  return useSyncExternalStore(subscribeServerTime, getServerTimeSnapshot, timeServerSnapshot);
}
