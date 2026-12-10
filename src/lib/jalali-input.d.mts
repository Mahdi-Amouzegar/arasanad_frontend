import type { JalaliParts } from './jalali-core.mjs';

export declare function toFaDigits(value: string | number): string;
export declare function toEnDigits(value: string | number): string;

export declare function isIsoDate(value: unknown): boolean;
export declare function isValidJalaliDate(parts: JalaliParts | null | undefined): boolean;

/** `YYYY-MM-DD` میلادی → اجزای جلالی؛ ورودی نامعتبر → `null`. */
export declare function jalaliFromIsoDate(value: string): JalaliParts | null;

/** اجزای جلالی → `YYYY-MM-DD` میلادی (قرارداد فیلتر بازه در API). */
export declare function isoDateFromJalali(parts: JalaliParts | null | undefined): string | null;

export declare function compareJalali(a: JalaliParts | null, b: JalaliParts | null): number;
export declare function formatJalaliLongFa(parts: JalaliParts | null | undefined): string;
export declare function formatJalaliNumericFa(parts: JalaliParts | null | undefined): string;
export declare function formatJalaliMonthFa(jy: number, jm: number): string;
export declare function parseJalaliText(text: string): JalaliParts | null;
