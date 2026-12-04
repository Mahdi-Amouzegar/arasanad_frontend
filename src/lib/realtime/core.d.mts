/** Type declarations for the pure realtime core (`core.mjs`). */

export declare function wsUrl(apiBase: string, wsPath: string): string;
export declare function realtimeCursorKey(userId: string): string;

export interface RealtimeEventLike {
  id: string;
  type: string;
  seq: number;
  payload?: unknown;
  createdAt?: string;
}

export declare function isRealtimeEvent(value: unknown): value is RealtimeEventLike;
export declare function dedupeRealtimeEvents<T extends { id: string }>(events: readonly T[]): T[];
export declare function nextCursorFrom(
  events: readonly { seq: number }[],
  fallback?: number,
): number;

export interface ProjectEventFields {
  projectId: string;
  code: string;
  status: string;
  fromStatus: string;
}
export declare function projectEventFields(event: unknown): ProjectEventFields;
export declare function applyProjectStatus<T extends { id?: string; status?: string }>(
  rows: readonly T[] | null | undefined,
  event: unknown,
): T[];
export declare function claimRealtimeEventId(seen: Set<string>, id: unknown): boolean;

/**
 * ادغام فهرست تازه با نسخهٔ فعلی و حفظ هویت اشیای بدون تغییر
 * (فاز ۱۲٫۵۴ — جلوگیری از رندر دوبارهٔ ردیف‌های دست‌نخورده).
 */
export declare function mergeProjectRows<T extends { id?: string }>(
  previous: readonly T[] | null | undefined,
  next: readonly T[],
): T[];

export declare function reconnectDelay(attempt: number, jitter?: number): number;
