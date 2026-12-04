'use client';

/**
 * فاز ۱۲٫۵۴ — ماتریس نرخ‌نامه (نوع سفارش × زبان).
 *
 * منبع نرخ همان `GET /pricing/catalog` است؛ هیچ نرخی از فایل ایستا خوانده
 * نمی‌شود. فقط ترکیب‌های فعال دارای نرخ معتبر نمایش داده می‌شوند.
 *
 * ⚠️ واحد پول فقط در عنوان ستون می‌آید؛ تکرار «تومان» در هر سلول جدول را
 *    شلوغ و اسکن آن را کند می‌کرد.
 */

import { useMemo, useState } from 'react';
import { Money } from '@/components/ui/Money';
import { rateFor, type PublicPricingCatalog } from '@/lib/pricing/api';

export interface PricingMatrixProps {
  catalog: PublicPricingCatalog;
}

export function PricingMatrix({ catalog }: PricingMatrixProps) {
  const types = useMemo(
    () => catalog.types.filter((item) => item.isActive),
    [catalog.types],
  );
  const languages = useMemo(
    () => catalog.languages.filter((item) => item.isActive),
    [catalog.languages],
  );

  /** فقط ردیف‌هایی که حداقل یک نرخ معتبر دارند. */
  const rows = useMemo(
    () => types
      .map((type) => ({
        type,
        cells: languages.map((language) => ({
          language,
          price: rateFor(catalog, type.id, language.id),
        })),
      }))
      .filter((row) => row.cells.some((cell) => cell.price !== null)),
    [catalog, types, languages],
  );

  const [activeLanguage, setActiveLanguage] = useState<string>(
    () => languages[0]?.id ?? '',
  );

  if (rows.length === 0 || languages.length === 0) return null;

  const selectedLanguage =
    languages.find((item) => item.id === activeLanguage) ?? languages[0];
  if (!selectedLanguage) return null;

  return (
    <div className="pricing-matrix">
      {/* دسکتاپ و تبلت: جدول ماتریسی */}
      <div className="prj-table-wrap pricing-matrix__table">
        <table className="prj-table">
          <caption className="pricing-matrix__caption">
            نرخ هر صفحه به تومان، به تفکیک نوع سفارش و زبان
          </caption>
          <thead>
            <tr>
              <th scope="col">نوع سفارش</th>
              {languages.map((language) => (
                <th scope="col" key={language.id} className="pricing-matrix__rate">
                  {language.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.type.id}>
                <th scope="row" className="pricing-matrix__type">{row.type.name}</th>
                {row.cells.map((cell) => (
                  <td key={cell.language.id} className="pricing-matrix__rate">
                    {cell.price === null
                      ? <span className="pricing-matrix__empty">—</span>
                      : <Money value={cell.price} withUnit={false} />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* موبایل: انتخاب زبان + نرخ هر نوع */}
      <div className="pricing-matrix__mobile">
        <div className="pricing-matrix__langs" role="group" aria-label="انتخاب زبان">
          {languages.map((language) => (
            <button
              key={language.id}
              type="button"
              className="pricing-matrix__lang"
              aria-pressed={language.id === selectedLanguage.id}
              onClick={() => setActiveLanguage(language.id)}
            >
              {language.name}
            </button>
          ))}
        </div>
        <ul className="pricing-matrix__list">
          {rows.map((row) => {
            const price = rateFor(catalog, row.type.id, selectedLanguage.id);
            return (
              <li key={row.type.id}>
                <span>{row.type.name}</span>
                <strong>
                  {price === null
                    ? <span className="pricing-matrix__empty">—</span>
                    : <Money value={price} />}
                </strong>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
