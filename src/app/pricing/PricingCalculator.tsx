'use client';

/**
 * محاسبه‌گر عمومی هزینه — بازطراحی فاز ۱۲٫۶۶.
 *
 * ⚠️ منبع نوع/زبان `GET /pricing/catalog` و منبع مبلغ `POST /pricing/quote`
 *    است. هیچ ضرب، گردکردن، بیعانه یا نرخی در کلاینت محاسبه نمی‌شود.
 * ⚠️ انتخاب‌ها فقط برای پیش‌پرکردن فرم سفارش به query string منتقل می‌شوند؛
 *    هیچ سفارشی در این کامپوننت ساخته نمی‌شود.
 * ⚠️ با تغییر هر ورودی، نتیجهٔ قبلی پاک می‌شود تا مبلغ کهنه به‌عنوان مبلغ
 *    جاری نمایش داده نشود. درخواست‌های قدیمی با AbortController و ticket
 *    کنار گذاشته می‌شوند.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/account';
import { Icon, type IconName } from '@/components/ui/Icon';
import { AnimatedMoney } from '@/components/ui/AnimatedMoney';
import { BalancedGrid } from '@/components/ui/BalancedGrid';
import { formatMoneyFa } from '@/lib/datetime';
import {
  getPricingCatalog,
  getPricingQuote,
  type PricingQuoteResult,
  type PublicPricingCatalog,
} from '@/lib/pricing/api';
import { asset } from '@/lib/config';
import { errorText } from '@/components/projects/ui-utils';
import {
  buildCalculatorOrderHref,
  buildLoginHref,
  deliveryPartsFromHours,
} from '@/lib/pricing/handoff.mjs';

interface PricingCalculatorProps {
  /** شناسه‌ای برای لنگر `#calculator` در صفحه نرخ‌نامه. */
  id?: string;
  /** در صفحهٔ مستقل محاسبه‌گر همان رفتار را دارد. */
  standalone?: boolean;
}

const DEBOUNCE_MS = 320;
const MAX_PAGES = 2000;
const MAX_HOURS = 4032;

const ASSETS = {
  pageBg: asset('/images/pricing-calculator/calculator-page-bg.webp'),
  summaryBg: asset('/images/pricing-calculator/summary-card-bg.webp'),
  illustration: asset(
    '/images/pricing-calculator/pricing-document-calculator-illustration-transparent.webp',
  ),
} as const;

const TYPE_META: Record<string, { icon: IconName; hint: string }> = {
  'simple-typing': { icon: 'fileText', hint: 'متن پیوسته و بدون جدول' },
  table: { icon: 'menu', hint: 'جدول، ستون و ردیف' },
  formula: { icon: 'activity', hint: 'فرمول و نمادهای ریاضی' },
  'mixed-table': { icon: 'package', hint: 'متن همراه با جدول' },
};

const LANGUAGE_CODE: Record<string, string> = {
  fa: 'FA',
  en: 'EN',
  ar: 'AR',
  mixed: 'MIX',
};

type DeliveryMode = 'normal' | 'urgent' | 'custom';

function iconForType(id: string): IconName {
  return TYPE_META[id]?.icon ?? 'fileText';
}

function hintForType(id: string): string {
  return TYPE_META[id]?.hint ?? 'نوع محتوای سند';
}

function codeForLanguage(id: string): string {
  return LANGUAGE_CODE[id] ?? id.slice(0, 3).toUpperCase();
}

export function PricingCalculator({ id = 'calculator', standalone = false }: PricingCalculatorProps) {
  const router = useRouter();
  const { user } = useAuth();
  const [catalog, setCatalog] = useState<PublicPricingCatalog | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [typeId, setTypeId] = useState('');
  const [languageId, setLanguageId] = useState('');
  const [pages, setPages] = useState('10');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('normal');
  const [deliveryHours, setDeliveryHours] = useState('48');
  const [result, setResult] = useState<PricingQuoteResult | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** فاز ۱۲٫۶۸ — ورودی تغییر کرده و برآورد نمایششده هنوز معتبر نیست. */
  const [stale, setStale] = useState(false);
  /** قفل یک‌بارمصرف انتقال به فرم سفارش (جلوگیری از کلیک تکراری). */
  const [handoffBusy, setHandoffBusy] = useState(false);

  const requestRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const handoffLockRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    setCatalogLoading(true);
    void getPricingCatalog(controller.signal)
      .then((data) => {
        if (!alive) return;
        setCatalog(data);
        const firstType = data.types.find((item) => item.isActive) ?? data.types[0];
        const firstLanguage = data.languages.find((item) => item.isActive) ?? data.languages[0];
        setTypeId((current) => (
          data.types.some((item) => item.id === current && item.isActive)
            ? current
            : firstType?.id || ''
        ));
        setLanguageId((current) => (
          data.languages.some((item) => item.id === current && item.isActive)
            ? current
            : firstLanguage?.id || ''
        ));
        setCatalogError(null);
      })
      .catch((caught) => {
        if (alive) setCatalogError(errorText(caught, 'نرخ‌نامه در دسترس نیست'));
      })
      .finally(() => {
        if (alive) setCatalogLoading(false);
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [catalogAttempt]);

  const activeTypes = useMemo(
    () => (catalog?.types ?? []).filter((item) => item.isActive),
    [catalog],
  );
  const activeLanguages = useMemo(
    () => (catalog?.languages ?? []).filter((item) => item.isActive),
    [catalog],
  );

  const pageCount = Number(pages);
  const hours = Number(deliveryHours);
  const pageValid = Number.isInteger(pageCount) && pageCount >= 1 && pageCount <= MAX_PAGES;
  const hoursValid = Number.isInteger(hours) && hours >= 1 && hours <= MAX_HOURS;
  const handoffParts = hoursValid ? deliveryPartsFromHours(hours) : null;
  const inputsValid = pageValid && hoursValid && Boolean(handoffParts)
    && Boolean(typeId) && Boolean(languageId);
  const urgent = deliveryMode === 'urgent';
  const validationMessage = !pageValid
    ? 'تعداد صفحه باید عددی بین ۱ تا ۲٬۰۰۰ باشد'
    : !hoursValid
      ? 'مهلت تحویل باید عددی بین ۱ تا ۴٬۰۳۲ ساعت باشد'
      : hoursValid && !handoffParts
        ? 'برای انتقال به فرم سفارش، مهلت را ۱ تا ۲۴ ساعت، مضرب ۲۴ ساعت (تا ۲۴ روز) یا مضرب ۱۶۸ ساعت (تا ۲۴ هفته) انتخاب کنید'
        : null;

  /** درخواست برآورد با محافظت کامل در برابر پاسخ کهنه. */
  const runQuote = useCallback(async () => {
    if (!typeId || !languageId) return;
    const sourcePageCount = Number(pages);
    const delivery = Number(deliveryHours);
    if (!Number.isInteger(sourcePageCount) || sourcePageCount < 1 || sourcePageCount > MAX_PAGES) return;
    if (!Number.isInteger(delivery) || delivery < 1 || delivery > MAX_HOURS) return;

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
      if (requestRef.current !== ticket) return;
      setResult(data);
    } catch (caught) {
      if (controller.signal.aborted || requestRef.current !== ticket) return;
      // فاز ۱۲٫۶۸ — مبلغ قبلی به‌عنوان «آخرین برآورد معتبر» باقی می‌ماند،
      // ولی پیام خطا + Retry نشان می‌دهد که مبلغ تاز‌های تأیید نشده است.
      setQuoteError(errorText(caught, 'برآورد انجام نشد؛ لطفاً دوباره تلاش کنید'));
    } finally {
      if (requestRef.current === ticket) setBusy(false);
    }
  }, [typeId, languageId, pages, deliveryHours, urgent]);

  /** نخستین برآورد و برآورد خودکار با هر تغییر ورودی. */
  useEffect(() => {
    if (!catalog || !inputsValid) {
      // نتیجهٔ قبلی حفظ می‌شود تا کاربر با «—» مواجه نشود؛ تنها غیرفعال می‌شود.
      setStale(true);
      return undefined;
    }
    setStale(false);
    setQuoteError(null);
    const timer = setTimeout(() => { void runQuote(); }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [catalog, inputsValid, runQuote]);

  function chooseDelivery(mode: DeliveryMode) {
    setDeliveryMode(mode);
    if (mode === 'normal') setDeliveryHours('48');
    if (mode === 'urgent') setDeliveryHours('12');
    if (mode === 'custom') {
      setDeliveryHours((current) => (current === '12' || current === '48' ? '72' : current));
    }
  }

  function changePages(next: number) {
    if (!Number.isFinite(next)) return;
    setPages(String(Math.min(MAX_PAGES, Math.max(1, Math.round(next)))));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!inputsValid) {
      setQuoteError(validationMessage ?? 'ورودی‌ها معتبر نیستند');
      return;
    }
    void runQuote();
  }

  function startOrder() {
    if (!result || busy || quoteError || stale || handoffLockRef.current) return;
    // قفل قبل از router.push: حتی با کلیک سریع، تنها یک انتقال رخ می‌دهد.
    handoffLockRef.current = true;
    setHandoffBusy(true);
    const orderHref = buildCalculatorOrderHref({
      typeId,
      languageId,
      sourcePageCount: pageCount,
      deliveryHours: hours,
      urgent,
    });
    router.push(user ? orderHref : buildLoginHref(orderHref));
  }

  const announcement = useMemo(() => {
    if (!result) return '';
    return `برآورد: ${formatMoneyFa(result.estimateAmount)}، `
      + `بیعانه: ${formatMoneyFa(result.depositAmount)}، `
      + `نرخ هر صفحه: ${formatMoneyFa(result.basePricePerPage)}`;
  }, [result]);

  const state = catalogError || quoteError
    ? 'error'
    : (!result || busy || stale ? 'pending' : 'ready');
  const selectedType = activeTypes.find((item) => item.id === typeId) ?? null;
  const selectedLanguage = activeLanguages.find((item) => item.id === languageId) ?? null;
  const orderReady = Boolean(result) && !busy && !quoteError && !stale && !handoffBusy;
  const sectionStyle = {
    '--pc-page-bg': `url("${ASSETS.pageBg}")`,
  } as CSSProperties;
  const summaryStyle = {
    '--pc-summary-bg': `url("${ASSETS.summaryBg}")`,
  } as CSSProperties;

  if (catalogLoading && !catalog) {
    return (
      <section className="pc-section" id={id} style={sectionStyle} aria-busy="true">
        <div className="pc-section__wash" aria-hidden="true" />
        <div className="pc-loading" role="status">
          <span className="pc-loading__spinner" aria-hidden="true" />
          <p>در حال دریافت نرخ‌نامهٔ رسمی…</p>
        </div>
      </section>
    );
  }

  if (catalogError && !catalog) {
    return (
      <section className="pc-section" id={id} style={sectionStyle}>
        <div className="pc-section__wash" aria-hidden="true" />
        <div className="pc-error" role="alert">
          <span className="pc-error__icon" aria-hidden="true"><Icon name="wifiOff" size={22} /></span>
          <div>
            <h2>نرخ‌نامه در دسترس نیست</h2>
            <p>{catalogError}</p>
          </div>
          <button type="button" className="pc-retry" onClick={() => setCatalogAttempt((value) => value + 1)}>
            تلاش دوباره
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      className="pc-section"
      id={id}
      style={sectionStyle}
      data-standalone={standalone ? 'true' : 'false'}
      aria-labelledby={`${id}-title`}
    >
      <div className="pc-section__wash" aria-hidden="true" />
      <header className="pc-header">
        <span className="pc-live">
          <span className="pc-live__dot" aria-hidden="true" />
          محاسبهٔ لحظه‌ای
        </span>
        <h2 className="pc-title" id={`${id}-title`}>محاسبه‌گر هوشمند هزینه</h2>
        <p className="pc-subtitle">برآورد شفاف هزینه سفارش شما</p>
        <ol className="pc-steps" aria-label="مراحل محاسبه">
          <li className="pc-steps__item is-done"><span>۱</span>انتخاب خدمت</li>
          <li className="pc-steps__item is-active"><span>۲</span>تنظیم جزئیات</li>
          <li className="pc-steps__item"><span>۳</span>مشاهده نتیجه</li>
        </ol>
      </header>

      <div className="pc-layout">
        <form className="pc-panel" onSubmit={submit} noValidate>
          <fieldset className="pc-group">
            <legend className="pc-group__legend">
              <span className="pc-group__num">۱</span>
              <span>نوع خدمت و محتوا</span>
              <Icon name="fileText" size={16} />
            </legend>
            <p className="pc-group__hint">نوع محتوای سند را انتخاب کنید؛ نرخ همان لحظه از سرور خوانده می‌شود.</p>
            <BalancedGrid
              className="pc-type-grid pc-type-grid--balanced"
              minColumnWidth={128}
              maxColumns={3}
              gap={9}
              role="group"
              aria-label="نوع خدمت و محتوا"
            >
              {activeTypes.map((item) => {
                const selected = item.id === typeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="pc-type-card"
                    aria-pressed={selected}
                    data-selected={selected ? 'true' : 'false'}
                    onClick={() => setTypeId(item.id)}
                  >
                    <span className="pc-type-card__icon" aria-hidden="true">
                      <Icon name={iconForType(item.id)} size={22} />
                    </span>
                    <span className="pc-type-card__name">{item.name}</span>
                    <span className="pc-type-card__hint">{hintForType(item.id)}</span>
                    {selected ? <span className="pc-type-card__check" aria-hidden="true"><Icon name="check" size={12} /></span> : null}
                  </button>
                );
              })}
            </BalancedGrid>
          </fieldset>

          <fieldset className="pc-group">
            <legend className="pc-group__legend">
              <span className="pc-group__num">۲</span>
              <span>زبان سفارش</span>
              <Icon name="message" size={16} />
            </legend>
            <div className="pc-language-grid" role="group" aria-label="زبان سفارش">
              {activeLanguages.map((item) => {
                const selected = item.id === languageId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="pc-language-card"
                    aria-pressed={selected}
                    data-selected={selected ? 'true' : 'false'}
                    onClick={() => setLanguageId(item.id)}
                  >
                    <span className="pc-language-card__code" aria-hidden="true">{codeForLanguage(item.id)}</span>
                    <span>{item.name}</span>
                    {selected ? <Icon name="check" size={14} /> : null}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="pc-group">
            <legend className="pc-group__legend">
              <span className="pc-group__num">۳</span>
              <span>تعداد صفحات</span>
              <Icon name="fileText" size={16} />
            </legend>
            <div className="pc-pages">
              <button
                type="button"
                className="pc-pages__step"
                aria-label="یک صفحه کمتر"
                onClick={() => changePages(pageCount - 1)}
                disabled={pageCount <= 1}
              >
                <span aria-hidden="true">−</span>
              </button>
              <label className="pc-pages__value">
                <span className="sr-only">تعداد صفحات</span>
                <input
                  id="calc-pages"
                  type="number"
                  min={1}
                  max={MAX_PAGES}
                  inputMode="numeric"
                  value={pages}
                  onChange={(event) => setPages(event.target.value)}
                />
                <span>صفحه</span>
              </label>
              <button
                type="button"
                className="pc-pages__step"
                aria-label="یک صفحه بیشتر"
                onClick={() => changePages(pageCount + 1)}
                disabled={pageCount >= MAX_PAGES}
              >
                <Icon name="plus" size={16} />
              </button>
            </div>
            <input
              className="pc-range"
              type="range"
              min={1}
              max={MAX_PAGES}
              step={1}
              value={pageValid ? pageCount : 1}
              aria-label="انتخاب سریع تعداد صفحات"
              onChange={(event) => changePages(Number(event.target.value))}
            />
            <div className="pc-range__labels" aria-hidden="true"><span>۱</span><span>۲٬۰۰۰</span></div>
          </fieldset>

          <fieldset className="pc-group">
            <legend className="pc-group__legend">
              <span className="pc-group__num">۴</span>
              <span>زمان تحویل</span>
              <Icon name="clock" size={16} />
            </legend>
            <div className="pc-delivery-grid" role="group" aria-label="زمان تحویل">
              <button
                type="button"
                className="pc-delivery-card"
                aria-pressed={deliveryMode === 'normal'}
                data-selected={deliveryMode === 'normal' ? 'true' : 'false'}
                onClick={() => chooseDelivery('normal')}
              >
                <Icon name="clock" size={20} />
                <span><strong>عادی</strong><small>۴۸ ساعت</small></span>
              </button>
              <button
                type="button"
                className="pc-delivery-card"
                aria-pressed={deliveryMode === 'urgent'}
                data-selected={deliveryMode === 'urgent' ? 'true' : 'false'}
                onClick={() => chooseDelivery('urgent')}
              >
                <Icon name="activity" size={20} />
                <span><strong>فوری</strong><small>۱۲ ساعت</small></span>
              </button>
              <button
                type="button"
                className="pc-delivery-card"
                aria-pressed={deliveryMode === 'custom'}
                data-selected={deliveryMode === 'custom' ? 'true' : 'false'}
                onClick={() => chooseDelivery('custom')}
              >
                <Icon name="settings" size={20} />
                <span><strong>دلخواه</strong><small>ساعت دقیق</small></span>
              </button>
            </div>
            {deliveryMode === 'custom' ? (
              <label className="pc-custom-hours">
                <span>مهلت دقیق (ساعت)</span>
                <input
                  id="calc-hours"
                  type="number"
                  min={1}
                  max={MAX_HOURS}
                  inputMode="numeric"
                  value={deliveryHours}
                  onChange={(event) => setDeliveryHours(event.target.value)}
                />
              </label>
            ) : (
              <input id="calc-hours" type="hidden" value={deliveryHours} readOnly />
            )}
          </fieldset>

          {validationMessage ? <p className="pc-inline-error" role="alert">{validationMessage}</p> : null}
          {quoteError ? (
            <div className="pc-quote-error" role="alert">
              <span>{quoteError}</span>
              <button type="button" className="pc-retry pc-retry--small" onClick={() => void runQuote()}>
                تلاش دوباره
              </button>
            </div>
          ) : null}
          <button type="submit" className="pc-refresh">
            <Icon name="refresh" size={14} />
            به‌روزرسانی برآورد
          </button>
        </form>

        <aside className="pc-summary" style={summaryStyle} data-state={state} data-busy={busy ? 'true' : 'false'} aria-busy={busy}>
          <span className="pc-summary__glow" aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="pc-summary__art"
            src={ASSETS.illustration}
            alt=""
            width={700}
            height={579}
            decoding="async"
          />
          <div className="pc-summary__body">
            <p className="pc-summary__eyebrow">
              هزینه برآوردی سفارش
              {busy ? <span className="pc-summary__inline-loader" aria-hidden="true" /> : null}
            </p>
            <div className="calc-result__main pc-summary__amount">
              <strong id="calc-estimate" className="pc-summary__total">
                {result
                  ? <AnimatedMoney value={result.estimateAmount} withUnit={false} appear />
                  : <span className="pc-summary__placeholder" aria-hidden="true">…</span>}
              </strong>
              <span className="pc-summary__currency">تومان</span>
              {result
                ? <span key={result.estimateAmount} className="pc-summary__update-flash" aria-hidden="true" />
                : null}
            </div>
            {result && (quoteError || stale)
              ? <p className="pc-summary__stale-note">آخرین برآورد معتبر — در انتظار برآورد تازه</p>
              : null}
            <dl className="pc-summary__rows">
              <div>
                <dt>نرخ هر صفحه</dt>
                <dd id="calc-per-page">{result ? <AnimatedMoney value={result.basePricePerPage} appear /> : '—'}</dd>
              </div>
              <div>
                <dt>بیعانه</dt>
                <dd id="calc-deposit">{result ? <AnimatedMoney value={result.depositAmount} appear /> : '—'}</dd>
              </div>
            </dl>
            <p className="pc-summary__verified">
              <Icon name="checkCircle" size={15} />
              محاسبه بر اساس نرخ‌نامهٔ رسمی
            </p>
            {busy ? <p className="pc-summary__hint">در حال به‌روزرسانی برآورد…</p> : null}
            {!result && !busy && !quoteError ? <p className="pc-summary__hint">در حال دریافت نرخ از سرور…</p> : null}
            <button
              type="button"
              className="pc-order"
              onClick={startOrder}
              disabled={!orderReady}
              aria-busy={handoffBusy ? 'true' : 'false'}
            >
              {handoffBusy
                ? <span className="pc-order__spinner" aria-hidden="true" />
                : <Icon name="receipt" size={18} />}
              {handoffBusy ? 'در حال انتقال به فرم سفارش…' : 'ثبت سفارش'}
            </button>
            {!orderReady && !quoteError ? (
              <p className="pc-summary__hint">برای فعال‌شدن ثبت سفارش، برآورد معتبر لازم است.</p>
            ) : null}
            <details className="pc-summary__details">
              <summary>جزئیات محاسبه</summary>
              <dl>
                <div><dt>نوع</dt><dd>{selectedType?.name ?? '—'}</dd></div>
                <div><dt>زبان</dt><dd>{selectedLanguage?.name ?? '—'}</dd></div>
                <div><dt>صفحات</dt><dd>{pageValid ? pageCount.toLocaleString('fa-IR') : '—'}</dd></div>
                <div><dt>مهلت</dt><dd>{hoursValid ? `${hours.toLocaleString('fa-IR')} ساعت` : '—'}</dd></div>
                {catalog?.version ? <div><dt>نسخهٔ نرخ‌نامه</dt><dd>{catalog.version.versionNo.toLocaleString('fa-IR')}</dd></div> : null}
              </dl>
            </details>
            <p className="pc-footnote">این محاسبه‌ی حدودی نرخ است؛ مبلغ نهایی پس از بررسی فایل تأیید می‌شود.</p>
          </div>
          <span className="calc-result__pulse pc-summary__pulse" aria-hidden="true" />
        </aside>
      </div>

      <span className="sr-only" aria-live="polite">{announcement}</span>
    </section>
  );
}
