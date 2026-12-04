'use client';

/**
 * فاز ۱۲٫۵۴ — تنظیمات واحد پولی.
 *
 * ⚠️ این بخش هیچ مبلغی را بازنویسی نمی‌کند. واحد پایه همان واحدی است که
 *    مبالغ از ابتدا در آن ذخیره شده‌اند؛ تغییر آن پس از وجود سابقهٔ مالی
 *    مسدود است. واحدهای دیگر فقط برای **نمایش** به‌کار می‌روند.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { FormField, Input, Select } from '@/components/ui/Field';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatNumberFa } from '@/lib/datetime';
import { refreshCurrency } from '@/lib/currency';
import { useAuth } from '@/lib/account';
import { errorText } from '@/components/projects/ui-utils';

interface CurrencyUnit {
  id: string;
  code: string;
  name: string;
  symbol: string | null;
  factorToBase: number;
  decimals: number;
  isActive: boolean;
  isBase: boolean;
  sortOrder: number;
}

interface HistoryRow {
  id: string;
  changedAt: string;
  action: string;
  unitCode: string | null;
  note: string | null;
}

const ACTION_LABEL: Record<string, string> = {
  seed: 'مقدار اولیه',
  unit_created: 'افزودن واحد',
  unit_updated: 'ویرایش واحد',
  display_changed: 'تغییر واحد نمایش',
};

export function CurrencySettingsPanel() {
  const { authedRequest } = useAuth();
  const [units, setUnits] = useState<CurrencyUnit[] | null>(null);
  const [displayCode, setDisplayCode] = useState<string>('');
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [baseLocked, setBaseLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // فرم افزودن
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [method, setMethod] = useState<'unit_to_base' | 'base_to_unit'>('unit_to_base');
  const [ratio, setRatio] = useState('10');
  const [decimals, setDecimals] = useState('0');

  const load = useCallback(async () => {
    try {
      const data = await authedRequest<{
        units: CurrencyUnit[];
        displayCode: string | null;
        history: HistoryRow[];
        baseLocked: boolean;
      }>('/admin/currency');
      setUnits(data.units);
      setDisplayCode(data.displayCode ?? '');
      setHistory(data.history ?? []);
      setBaseLocked(Boolean(data.baseLocked));
      setError(null);
    } catch (caught) {
      setError(errorText(caught, 'تنظیمات واحد پولی دریافت نشد'));
    }
  }, [authedRequest]);

  useEffect(() => { void load(); }, [load]);

  /** پیش‌نمایش ضریب نهایی، همان محاسبهٔ سرور. */
  const previewFactor = useMemo(() => {
    const numeric = Number(ratio);
    if (!Number.isFinite(numeric) || numeric <= 0) return null;
    return method === 'base_to_unit' ? 1 / numeric : numeric;
  }, [method, ratio]);

  async function addUnit() {
    setBusy(true);
    setError(null);
    try {
      await authedRequest('/admin/currency/units', {
        method: 'POST',
        body: {
          code,
          name,
          symbol: symbol || null,
          method,
          ratio: Number(ratio),
          decimals: Number(decimals),
        },
      });
      setCode('');
      setName('');
      setSymbol('');
      await load();
    } catch (caught) {
      setError(errorText(caught, 'افزودن واحد انجام نشد'));
    } finally {
      setBusy(false);
    }
  }

  async function patchUnit(unit: CurrencyUnit, patch: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await authedRequest(`/admin/currency/units/${encodeURIComponent(unit.id)}`, {
        method: 'PATCH',
        body: patch,
      });
      await load();
    } catch (caught) {
      setError(errorText(caught, 'ویرایش واحد انجام نشد'));
    } finally {
      setBusy(false);
    }
  }

  async function chooseDisplay(next: string) {
    setBusy(true);
    setError(null);
    try {
      await authedRequest('/admin/currency/display', { method: 'POST', body: { code: next } });
      setDisplayCode(next);
      await load();
      refreshCurrency();
    } catch (caught) {
      setError(errorText(caught, 'تغییر واحد نمایش انجام نشد'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="واحد پولی" />
      <CardBody>
        {error ? <p className="prj-alert" role="alert">{error}</p> : null}
        <p className="prj-note">
          واحد پایه همان واحدی است که همهٔ مبالغ و نرخ‌ها در آن ذخیره شده‌اند و تغییر آن
          پس از ثبت اولین سابقهٔ مالی مسدود است. واحدهای دیگر فقط برای نمایش استفاده
          می‌شوند و هیچ مبلغی در دیتابیس بازنویسی نمی‌شود.
          {baseLocked ? ' (سابقهٔ مالی وجود دارد؛ واحد پایه قفل است.)' : ''}
        </p>

        {!units ? <Skeleton height={140} /> : (
          <>
            <div className="prj-table-wrap">
              <table className="prj-table rpt-table">
                <thead>
                  <tr>
                    <th scope="col">واحد</th>
                    <th scope="col">کد</th>
                    <th scope="col">۱ واحد = چند واحد پایه</th>
                    <th scope="col">اعشار</th>
                    <th scope="col">وضعیت</th>
                    <th scope="col">نمایش</th>
                  </tr>
                </thead>
                <tbody>
                  {units.map((unit) => (
                    <tr key={unit.id}>
                      <td data-label="واحد">
                        {unit.name}{unit.isBase ? ' (پایه)' : ''}
                      </td>
                      <td data-label="کد" className="ltr">{unit.code}</td>
                      <td data-label="نسبت" className="rpt-num">
                        {formatNumberFa(unit.factorToBase)}
                      </td>
                      <td data-label="اعشار" className="rpt-num">
                        {formatNumberFa(unit.decimals)}
                      </td>
                      <td data-label="وضعیت">
                        {unit.isActive ? 'فعال' : 'غیرفعال'}
                      </td>
                      <td data-label="نمایش">
                        {displayCode === unit.code ? (
                          <strong>واحد نمایش</strong>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy || !unit.isActive}
                            onClick={() => void chooseDisplay(unit.code)}
                          >
                            انتخاب
                          </Button>
                        )}
                        {!unit.isBase ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void patchUnit(unit, { isActive: !unit.isActive })}
                          >
                            {unit.isActive ? 'غیرفعال' : 'فعال'}
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="rpt-glossary__title">افزودن واحد تازه</h3>
            <div className="adm-form-grid">
              <FormField label="کد (لاتین)">
                <Input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} />
              </FormField>
              <FormField label="نام">
                <Input value={name} onChange={(event) => setName(event.target.value)} />
              </FormField>
              <FormField label="نماد (اختیاری)">
                <Input value={symbol} onChange={(event) => setSymbol(event.target.value)} />
              </FormField>
              <FormField label="روش تعریف نسبت">
                <Select
                  value={method}
                  onChange={(event) => setMethod(event.target.value as 'unit_to_base' | 'base_to_unit')}
                >
                  <option value="unit_to_base">۱ واحد جدید = چند واحد پایه</option>
                  <option value="base_to_unit">۱ واحد پایه = چند واحد جدید</option>
                </Select>
              </FormField>
              <FormField label="مقدار نسبت">
                <Input value={ratio} onChange={(event) => setRatio(event.target.value)} />
              </FormField>
              <FormField label="تعداد اعشار">
                <Input value={decimals} onChange={(event) => setDecimals(event.target.value)} />
              </FormField>
            </div>
            <p className="prj-note">
              نسبت نهایی: ۱ واحد جدید = {previewFactor === null ? '—' : formatNumberFa(previewFactor)} واحد پایه
            </p>
            <div className="prj-actions">
              <Button
                variant="primary"
                size="sm"
                loading={busy}
                disabled={!code || !name || previewFactor === null}
                onClick={() => void addUnit()}
              >
                افزودن واحد
              </Button>
            </div>

            <h3 className="rpt-glossary__title">تاریخچهٔ تنظیمات واحد</h3>
            {history.length === 0 ? (
              <p className="prj-note">تغییری ثبت نشده است.</p>
            ) : (
              <ul className="prj-timeline">
                {history.map((row) => (
                  <li key={row.id}>
                    <span className="prj-timeline__meta">
                      {ACTION_LABEL[row.action] ?? row.action}
                      {row.unitCode ? ` · ${row.unitCode}` : ''}
                    </span>
                    <p>{row.note ?? '—'}</p>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
