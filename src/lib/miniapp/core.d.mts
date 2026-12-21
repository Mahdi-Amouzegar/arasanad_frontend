export declare const MINIAPP_VIEWS: readonly string[];

export declare function parseInitDataFromHash(hash: string | null | undefined): string | null;
export declare function resolveInitData(webAppInitData: string | null | undefined, hash: string | null | undefined): string | null;
export declare function parseThemeFromHash(hash: string | null | undefined): Record<string, string> | null;
export declare function isSafeTelegramColor(value: unknown): boolean;
export declare function looksLikeInitData(value: unknown): boolean;

export declare const ANALYTICS_METRICS: ReadonlyArray<{ value: 'payments' | 'orders' | 'cancelled'; label: string }>;
export declare function metricLabel(metric: string): string;
export declare function formatPercentFa(percent: number | null | undefined): string;
export declare function clampPeriodIndex(next: number, count: number): number;
export declare function buildAnalyticsQuery(input: {
  metric?: string;
  from?: string;
  to?: string;
  customerIds?: string[];
}): string;
export declare function barWidthPercent(value: number, max: number): number;
