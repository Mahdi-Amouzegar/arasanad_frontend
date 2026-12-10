'use client';

/**
 * انتخابگر تاریخ شمسی — کامپوننت قابل استفادهٔ مجدد کتابخانهٔ تاریخ.
 *
 * ⚠️ قرارداد مقدار: `YYYY-MM-DD` میلادی برای **روز تقویمی تهران**؛ همان قالبی
 *    که API فیلتر بازه می‌گیرد (`tehranDayBoundaryIso` در Backend). یعنی هیچ
 *    ساعت/منطقه‌ی زمانی در مقدار جابه‌جا نمی‌شود و مرز روز تهران تغییر نمی‌کند.
 * ⚠️ نمایش همیشه شمسی است. هیچ تبدیل تاریخی در این فایل نوشته نشده؛ همه از
 *    `jalali-core.mjs` و `jalali-input.mjs` می‌آید (design.md §11.1.3).
 * ⚠️ «امروز» از ساعت سرور می‌آید، نه از ساعت دستگاه (`nowMs`).
 */

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  JALALI_MONTHS,
  JALALI_WEEKDAYS,
  JALALI_WEEKDAYS_SHORT,
  clampJalaliDay,
  jalaliMonthLength,
  jalaliMonthMatrix,
  shiftJalaliMonth,
  type JalaliParts,
} from '@/lib/jalali';
import {
  compareJalali,
  formatJalaliLongFa,
  jalaliFromIsoDate,
  isoDateFromJalali,
  toFaDigits,
} from '@/lib/jalali-input.mjs';
import { toJalaliDisplay } from '@/lib/datetime';
import { nowMs } from '@/lib/connectivity/index.mjs';
import { Icon } from './Icon';
import { cx } from '@/lib/cx';

export interface JalaliDatePickerProps {
  /** مقدار به قرارداد API: `YYYY-MM-DD` میلادی (روز تقویمی تهران) یا `null`. */
  value: string | null;
  /** مقدار تازه؛ برای «پاک‌کردن» مقدار `null` برمی‌گردد. */
  onChange: (value: string | null) => void;
  /** برچسب فیلد؛ اگر داده شود، بالای کنترل نمایش داده می‌شود. */
  label?: string;
  /** شناسهٔ کنترل (برای `htmlFor` یا آزمون). */
  id?: string;
  name?: string;
  placeholder?: string;
  /** کمینه/بیشینه به همان قرارداد `YYYY-MM-DD`. */
  min?: string | null;
  max?: string | null;
  /** اجازهٔ پاک‌کردن مقدار (پیش‌فرض: بله). */
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  /** پیام خطای بیرونی (مثلاً بازهٔ نامعتبر). */
  error?: string | null;
  /** راهنمای کوتاه زیر فیلد. */
  hint?: string;
  className?: string;
  /** تاریخ «امروز» به قرارداد `YYYY-MM-DD`؛ برای آزمون‌پذیری یا همگام‌سازی با سرور. */
  today?: string | null;
  /** برچسب دسترس‌پذیری دکمهٔ بازکننده. */
  ariaLabel?: string;
}

const PANEL_WIDTH = 316;
const VIEWPORT_GAP = 8;
const PANEL_ESTIMATED_HEIGHT = 392;

interface PanelPosition {
  top: number;
  left: number;
}

/** امروزِ تهران از ساعت سرور — بدون خواندن ساعت دستگاه. */
function serverToday(): JalaliParts | null {
  const display = toJalaliDisplay(new Date(nowMs()));
  return display ? { jy: display.jy, jm: display.jm, jd: display.jd } : null;
}

/**
 * انتخابگر تاریخ شمسی با تقویم واقعی (نه فیلد بومی مرورگر).
 *
 * نمونهٔ استفاده:
 * ```tsx
 * const [from, setFrom] = useState<string | null>(null);
 * <JalaliDatePicker label="از تاریخ" value={from} onChange={setFrom} max={to} />
 * ```
 */
export function JalaliDatePicker({
  value,
  onChange,
  label,
  id,
  name,
  placeholder = 'انتخاب تاریخ',
  min = null,
  max = null,
  clearable = true,
  disabled = false,
  invalid = false,
  error = null,
  hint,
  className,
  today = null,
  ariaLabel,
}: JalaliDatePickerProps) {
  const autoId = useId();
  const fieldId = id ?? `jd-${autoId.replace(/:/g, '')}`;
  const labelId = `${fieldId}-label`;
  const panelId = `${fieldId}-panel`;

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<PanelPosition | null>(null);
  const [view, setView] = useState<{ jy: number; jm: number } | null>(null);
  const [focusDay, setFocusDay] = useState<number | null>(null);

  const selected = useMemo(() => jalaliFromIsoDate(value ?? ''), [value]);
  const minParts = useMemo(() => jalaliFromIsoDate(min ?? ''), [min]);
  const maxParts = useMemo(() => jalaliFromIsoDate(max ?? ''), [max]);
  const todayParts = useMemo(() => (today ? jalaliFromIsoDate(today) : null), [today]);
  /**
   * ⚠️ «امروز» فقط از این یک مقدار خوانده می‌شود: اگر مصرف‌کننده مقدار صریح
   *    نداده باشد، از ساعت سرور گرفته می‌شود. بدون این یکسان کردن، برجسته‌سازی
   *    امروز هرگز نمایش داده نمی‌شد.
   */
  const todayResolved = useMemo<JalaliParts | null>(() => todayParts ?? serverToday(), [todayParts]);
  const anchor = todayResolved;

  /** جای‌گذاری پنل نسبت به دکمه، با مهار در کادر دید (موبایل و دسکتاپ). */
  const place = useCallback((measured: boolean) => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === 'undefined') return;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.min(PANEL_WIDTH, viewportWidth - VIEWPORT_GAP * 2);
    const height = measured
      ? (panelRef.current?.offsetHeight ?? PANEL_ESTIMATED_HEIGHT)
      : PANEL_ESTIMATED_HEIGHT;

    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(VIEWPORT_GAP, Math.min(left, viewportWidth - width - VIEWPORT_GAP));

    const maxTop = Math.max(VIEWPORT_GAP, viewportHeight - height - VIEWPORT_GAP);
    let top = rect.bottom + VIEWPORT_GAP;
    if (top + height > viewportHeight - VIEWPORT_GAP) {
      const above = rect.top - height - VIEWPORT_GAP;
      top = above >= VIEWPORT_GAP ? above : maxTop;
    }
    // اگر ماشه پایین‌تر از کادر دید باشد (مثلاً فیلترهای انتهای داشبورد)،
    // پنل نباید دنبال ماشه به بیرون نما برود؛ همیشه در کادر دید مهار می‌شود.
    top = Math.max(VIEWPORT_GAP, Math.min(top, maxTop));
    setPosition({ top, left });
  }, []);

  const closePanel = useCallback((restoreFocus = true) => {
    setOpen(false);
    setPosition(null);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  /** باز کردن روی ماهِ تاریخ انتخاب‌شده، وگرنه امروز. */
  const openPanel = useCallback(() => {
    if (disabled) return;
    const base = selected ?? anchor;
    setView(base ? { jy: base.jy, jm: base.jm } : null);
    setFocusDay(selected?.jd ?? base?.jd ?? null);
    setOpen(true);
  }, [anchor, disabled, selected]);

  useEffect(() => {
    if (!open) return;
    place(false);
  }, [open, place]);

  // اندازه‌گیری واقعی پنل پس از نخستین رسم، تا جهت بازشدن درست انتخاب شود.
  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => place(true));
    return () => cancelAnimationFrame(frame);
  }, [open, view, place]);

  // بستن با کلیک بیرون، اسکرول و تغییر اندازه.
  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      closePanel(false);
    };
    const onReflow = () => place(true);

    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', onReflow);
    window.addEventListener('scroll', onReflow, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', onReflow);
      window.removeEventListener('scroll', onReflow, true);
    };
  }, [open, place, closePanel]);

  // فوکوس روز فعال هنگام باز شدن یا جابه‌جایی ماه.
  useEffect(() => {
    if (!open) return;
    const node = gridRef.current?.querySelector<HTMLButtonElement>('[data-day][tabindex="0"]');
    node?.focus({ preventScroll: true });
  }, [open, view]);

  const matrix = useMemo(() => (view ? jalaliMonthMatrix(view.jy, view.jm) : null), [view]);

  const isDisabledDay = useCallback(
    (jy: number, jm: number, jd: number) => {
      const parts = { jy, jm, jd };
      if (minParts && compareJalali(parts, minParts) < 0) return true;
      if (maxParts && compareJalali(parts, maxParts) > 0) return true;
      return false;
    },
    [minParts, maxParts],
  );

  const shiftMonth = useCallback(
    (delta: number) => {
      if (!view) return;
      const next = shiftJalaliMonth(view.jy, view.jm, delta);
      setView(next);
      setFocusDay((day) => (day ? clampJalaliDay(next.jy, next.jm, day) : day));
    },
    [view],
  );

  const commit = useCallback(
    (day: number) => {
      if (!view) return;
      const iso = isoDateFromJalali({ jy: view.jy, jm: view.jm, jd: day });
      if (!iso) return;
      onChange(iso);
      closePanel();
    },
    [closePanel, onChange, view],
  );

  /** جابه‌جایی فوکوس با عبور از مرز ماه (بدون جهش بی‌صدا). */
  const moveFocus = useCallback(
    (delta: number) => {
      if (!view) return;
      const length = jalaliMonthLength(view.jy, view.jm);
      const base = focusDay ?? 1;
      const next = base + delta;
      if (next >= 1 && next <= length) {
        setFocusDay(next);
        return;
      }
      const shifted = shiftJalaliMonth(view.jy, view.jm, next < 1 ? -1 : 1);
      const day = next < 1
        ? clampJalaliDay(shifted.jy, shifted.jm, next)
        : clampJalaliDay(shifted.jy, shifted.jm, next - length);
      setView(shifted);
      setFocusDay(day);
    },
    [focusDay, view],
  );

  const onGridKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (!view || !matrix) return;
      switch (event.key) {
        // در RTL، «چپ» روز بعد و «راست» روز قبل است (چیدمان راست‌به‌چپ).
        case 'ArrowLeft':
          event.preventDefault();
          moveFocus(1);
          break;
        case 'ArrowRight':
          event.preventDefault();
          moveFocus(-1);
          break;
        case 'ArrowDown':
          event.preventDefault();
          moveFocus(7);
          break;
        case 'ArrowUp':
          event.preventDefault();
          moveFocus(-7);
          break;
        case 'Home': {
          event.preventDefault();
          const day = focusDay ?? 1;
          const weekday = (matrix.leading + day - 1) % 7;
          setFocusDay(Math.max(1, day - weekday));
          break;
        }
        case 'End': {
          event.preventDefault();
          const day = focusDay ?? 1;
          const weekday = (matrix.leading + day - 1) % 7;
          setFocusDay(Math.min(matrix.length, day + (6 - weekday)));
          break;
        }
        case 'PageUp':
          event.preventDefault();
          shiftMonth(-1);
          break;
        case 'PageDown':
          event.preventDefault();
          shiftMonth(1);
          break;
        case 'Enter':
        case ' ': {
          if (focusDay == null) return;
          event.preventDefault();
          if (!isDisabledDay(view.jy, view.jm, focusDay)) commit(focusDay);
          break;
        }
        default:
          break;
      }
    },
    [commit, focusDay, isDisabledDay, matrix, moveFocus, shiftMonth, view],
  );

  const years = useMemo(() => {
    const base = anchor?.jy ?? view?.jy ?? 1400;
    const current = view?.jy ?? base;
    const from = Math.min(base - 100, current);
    const to = Math.max(base + 10, current);
    const list: number[] = [];
    for (let year = to; year >= from; year -= 1) list.push(year);
    return list;
  }, [anchor, view]);

  const displayValue = selected ? formatJalaliLongFa(selected) : '';
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;
  const showClear = clearable && Boolean(selected) && !disabled;

  const field = (
    <div className={cx('jd-field', className)}>
      {label ? (
        <span className="jd-field__label" id={labelId}>
          {label}
        </span>
      ) : null}

      {/*
        ⚠️ `aria-invalid` روی `button` و `group` مجاز نیست؛ وضعیت نامعتبر با
        `aria-describedby` به متن خطا و کلاس بصری منتقل می‌شود.
      */}
      <div className="jd-control">
        <button
          type="button"
          id={fieldId}
          name={name}
          ref={triggerRef}
          className={cx(
            'jd-trigger',
            !displayValue && 'jd-trigger--empty',
            invalid && 'jd-trigger--invalid',
            showClear && 'jd-trigger--clearable',
          )}
          onClick={() => (open ? closePanel() : openPanel())}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' && !open) {
              event.preventDefault();
              openPanel();
            }
          }}
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          aria-label={ariaLabel ?? label}
          aria-labelledby={label ? labelId : undefined}
          aria-describedby={describedBy}
        >
          <Icon name="calendar" size={16} />
          <span className="jd-trigger__value">{displayValue || placeholder}</span>
        </button>

        {showClear ? (
          <button
            type="button"
            className="jd-clear"
            aria-label="پاک کردن تاریخ"
            onClick={() => onChange(null)}
          >
            <Icon name="x" size={14} />
          </button>
        ) : null}
      </div>

      {error ? (
        <span className="jd-field__error" id={`${fieldId}-error`} role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="jd-field__hint" id={`${fieldId}-hint`}>
          {hint}
        </span>
      ) : null}
    </div>
  );

  if (!open || !position || !view || !matrix) return field;

  const panel = (
    <div
      className="jd-panel"
      id={panelId}
      ref={panelRef}
      role="dialog"
      aria-label={label ? `تقویم ${label}` : 'تقویم شمسی'}
      style={{ top: `${position.top}px`, left: `${position.left}px`, width: `${PANEL_WIDTH}px` }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        event.preventDefault();
        closePanel();
      }}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next && !panelRef.current?.contains(next) && next !== triggerRef.current) {
          closePanel(false);
        }
      }}
    >
      <div className="jd-panel__head">
        <button type="button" className="jd-nav" aria-label="ماه قبل" onClick={() => shiftMonth(-1)}>
          <Icon name="chevronRight" size={16} />
        </button>

        <div className="jd-panel__selects">
          <select
            className="jd-select"
            aria-label="ماه شمسی"
            value={view.jm}
            onChange={(event) => {
              const jm = Number(event.target.value);
              setView({ jy: view.jy, jm });
              setFocusDay((day) => (day ? clampJalaliDay(view.jy, jm, day) : day));
            }}
          >
            {JALALI_MONTHS.map((month, index) => (
              <option key={month} value={index + 1}>
                {month}
              </option>
            ))}
          </select>
          <select
            className="jd-select jd-select--year"
            aria-label="سال شمسی"
            value={view.jy}
            onChange={(event) => {
              const jy = Number(event.target.value);
              setView({ jy, jm: view.jm });
              setFocusDay((day) => (day ? clampJalaliDay(jy, view.jm, day) : day));
            }}
          >
            {years.map((year) => (
              <option key={year} value={year}>
                {toFaDigits(year)}
              </option>
            ))}
          </select>
        </div>

        <button type="button" className="jd-nav" aria-label="ماه بعد" onClick={() => shiftMonth(1)}>
          <Icon name="chevronLeft" size={16} />
        </button>
      </div>

      <div className="jd-weekdays" aria-hidden="true">
        {JALALI_WEEKDAYS_SHORT.map((day, index) => (
          <span key={JALALI_WEEKDAYS[index]}>{day}</span>
        ))}
      </div>

      <div className="jd-grid" role="grid" ref={gridRef} onKeyDown={onGridKeyDown}>
        {matrix.weeks.map((week, weekIndex) => (
          <div className="jd-grid__row" role="row" key={`w-${weekIndex}`}>
            {week.map((day, dayIndex) => {
              if (day == null) {
                return (
                  <span
                    className="jd-day jd-day--blank"
                    role="gridcell"
                    key={`b-${weekIndex}-${dayIndex}`}
                  />
                );
              }
              const parts = { jy: view.jy, jm: view.jm, jd: day };
              const disabledDay = isDisabledDay(view.jy, view.jm, day);
              const isSelected = selected ? compareJalali(parts, selected) === 0 : false;
              const isToday = todayResolved ? compareJalali(parts, todayResolved) === 0 : false;
              const weekdayName = JALALI_WEEKDAYS[(matrix.leading + day - 1) % 7] ?? '';
              return (
                <button
                  type="button"
                  role="gridcell"
                  key={day}
                  data-day={day}
                  className={cx(
                    'jd-day',
                    isSelected && 'jd-day--selected',
                    isToday && 'jd-day--today',
                  )}
                  tabIndex={focusDay === day ? 0 : -1}
                  aria-selected={isSelected}
                  aria-current={isToday ? 'date' : undefined}
                  aria-disabled={disabledDay || undefined}
                  disabled={disabledDay}
                  aria-label={toFaDigits(`${day} ${weekdayName} ${JALALI_MONTHS[view.jm - 1] ?? ''}`)}
                  onClick={() => commit(day)}
                >
                  {toFaDigits(day)}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="jd-panel__foot">
        <button
          type="button"
          className="jd-quick"
          onClick={() => {
            const base = todayResolved;
            if (!base) return;
            setView({ jy: base.jy, jm: base.jm });
            setFocusDay(base.jd);
          }}
        >
          برو به امروز
        </button>
        {clearable ? (
          <button
            type="button"
            className="jd-quick jd-quick--danger"
            onClick={() => {
              onChange(null);
              closePanel();
            }}
          >
            پاک کردن
          </button>
        ) : null}
        <button type="button" className="jd-quick jd-quick--close" onClick={() => closePanel()}>
          بستن
        </button>
      </div>
    </div>
  );

  return (
    <>
      {field}
      {typeof document === 'undefined' ? null : createPortal(panel, document.body)}
    </>
  );
}
