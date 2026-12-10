export interface JalaliParts {
  jy: number;
  jm: number;
  jd: number;
}

export interface GregorianParts {
  gy: number;
  gm: number;
  gd: number;
}

export interface JalaliMonthMatrix {
  jy: number;
  jm: number;
  length: number;
  leading: number;
  weeks: (number | null)[][];
}

export declare const JALALI_MIN_YEAR: number;
export declare const JALALI_MAX_YEAR: number;
export declare const JALALI_MONTHS: readonly string[];
export declare const JALALI_WEEKDAYS: readonly string[];
export declare const JALALI_WEEKDAYS_SHORT: readonly string[];

export declare function jalCal(jy: number): { leap: number; gy: number; march: number };
export declare function g2d(gy: number, gm: number, gd: number): number;
export declare function d2g(jdn: number): GregorianParts;
export declare function j2d(jy: number, jm: number, jd: number): number;
export declare function d2j(jdn: number): JalaliParts;
export declare function toJalali(gy: number, gm: number, gd: number): JalaliParts;
export declare function toGregorian(jy: number, jm: number, jd: number): GregorianParts;
export declare function jalaliMonthLength(jy: number, jm: number): number;
export declare function isJalaliLeap(jy: number): boolean;
export declare function jalaliMonthName(jm: number): string;

export declare function jalaliWeekdayOf(jy: number, jm: number, jd: number): number;
export declare function shiftJalaliMonth(
  jy: number,
  jm: number,
  delta: number,
): { jy: number; jm: number };
export declare function clampJalaliDay(jy: number, jm: number, jd: number): number;
export declare function jalaliMonthMatrix(jy: number, jm: number): JalaliMonthMatrix;
