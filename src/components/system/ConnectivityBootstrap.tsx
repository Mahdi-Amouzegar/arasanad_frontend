'use client';

import { useEffect } from 'react';
import { API_BASE } from '@/lib/api';
import {
  configureConnectivity,
  startNetworkMonitor,
  stopNetworkMonitor,
  startServerTimeSync,
  stopServerTimeSync,
} from '@/lib/connectivity/index.mjs';

/**
 * آغازگر سراسری اتصال.
 *
 * ⚠️ فقط یک‌بار در `layout.tsx` رندر می‌شود و تنها نقطه‌ای است که
 *    نشانی‌های پروژه به کتابخانه‌ی مستقل داده می‌شوند؛ خود کتابخانه
 *    هیچ وابستگی‌ای به آراسند ندارد.
 * ⚠️ `validate` جلوی پاسخ جعلی captive portal را می‌گیرد: پاسخ سالم
 *    سرور ما حتماً `"ok":true` دارد.
 */
export function ConnectivityBootstrap() {
  useEffect(() => {
    /**
     * Batch 12 / B12-02.03 — بوتاسترپ فقط پس از تکمیل Hydration.
     * ⚠️ `startNetworkMonitor()` انبار اتصال را به‌صورت هم‌زمان تغییر می‌دهد؛
     *    اجرای آن داخل effect پیش/حین Hydration باعث می‌شد عکس سرور
     *    `useSyncExternalStore` ناپایدار شود و React #418 پرتاب کند. تعویق تا
     *    یک تیک پس از آمادهشدن سند، ضمن حفظ رفتار عملکردی، پنجرهٔ مسابقه را
     *    می‌بندد. عکس SSR منجمد در `useConnectivity.ts` لایهٔ دوم محافظت است.
     */
    let disposed = false;
    let started = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const boot = () => {
      if (disposed || started) return;
      started = true;
      configureConnectivity({
        apiBaseUrl: API_BASE,
        probeUrls: [
          {
            url: `${API_BASE}/health`,
            method: 'GET',
            validate: (_response: Response, text: string) => text.includes('"ok":true'),
          },
          '/manifest.webmanifest',
        ],
      });
      startNetworkMonitor();
      void startServerTimeSync();
    };

    if (document.readyState === 'complete') timer = setTimeout(boot, 0);
    else window.addEventListener('load', boot, { once: true });

    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener('load', boot);
      if (started) {
        stopServerTimeSync();
        stopNetworkMonitor();
      }
    };
  }, []);

  return null;
}
