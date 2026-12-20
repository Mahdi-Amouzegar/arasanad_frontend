import type { SVGProps } from 'react';
import { cx } from '@/lib/cx';
import { TABLER_FILLED } from '@/lib/icons/tabler-filled';
import { TABLER_OUTLINE, type TablerOutlineName } from '@/lib/icons/tabler-outline';
import { LEGACY_ICON_MAP, type LegacyIconName } from '@/lib/icons/legacy';
import { ICON_SEMANTICS, type IconSemanticKey, type IconTone } from '@/lib/icons/semantics';

/**
 * مجموعه‌ی آیکون یکپارچه — Batch 8 / زیرفاز ۲۱.
 *
 * ⚠️ قواعد خانواده‌ی بصری (design.md §10.2):
 *   - همه با viewBox یکسان ۲۴×۲۴
 *   - همه خطی (fill: none)، ضخامت خط ۱٫۸
 *   - سر و گوشه‌ی خطوط گرد
 *   - بدون آیکون تو‌در‌تو یا دو‌رنگ
 *
 * ⚠️ منبع گلیف‌ها: Tabler Icons (MIT) — زیرمجموعهٔ منتخب در `src/lib/icons/`.
 *    نام‌های قدیمی از طریق `LEGACY_ICON_MAP` سازگار می‌مانند؛ مصرف‌کننده‌های
 *    جدید باید کلید معنایی `semantic` را از `ICON_SEMANTICS` بدهند.
 *
 * ⚠️ هر مفهوم وضعیت باید آیکون متمایز داشته باشد؛ یک آیکون برای دو مفهوم
 *    مختلف استفاده نمی‌شود (جز در خانواده‌های متفاوت که معنای یکسانی دارند).
 */

export type IconName = TablerOutlineName | LegacyIconName;

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  /** نام گلیف (Tabler) یا نام قدیمی سازگار */
  name?: IconName;
  /** کلید معنایی مرکزی — روش ترجیحی برای مصرف‌کننده‌های دامنه‌ای */
  semantic?: IconSemanticKey;
  size?: number;
  /** اگر آیکون تنها حامل معناست، این را بدهید تا صفحه‌خوان بخواند */
  label?: string;
  /** در صورت وجود، نسخهٔ filled همان گلیف را ترجیح می‌دهد (حالت فعال/تأکید) */
  filled?: boolean;
  /** رنگ از توکن‌های معنایی — نه مقدار خام */
  tone?: IconTone;
  /** چرخش پیوسته برای حالت بارگذاری (با prefers-reduced-motion خاموش می‌شود) */
  spin?: boolean;
}

function resolveGlyph(name: IconName): TablerOutlineName {
  const legacy = (LEGACY_ICON_MAP as Record<string, string>)[name];
  return (legacy ?? name) as TablerOutlineName;
}

export function Icon({
  name,
  semantic,
  size = 18,
  label,
  filled = false,
  tone,
  spin = false,
  className,
  style,
  ...rest
}: IconProps) {
  let glyph: string;
  let useFilled = filled;
  let directional = false;

  if (semantic) {
    const definition = ICON_SEMANTICS[semantic];
    glyph = definition.icon;
    directional = 'directional' in definition && definition.directional === true;
    if (filled && 'activeIcon' in definition && definition.activeIcon) {
      glyph = definition.activeIcon;
      useFilled = true;
    }
  } else if (name) {
    glyph = resolveGlyph(name);
  } else {
    throw new Error('Icon: either `name` or `semantic` is required');
  }

  const filledPaths = useFilled
    ? TABLER_FILLED[glyph as keyof typeof TABLER_FILLED]
    : undefined;
  const paths = filledPaths ?? TABLER_OUTLINE[glyph as TablerOutlineName] ?? TABLER_OUTLINE.file;
  const isFilled = Boolean(filledPaths);
  const decorative = !label;

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={isFilled ? 'currentColor' : 'none'}
      stroke={isFilled ? 'none' : 'currentColor'}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : 'img'}
      aria-label={label}
      focusable="false"
      data-icon={glyph}
      className={cx(
        'icon',
        tone && `icon--tone-${tone}`,
        directional && 'icon--directional',
        spin && 'icon--spin',
        className,
      )}
      style={{ flex: 'none', ...style }}
      {...rest}
    >
      {paths.map((d, index) => (
        <path key={index} d={d} />
      ))}
    </svg>
  );
}
