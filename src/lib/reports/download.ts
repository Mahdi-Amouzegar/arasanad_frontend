/**
 * فاز ۱۲٫۶۶ بستهٔ ۷ — دانلود امن خروجی‌های سرور (CSV/Excel).
 * فایل در Backend ساخته می‌شود؛ این ماژول فقط با توکن نشست دریافت می‌کند.
 */

import { DEFAULT_API_BASE_URL } from '@/lib/config';

export async function downloadAuthorizedReport(
  path: string,
  token: string,
  fallbackName: string,
): Promise<void> {
  const response = await fetch(`${DEFAULT_API_BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    let message = 'دریافت خروجی انجام نشد';
    try {
      const payload = await response.json() as { error?: { message?: string } };
      if (payload?.error?.message) message = payload.error.message;
    } catch {
      /* پاسخ غیر JSON */
    }
    throw new Error(message);
  }
  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename = match?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
