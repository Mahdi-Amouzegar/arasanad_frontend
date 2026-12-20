'use client';

/**
 * فاز ۱۲٫۶۵-۵/۸ — فهرست سفارش‌های هیرو (Demo / Live).
 *
 * ⚠️ قواعد:
 *  - حداکثر پنج ردیف؛ سفارش تازه فقط به ابتدا اضافه می‌شود و قدیمی‌ترین حذف.
 *  - هر ردیف `key` پایدار (`ref`) دارد، پس تغییر وضعیت فقط همان ردیف را
 *    به‌روزرسانی می‌کند و کل فهرست بازسازی نمی‌شود.
 *  - در قطع ارتباط، دادهٔ معتبر قبلی حفظ می‌شود و وضعیت اتصال اعلام می‌گردد.
 *  - هیچ دادهٔ حساسی نمایش داده نمی‌شود؛ عنوان و فیلدها از سرور می‌آیند.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { formatDateOnly, formatNumberFa } from '@/lib/datetime';
import { apiRequest } from '@/lib/api';

type HeroMode = 'demo' | 'live';

interface HeroOrder {
  ref: string;
  title: string;
  pages: number;
  dueAt: string | null;
  status: string;
}

interface HeroPayload {
  mode: HeroMode;
  paused?: boolean;
  orders: HeroOrder[];
}

const STATUS_META: Record<string, { label: string; tone: 'warning' | 'info' | 'success' | 'primary'; icon: 'clock' | 'activity' | 'check' }> = {
  pending_review: { label: 'در انتظار تأیید نرخ', tone: 'warning', icon: 'clock' },
  in_progress: { label: 'در حال انجام', tone: 'info', icon: 'activity' },
  ready_for_delivery: { label: 'آمادهٔ تحویل', tone: 'success', icon: 'check' },
  delivered: { label: 'تحویل شده', tone: 'primary', icon: 'check' },
};

const DEMO_POLL_MS = 15_000;
const LIVE_POLL_MS = 30_000;

function metaFor(status: string) {
  return STATUS_META[status] ?? STATUS_META.in_progress!;
}

export function HeroOrders() {
  const [mode, setMode] = useState<HeroMode>('demo');
  const [rows, setRows] = useState<HeroOrder[]>([]);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);

  const rowsRef = useRef<HeroOrder[]>([]);
  const freshTimer = useRef<number | null>(null);

  /**
   * ادغام با هویت پایدار: ردیف‌های موجود حفظ می‌شوند (React فقط ردیف تغییرکرده
   * را به‌روزرسانی می‌کند) و تنها ردیف تازه یک انیمیشن کوتاه می‌گیرد.
   */
  const apply = useCallback((next: HeroOrder[]) => {
    const current = rowsRef.current;
    const known = new Set(current.map((row) => row.ref));
    const added = next.find((row) => !known.has(row.ref));
    if (added && current.length > 0) {
      setFresh(added.ref);
      if (freshTimer.current !== null) window.clearTimeout(freshTimer.current);
      freshTimer.current = window.setTimeout(() => setFresh(null), 700);
    }
    const sliced = next.slice(0, 5);
    rowsRef.current = sliced;
    setRows(sliced);
  }, []);

  const load = useCallback(async (signal: AbortSignal) => {
    const base = await apiRequest<HeroPayload>('/site/hero-orders', { signal });
    let payload = base;
    if (base.mode === 'demo') {
      payload = await apiRequest<HeroPayload>('/site/hero-demo', { signal });
    }
    setMode(payload.mode);
    apply(payload.orders ?? []);
    setReady(true);
    setOffline(false);
  }, [apply]);

  useEffect(() => {
    const controller = new AbortController();
    let stopped = false;
    let timer: number | null = null;

    const tick = async () => {
      if (stopped) return;
      try {
        await load(controller.signal);
      } catch {
        // دادهٔ قبلی حفظ می‌شود؛ فقط وضعیت اتصال اعلام می‌گردد.
        if (!controller.signal.aborted) setOffline(true);
      } finally {
        if (!stopped) {
          const delay = mode === 'live' ? LIVE_POLL_MS : DEMO_POLL_MS;
          timer = window.setTimeout(() => void tick(), delay);
        }
      }
    };

    void tick();

    return () => {
      stopped = true;
      controller.abort();
      if (timer !== null) window.clearTimeout(timer);
      if (freshTimer.current !== null) window.clearTimeout(freshTimer.current);
    };
    // فقط یک‌بار سوار می‌شود؛ فاصلهٔ بعدی از خود پاسخ تعیین می‌شود.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  return (
    <div className="hero-mock" role="group" aria-label="نمونهٔ سفارش‌های آراسند">
      <div className="hero-mock__bar">
        <span className="hero-mock__dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="hero-mock__bar-title">سفارش‌های من</span>
        {mode === 'live' ? (
          <span className="hero-mock__live" title="نمایش سفارش‌های واقعی اخیر">
            <span className="hero-mock__live-dot" aria-hidden="true" />
            زنده
          </span>
        ) : (
          <Badge tone="primary" dot>
            نمونه
          </Badge>
        )}
      </div>

      <div className="hero-mock__body" aria-busy={!ready}>
        {!ready ? (
          <>
            {[0, 1, 2].map((index) => (
              <div className="hero-mock__row hero-mock__row--skeleton" key={`sk-${index}`} aria-hidden="true">
                <span className="hero-mock__row-icon" />
                <div className="hero-mock__row-text">
                  <span className="hero-mock__skeleton-line" />
                  <span className="hero-mock__skeleton-line hero-mock__skeleton-line--short" />
                </div>
              </div>
            ))}
          </>
        ) : (
          rows.map((row) => {
            const meta = metaFor(row.status);
            return (
              <div
                className="hero-mock__row"
                key={row.ref}
                data-fresh={fresh === row.ref ? 'true' : 'false'}
              >
                <span className="hero-mock__row-icon" aria-hidden="true">
                  <Icon semantic="files.file" size={16} />
                </span>
                <div className="hero-mock__row-text">
                  <strong>{row.title}</strong>
                  <span>
                    {formatNumberFa(row.pages)} صفحه
                    {row.dueAt ? ` · تحویل ${formatDateOnly(row.dueAt)}` : ''}
                  </span>
                </div>
                <Badge tone={meta.tone}>{meta.label}</Badge>
              </div>
            );
          })
        )}
      </div>

      <div className="hero-mock__foot">
        {offline ? (
          <>
            <Icon semantic="ui.alert" size={15} />
            <span>به‌روزرسانی موقتاً قطع است؛ آخرین وضعیت معتبر نمایش داده می‌شود</span>
          </>
        ) : (
          <>
            <span className="hero-mock__foot-icon" aria-hidden="true">
              <Icon semantic="security.shield" size={15} />
            </span>
            <span>
              {mode === 'live'
                ? 'فقط اطلاعات عمومی سفارش‌ها؛ بدون نام و اطلاعات تماس'
                : 'فایل‌ها فقط از حساب خودتان قابل دسترسی‌اند'}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
