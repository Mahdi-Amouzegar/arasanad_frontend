'use client';

/**
 * فاز ۱۲٫۳۴ — محاسبه‌گر برآورد، کاملاً سرورمحور.
 *
 * ⚠️ لیست نوع/زبان از `GET /pricing/catalog` می‌آید و نتیجه فقط از
 *    `POST /pricing/quote` خوانده می‌شود؛ هیچ ضرب، گردکردن یا بیعانه‌ای
 *    در کلاینت محاسبه نمی‌شود و هیچ سفارشی ساخته نمی‌شود.
 *
 * فاز ۱۲٫۶۵-۱۰/۱۱/۱۲:
 *  - کادر نتیجه از لحظهٔ ورود رندر می‌شود و هرگز unmount نمی‌شود؛ فقط ارقام
 *    عوض می‌شوند.
 *  - نخستین برآورد خودکار پس از دریافت کاتالوگ گرفته می‌شود (بدون کلیک).
 *  - تغییر هر ورودی مؤثر (نوع/زبان/صفحه/زمان تحویل/فوریت) با Debounce کوتاه
 *    برآورد تازه می‌گیرد؛ درخواست‌های قدیمی با AbortController و شناسهٔ درخواست
 *    لغو می‌شوند تا نتیجهٔ کهنه جای تازه را نگیرد.
 *  - در خطا، مقدار معتبر قبلی حفظ می‌شود.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { FormField, Input, Select } from '@/components/ui/Field';
import { AnimatedMoney } from '@/components/ui/AnimatedMoney';
import { formatMoneyFa } from '@/lib/datetime';
import {
  getPricingCatalog,
  getPricingQuote,
  type PricingQuoteResult,
  type PublicPricingCatalog,
} from '@/lib/pricing/api';
import { errorText } from '@/components/projects/ui-utils';

interface PricingCalculatorProps {
  /** شناسه‌ای برای لنگر `#calculator` در صفحه نرخ‌نامه. */
  id?: string;
  /** در صفحه‌ی مستقل محاسبه‌گر همان رفتار را دارد. */
  standalone?: boolean;
}

const DEBOUNCE_MS = 320;

export function PricingCalculator({ id = 'calculator', standalone = false }: PricingCalculatorProps) {
  const [catalog, setCatalog] = useState<PublicPricingCatalog | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [typeId, setTypeId] = useState('');
  const [languageId, setLanguageId] = useState('');
  const [pages, setPages] = useState('10');
  const [urgent, setUrgent] = useState(false);
  const [deliveryHours, setDeliveryHours] = useState('48');
  const [result, setResult] = useState<PricingQuoteResult | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const requestRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    void getPricingCatalog(controller.signal)
      .then((data) => {
        if (!alive) return;
        setCatalog(data);
        const firstType = data.types.find((item) => item.isActive) ?? data.types[0];
        const firstLanguage = data.languages.find((item) => item.isActive) ?? data.languages[0];
        setTypeId((current) => current || firstType?.id || '');
        setLanguageId((current) => current || firstLanguage?.id || '');
        setCatalogError(null);
      })
      .catch((caught) => {
        if (alive) setCatalogError(errorText(caught, 'نرخ‌نامه در دسترس نیست'));
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, []);

  const activeTypes = useMemo(() => (catalog?.types ?? []).filter((item) => item.isActive), [catalog]);
  const activeLanguages = useMemo(
    () => (catalog?.languages ?? []).filter((item) => item.isActive),
    [catalog],
  );

  const pageCount = Number(pages);
  const hours = Number(deliveryHours);
  const inputsValid = Number.isInteger(pageCount) && pageCount >= 1
    && Number.isInteger(hours) && hours >= 1
    && Boolean(typeId) && Boolean(languageId);

  /** درخواست برآورد با محافظت کامل در برابر پاسخ کهنه. */
  const runQuote = useCallback(async () => {
    if (!typeId || !languageId) return;
    const sourcePageCount = Number(pages);
    const delivery = Number(deliveryHours);
    if (!Number.isInteger(sourcePageCount) || sourcePageCount < 1) return;
    if (!Number.isInteger(delivery) || delivery < 1) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const ticket = requestRef.current + 1;
    requestRef.current = ticket;

    setBusy(true);
    setQuoteError(null);
    try {
      const data = await getPricingQuote(
        { typeId, languageId, sourcePageCount, deliveryHours: delivery, urgent },
        controller.signal,
      );
      if (requestRef.current !== ticket) return; // پاسخ کهنه
      setResult(data);
    } catch (caught) {
      if (controller.signal.aborted || requestRef.current !== ticket) return;
      // مقدار معتبر قبلی حذف نمی‌شود؛ فقط خطا نشان داده می‌شود.
      setQuoteError(errorText(caught, 'برآورد انجام نشد؛ لطفاً دوباره تلاش کنید'));
    } finally {
      if (requestRef.current === ticket) setBusy(false);
    }
  }, [typeId, languageId, pages, deliveryHours, urgent]);

  /** نخستین برآورد و برآورد خودکار با هر تغییر ورودی. */
  useEffect(() => {
    if (!catalog || !inputsValid) return undefined;
    const timer = setTimeout(() => { void runQuote(); }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [catalog, inputsValid, runQuote]);

  function setDelivery(urgentNext: boolean) {
    setUrgent(urgentNext);
    setDeliveryHours(urgentNext ? '12' : '48');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!inputsValid) {
      setQuoteError('تعداد صفحه و زمان تحویل باید عددی مثبت باشند');
      return;
    }
    void runQuote();
  }

  /**
   * اعلام یک‌بارهٔ نتیجه برای Screen Reader.
   * شمارندهٔ بصری `aria-hidden` است، پس تغییرات میانی خوانده نمی‌شوند.
   */
  const announcement = useMemo(() => {
    if (!result) return '';
    return `برآورد: ${formatMoneyFa(result.estimateAmount)}، `
      + `بیعانه: ${formatMoneyFa(result.depositAmount)}، `
      + `نرخ هر صفحه: ${formatMoneyFa(result.basePricePerPage)}`;
  }, [result]);

  const state = result ? 'ready' : (catalogError ? 'error' : 'pending');

  return (
    <div className="calc-card" id={id}>
      <div>
        <span className="eyebrow">ابزار برآورد</span>
        <h2 className="section-head__title">محاسبه‌ی حدودی نرخ</h2>
        <p className="login-note">
          مبلغ را سرور بر اساس نرخ جاری اعلام می‌کند؛ این صفحه سفارشی ثبت نمی‌کند.
        </p>
      </div>

      {catalogError ? <div className="prj-alert" role="alert">{catalogError}</div> : null}

      <form onSubmit={submit}>
        <div className="form-grid">
          <FormField label="نوع خدمت" htmlFor="calc-service" required>
            <Select
              id="calc-service"
              value={typeId}
              onChange={(event) => setTypeId(event.target.value)}
            >
              {activeTypes.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </Select>
          </FormField>

          <FormField label="زبان سند" htmlFor="calc-language" required>
            <Select
              id="calc-language"
              value={languageId}
              onChange={(event) => setLanguageId(event.target.value)}
            >
              {activeLanguages.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </Select>
          </FormField>

          <FormField label="تعداد صفحه" htmlFor="calc-pages" required>
            <Input
              id="calc-pages"
              type="number"
              min={1}
              inputMode="numeric"
              value={pages}
              onChange={(event) => setPages(event.target.value)}
            />
          </FormField>

          <FormField label="زمان تحویل (ساعت)" htmlFor="calc-hours" required>
            <Input
              id="calc-hours"
              type="number"
              min={1}
              inputMode="numeric"
              value={deliveryHours}
              onChange={(event) => setDeliveryHours(event.target.value)}
            />
          </FormField>
        </div>

        <div>
          <span className="field__label" id="calc-speed-label">زمان تحویل</span>
          <div className="calc-toggle" role="group" aria-labelledby="calc-speed-label">
            <button type="button" aria-pressed={!urgent} onClick={() => setDelivery(false)}>
              عادی
            </button>
            <button type="button" aria-pressed={urgent} onClick={() => setDelivery(true)}>
              فوری
            </button>
          </div>
        </div>

        <div className="row" style={{ marginBlockStart: 'var(--sp-3)' }}>
          <Button type="submit" loading={busy} disabled={!catalog || activeTypes.length === 0}>
            محاسبه حدودی نرخ
          </Button>
          {!standalone ? (
            <Link href="/calculator/" className="btn btn--outline">
              صفحه‌ی محاسبه‌گر
            </Link>
          ) : null}
        </div>
      </form>

      {quoteError ? <div className="prj-alert" role="alert">{quoteError}</div> : null}

      {/* کادر نتیجه همیشه حاضر است؛ فقط ارقام تغییر می‌کنند. */}
      <div
        className="calc-result"
        data-state={state}
        data-busy={busy ? 'true' : 'false'}
        aria-busy={busy}
      >
        <div className="calc-result__main">
          <span className="calc-result__label">هزینه‌ی برآوردی</span>
          <strong id="calc-estimate">
            {result ? <AnimatedMoney value={result.estimateAmount} /> : '—'}
          </strong>
          <p className="calc-result__meta">
            بیعانه:{' '}
            <span id="calc-deposit">
              {result ? <AnimatedMoney value={result.depositAmount} /> : '—'}
            </span>
            {' · '}
            نرخ هر صفحه:{' '}
            <span id="calc-per-page">
              {result ? <AnimatedMoney value={result.basePricePerPage} /> : '—'}
            </span>
          </p>
          {!result && !catalogError ? (
            <p className="calc-result__hint">در حال دریافت نرخ از سرور…</p>
          ) : null}
        </div>
        <span className="calc-result__pulse" aria-hidden="true" />
      </div>

      <span className="sr-only" aria-live="polite">{announcement}</span>

      <p className="prj-note">
        برآورد نهایی نیست؛ مبلغ نهایی پس از بررسی فایل توسط مدیر تأیید می‌شود.
      </p>
    </div>
  );
}
