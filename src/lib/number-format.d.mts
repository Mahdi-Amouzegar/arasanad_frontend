/** اعلان نوع Formatter مرکزی اعداد نمایشی (Batch 13). */
export declare const FA_THOUSANDS: '٬';
export declare const FA_DECIMAL: '٫';
export declare function toNumeric(value: number | string | null | undefined): number | null;
export declare function formatUserNumber(value: number | string | null | undefined, options?: { decimals?: number }): string;
export declare function formatPercentFa(value: number | string | null | undefined, decimals?: number): string;
export declare function formatCountFa(value: number | string | null | undefined): string;
export { toFaDigits, toEnDigits } from './jalali-input.mjs';
