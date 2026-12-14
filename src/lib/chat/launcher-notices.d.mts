/** Type declarations for chat launcher notice queue. */

export declare const LAUNCHER_NOTICE_TTL_MS: number;
export declare const LAUNCHER_NOTICE_EXIT_MS: number;
export declare const MAX_LAUNCHER_NOTICES: number;
export declare const LAUNCHER_NOTICE_REPLAY_GRACE_MS: number;

export interface LauncherNotice {
  id: string;
  conversationId: string;
  peerId: string | null;
  peerName: string;
  preview: string;
  createdAt: string;
  leaving?: boolean;
}

export declare function launcherNoticeIdForEvent(
  payload: Record<string, unknown> | null | undefined,
  fallbackSeq?: number | string | null,
): string;
export declare function isFreshLauncherEvent(
  createdAt: string | null | undefined,
  mountedAt: number,
  graceMs?: number,
): boolean;
export declare function addLauncherNotice(
  list: readonly LauncherNotice[],
  notice: LauncherNotice,
  max?: number,
): { list: LauncherNotice[]; added: boolean; evicted: string[] };
export declare function removeLauncherNotice(
  list: readonly LauncherNotice[],
  id: string,
): LauncherNotice[];
export declare function markLeavingLauncherNotices(
  list: readonly LauncherNotice[],
): LauncherNotice[];
export declare function findLauncherEventMessage<
  T extends { id?: string; conversationId?: string; seq?: number | string },
>(
  messages: readonly T[] | null | undefined,
  payload: Record<string, unknown> | null | undefined,
): T | null;
export declare function buildLauncherFallbackNotice(
  conversation: {
    id?: string;
    peer?: {
      id?: string | null;
      firstName?: string | null;
      lastName?: string | null;
      displayName?: string | null;
      username?: string | null;
    } | null;
    lastMessagePreview?: string | null;
  } | null | undefined,
  id: string,
  createdAt?: string | null,
): LauncherNotice | null;
export declare function buildLauncherNotice(message: {
  id?: string;
  conversationId?: string;
  senderId?: string | null;
  senderName?: string;
  kind?: string;
  body?: string | null;
  files?: unknown[];
  links?: unknown[];
  createdAt?: string;
} | null | undefined): LauncherNotice | null;
