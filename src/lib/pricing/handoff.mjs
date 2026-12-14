/**
 * انتقال انتخاب‌های محاسبه‌گر به فرم ثبت سفارش.
 *
 * ⚠️ هیچ سفارشی ساخته نمی‌شود و هیچ مبلغی منتقل نمی‌شود؛ فقط انتخاب‌های
 *    ورودی که سرور دوباره اعتبارسنجی و قیمت‌گذاری می‌کند.
 * ⚠️ از sessionStorage استفاده نمی‌شود تا لینک قابل‌اشتراک و قابل‌آزمون بماند.
 */

const MAX_PAGES = 10000;
const MAX_HOURS = 4032;

function positiveInt(value, max) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}

/** ساعت را به ترکیب معتبر «عدد + واحد» فرم سفارش تبدیل می‌کند. */
export function deliveryPartsFromHours(hours) {
  const n = positiveInt(hours, MAX_HOURS);
  if (n === null) return null;
  if (n <= 24) return { value: String(n), unit: 'hour' };
  if (n % 168 === 0 && n / 168 <= 24) return { value: String(n / 168), unit: 'week' };
  if (n % 24 === 0 && n / 24 <= 24) return { value: String(n / 24), unit: 'day' };
  return null;
}

/** لینک فرم سفارش با همان انتخاب‌های واقعی محاسبه‌گر. */
export function buildCalculatorOrderHref(input) {
  const pages = positiveInt(input?.sourcePageCount, MAX_PAGES) ?? 10;
  const hours = positiveInt(input?.deliveryHours, MAX_HOURS) ?? 48;
  const params = new URLSearchParams();
  if (typeof input?.typeId === 'string' && input.typeId) params.set('type', input.typeId);
  if (typeof input?.languageId === 'string' && input.languageId) {
    params.set('language', input.languageId);
  }
  params.set('pages', String(pages));
  params.set('hours', String(hours));
  if (input?.urgent === true) params.set('urgent', '1');
  return `/panel/projects/new?${params.toString()}`;
}

/** لینک ورود با بازگشت امن به فرم سفارش. */
export function buildLoginHref(orderHref) {
  return `/login/?next=${encodeURIComponent(orderHref)}`;
}

/** خواندن و اعتبارسنجی حداقلی انتخاب‌های محاسبه‌گر از query string. */
export function parseCalculatorHandoff(search) {
  let params;
  try {
    params = new URLSearchParams(search ?? '');
  } catch {
    return null;
  }
  const typeId = params.get('type');
  const languageId = params.get('language');
  const pages = positiveInt(params.get('pages'), MAX_PAGES);
  const hours = positiveInt(params.get('hours'), MAX_HOURS);
  if (!typeId && !languageId && pages === null && hours === null) return null;
  return {
    typeId: typeId || null,
    languageId: languageId || null,
    sourcePageCount: pages,
    deliveryHours: hours,
    urgent: params.get('urgent') === '1',
  };
}
