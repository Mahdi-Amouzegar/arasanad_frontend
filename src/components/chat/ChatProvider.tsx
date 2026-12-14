'use client';

/**
 * وضعیت سراسری گفتگو — «بخش مستقل قابل فعال‌سازی از هر جای برنامه».
 *
 * ⚠️ تنها نقطه‌ای که وضعیت چت را نگه می‌دارد. هیچ صفحه‌ای چت را دوباره
 *    پیاده‌سازی نمی‌کند؛ کافی است `useChat().openChat(...)` صدا زده شود.
 *
 * ⚠️ دو نمایش (`drawer` / `popover`) دقیقاً یک وضعیت مشترک دارند؛
 *    بنابراین جابه‌جایی میان دراور راست و پنجره‌ی شناور، گفتگو را نمیشکند.
 *
 * ⚠️ ترتیب پیام‌ها براساس `seq` سروری است (`mergeMessages`)؛ ساعت
 *    کلاینت فقط برای Polling استفاده می‌شود، نه ترتیب یا شناسه.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/lib/account';
import { useAlert } from '@/components/ui/AlertProvider';
import { createChatApi, type SendMessageBody } from '@/lib/chat/api';
import {
  createNonce,
  mergeMessages,
  pollDelayFor,
  readOwnerTabId,
  type ChatConversation,
  type ChatMessage,
  type ChatPeer,
} from '@/lib/chat/core.mjs';
import {
  addLauncherNotice,
  buildLauncherFallbackNotice,
  buildLauncherNotice,
  findLauncherEventMessage,
  isFreshLauncherEvent,
  launcherNoticeIdForEvent,
  LAUNCHER_NOTICE_EXIT_MS,
  LAUNCHER_NOTICE_TTL_MS,
  markLeavingLauncherNotices,
  removeLauncherNotice,
  type LauncherNotice,
} from '@/lib/chat/launcher-notices.mjs';
import type { SelectedFile, SelectedLink } from '@/components/files/FileManagerModal';
import { usePollLeader } from '@/lib/connectivity/poll-leader';
import { useRealtimeEvent, useRealtimeStatus } from '@/components/system/RealtimeProvider';
import { MAX_FORWARD_SELECTION } from '@/lib/chat/forward-core.mjs';

export type ChatVariant = 'drawer' | 'popover';
export type ChatView = 'list' | 'thread';

export interface OpenChatInput {
  peerUserId?: string;
  projectId?: string;
  /** فاز ۱۲٫۸-و: باز کردن مستقیم گفتگوی شناخته‌شده (مانند کلیک روی اعلان). */
  conversationId?: string;
  /** عنوان بستر، فقط برای نمایش در سربرگ */
  projectLabel?: string;
}

interface ChatContextValue {
  open: boolean;
  variant: ChatVariant;
  view: ChatView;
  conversationId: string | null;
  activePeer: ChatPeer | null;
  projectId: string | null;
  projectLabel: string | null;
  conversations: ChatConversation[];
  messages: ChatMessage[];
  hasMoreConversations: boolean;
  hasMoreMessages: boolean;
  loadingConversations: boolean;
  loadingMessages: boolean;
  searching: boolean;
  searchResults: ChatPeer[];
  busy: boolean;
  error: string | null;
  unreadTotal: number;
  /** فاز ۱۲٫۲۰-B: پیام تازه در مکالمهای غیرفعال — برای حالت Launcher. */
  freshMessage: boolean;
  /** اعلان‌های موقت پیام‌های تازه؛ جدیدترین در ابتدای آرایه. */
  launcherNotices: LauncherNotice[];
  dismissLauncherNotice: (id: string) => void;
  dismissAllLauncherNotices: () => void;
  signedIn: boolean;
  /** فاز ۱۲٫۱۱ — انتخاب چندپیامی و وضعیت پنجره فوروارد */
  selectedMessageIds: string[];
  forwardOpen: boolean;

  openList: (variant?: ChatVariant) => void;
  openChat: (input: OpenChatInput, variant?: ChatVariant) => Promise<void>;
  close: () => void;
  backToList: () => void;
  setVariant: (variant: ChatVariant) => void;
  refreshConversations: () => Promise<void>;
  loadMoreConversations: () => Promise<void>;
  loadMoreMessages: () => Promise<void>;
  searchUsers: (query: string) => Promise<void>;
  clearSearch: () => void;
  openWithUser: (user: ChatPeer) => Promise<void>;
  sendText: (text: string, files?: SelectedFile[], links?: SelectedLink[]) => Promise<boolean>;
  sendAttachments: (files: SelectedFile[], links: SelectedLink[]) => Promise<boolean>;
  toggleSelectedMessage: (id: string) => void;
  setSelectedMessages: (ids: string[]) => void;
  clearSelection: () => void;
  openForwardDialog: () => void;
  closeForwardDialog: () => void;
  finishForward: () => void;
  clearError: () => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

function messageOf(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message ?? '');
  }
  return 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید';
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const { user, token, authedRequest } = useAuth();
  const { showToast } = useAlert();
  const api = useMemo(() => createChatApi(authedRequest), [authedRequest]);
  const signedIn = Boolean(user && token);
  // فاز ۱۰ (O-99): فقط تب رهبر پایش پس‌زمینه می‌کند؛ بقیه از پخش تب می‌گیرند.
  const { isLeader, online, multiplier, tabId, publish, subscribe } = usePollLeader();
  const { connected } = useRealtimeStatus();

  const [open, setOpen] = useState(false);
  const [variant, setVariant] = useState<ChatVariant>('drawer');
  const [view, setView] = useState<ChatView>('list');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [activePeer, setActivePeer] = useState<ChatPeer | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectLabel, setProjectLabel] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMoreConversations, setHasMoreConversations] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<ChatPeer[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [freshMessage, setFreshMessage] = useState(false);
  const freshIdsRef = useRef<Set<string>>(new Set());
  const [launcherNotices, setLauncherNotices] = useState<LauncherNotice[]>([]);
  const launcherNoticesRef = useRef<LauncherNotice[]>([]);
  const launcherTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const launcherExitTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const launcherAllExitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenLauncherIdsRef = useRef<Set<string>>(new Set());
  const mountedAtRef = useRef(Date.now());
  const conversationsRef = useRef<ChatConversation[]>([]);
  const activeClaimsRef = useRef<Record<string, string[]>>({});
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [forwardOpen, setForwardOpen] = useState(false);

  // refs برای Polling تا اثر وابسته به باز/بسته‌شدن پنجره دوباره ساخته نشود
  const openRef = useRef(open);
  const conversationRef = useRef(conversationId);
  openRef.current = open;
  conversationRef.current = conversationId;
  conversationsRef.current = conversations;

  const requireSession = useCallback(() => {
    if (signedIn) return true;
    showToast({
      type: 'info',
      title: 'ورود لازم است',
      message: 'برای گفتگو نخست وارد حساب خود شوید.',
    });
    return false;
  }, [signedIn, showToast]);

  const clearSelection = useCallback(() => {
    setSelectedMessageIds([]);
    setForwardOpen(false);
  }, []);

  /* ── اعلان‌های موقت Launcher: صف مستقل، تایمر مستقل، پاک‌سازی کامل ── */
  const dismissLauncherNotice = useCallback((id: string) => {
    if (!id) return;
    if (!launcherNoticesRef.current.some((item) => item.id === id)) return;
    const ttl = launcherTimersRef.current.get(id);
    if (ttl) {
      clearTimeout(ttl);
      launcherTimersRef.current.delete(id);
    }
    const leaving = launcherNoticesRef.current.map((item) => (
      item.id === id ? { ...item, leaving: true } : item
    ));
    launcherNoticesRef.current = leaving;
    setLauncherNotices(leaving);
    if (launcherExitTimersRef.current.has(id)) return;
    const exitTimer = setTimeout(() => {
      launcherExitTimersRef.current.delete(id);
      const next = removeLauncherNotice(launcherNoticesRef.current, id);
      launcherNoticesRef.current = next;
      setLauncherNotices(next);
    }, LAUNCHER_NOTICE_EXIT_MS);
    launcherExitTimersRef.current.set(id, exitTimer);
  }, []);

  const dismissAllLauncherNotices = useCallback(() => {
    if (launcherNoticesRef.current.length === 0) return;
    for (const timer of launcherTimersRef.current.values()) clearTimeout(timer);
    launcherTimersRef.current.clear();
    const leaving = markLeavingLauncherNotices(launcherNoticesRef.current);
    launcherNoticesRef.current = leaving;
    setLauncherNotices(leaving);
    if (launcherAllExitTimerRef.current) clearTimeout(launcherAllExitTimerRef.current);
    launcherAllExitTimerRef.current = setTimeout(() => {
      launcherAllExitTimerRef.current = null;
      for (const timer of launcherExitTimersRef.current.values()) clearTimeout(timer);
      launcherExitTimersRef.current.clear();
      launcherNoticesRef.current = [];
      setLauncherNotices([]);
    }, LAUNCHER_NOTICE_EXIT_MS);
  }, []);

  const pushLauncherNotice = useCallback((notice: LauncherNotice) => {
    if (!notice?.id) return;
    if (launcherNoticesRef.current.some((item) => item.id === notice.id)) return;
    if (launcherAllExitTimerRef.current) {
      clearTimeout(launcherAllExitTimerRef.current);
      launcherAllExitTimerRef.current = null;
    }
    const { list, evicted } = addLauncherNotice(launcherNoticesRef.current, notice);
    for (const id of evicted) {
      const ttl = launcherTimersRef.current.get(id);
      if (ttl) {
        clearTimeout(ttl);
        launcherTimersRef.current.delete(id);
      }
    }
    launcherNoticesRef.current = list;
    setLauncherNotices(list);
    if (!launcherTimersRef.current.has(notice.id)) {
      const timer = setTimeout(() => {
        launcherTimersRef.current.delete(notice.id);
        dismissLauncherNotice(notice.id);
      }, LAUNCHER_NOTICE_TTL_MS);
      launcherTimersRef.current.set(notice.id, timer);
    }
  }, [dismissLauncherNotice]);

  /** ساخت اعلان از رویداد واقعی Realtime با حذف تکراری‌ها و Replay تاریخی. */
  const queueLauncherNoticeFromEvent = useCallback(
    (event: { payload?: Record<string, unknown>; createdAt?: string; seq?: number }) => {
      if (!signedIn) return;
      const payload = event.payload ?? {};
      const conversationId = typeof payload.conversationId === 'string'
        ? payload.conversationId.trim()
        : '';
      const messageId = typeof payload.messageId === 'string' ? payload.messageId.trim() : '';
      const key = launcherNoticeIdForEvent(payload, event.seq);
      if (!conversationId || !key) return;
      if (!isFreshLauncherEvent(event.createdAt, mountedAtRef.current)) return;
      if (seenLauncherIdsRef.current.has(key)) return;
      seenLauncherIdsRef.current.add(key);
      if (seenLauncherIdsRef.current.size > 500) {
        const oldest = [...seenLauncherIdsRef.current].slice(0, 250);
        for (const id of oldest) seenLauncherIdsRef.current.delete(id);
      }
      if (typeof document !== 'undefined' && document.hidden) return;
      void (async () => {
        try {
          const page = await api.listMessages(conversationId, undefined, 20);
          // ⚠️ فقط پیام هم‌شناسهٔ همین رویداد مجاز است؛ اگر پیدا نشد،
          //    «آخرین پیام گفتگو» جای آن را نمی‌گیرد تا متن پیام دیگری
          //    به این رویداد نسبت داده نشود.
          const message = findLauncherEventMessage(page.messages, {
            conversationId,
            messageId,
            seq: payload.seq,
          });
          if (!message) return;
          if (user?.id && message.senderId === user.id) return;
          const notice = buildLauncherNotice(message);
          if (notice) pushLauncherNotice(notice);
        } catch {
          const conversation = conversationsRef.current.find((item) => item.id === conversationId);
          if (!conversation) return;
          // ⚠️ در خطای API، پیش‌نمایش گفتگو ممکن است متعلق به پیام دیگری باشد؛
          //    فقط اعلان عمومی و بدون متن پیام ساخته می‌شود.
          const notice = buildLauncherFallbackNotice(conversation, key, event.createdAt ?? '');
          if (notice) pushLauncherNotice(notice);
        }
      })();
    },
    [api, pushLauncherNotice, signedIn, user?.id],
  );

  /** پاک‌سازی همه تایمر‌ها هنگام تغییر کاربر/خروج یا Unmount. */
  useEffect(() => {
    const timers = launcherTimersRef.current;
    const exitTimers = launcherExitTimersRef.current;
    mountedAtRef.current = Date.now();
    seenLauncherIdsRef.current.clear();
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    for (const timer of exitTimers.values()) clearTimeout(timer);
    exitTimers.clear();
    if (launcherAllExitTimerRef.current) {
      clearTimeout(launcherAllExitTimerRef.current);
      launcherAllExitTimerRef.current = null;
    }
    launcherNoticesRef.current = [];
    setLauncherNotices([]);
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      for (const timer of exitTimers.values()) clearTimeout(timer);
      exitTimers.clear();
      if (launcherAllExitTimerRef.current) {
        clearTimeout(launcherAllExitTimerRef.current);
        launcherAllExitTimerRef.current = null;
      }
    };
  }, [user?.id, signedIn]);

  const toggleSelectedMessage = useCallback((id: string) => {
    if (!id) return;
    setSelectedMessageIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= MAX_FORWARD_SELECTION) return prev;
      return [...prev, id];
    });
  }, []);

  const setSelectedMessages = useCallback((ids: string[]) => {
    setSelectedMessageIds(Array.from(new Set(ids.filter(Boolean))).slice(0, MAX_FORWARD_SELECTION));
  }, []);

  const openForwardDialog = useCallback(() => {
    if (selectedMessageIds.length > 0) setForwardOpen(true);
  }, [selectedMessageIds.length]);

  const closeForwardDialog = useCallback(() => setForwardOpen(false), []);
  const finishForward = useCallback(() => {
    setForwardOpen(false);
    setSelectedMessageIds([]);
  }, []);

  const refreshConversations = useCallback(async () => {
    if (!signedIn) return;
    setLoadingConversations(true);
    try {
      const page = await api.listConversations();
      setConversations(page.conversations);
      setHasMoreConversations(page.hasMore);
      if (isLeader) publish('chat', { conversations: page.conversations });
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoadingConversations(false);
    }
  }, [api, isLeader, publish, signedIn]);

  const refreshUnread = useCallback(async () => {
    if (!signedIn) return;
    try {
      setUnreadTotal(await api.unreadCount());
    } catch {
      /* شمارنده اختیاری است؛ شکست آن گفتگو را مختل نمی‌کند */
    }
  }, [api, signedIn]);

  /** اسنپشات کامل chat شامل شمارنده و پرچم پیام تازه برای تب‌های پیرو. */
  const publishChatSnapshot = useCallback(
    (count: number) => {
      if (!signedIn || !isLeader) return;
      publish('chat', {
        unreadTotal: Math.max(0, Number(count) || 0),
        freshConversationIds: [...freshIdsRef.current],
      });
    },
    [isLeader, publish, signedIn],
  );

  /** اسنپشات پیام‌های مکالمه فعال توسط صاحب خواندن پخش می‌شود. */
  const publishThreadSnapshot = useCallback(
    (id: string, nextMessages: ChatMessage[]) => {
      if (!signedIn) return;
      publish('chat-thread', { conversationId: id, messages: nextMessages });
    },
    [publish, signedIn],
  );

  const clearFreshConversation = useCallback((id: string | null | undefined) => {
    if (!id) return;
    freshIdsRef.current.delete(id);
    setFreshMessage(freshIdsRef.current.size > 0);
  }, []);

  /** اعلام activeبودن مکالمه در همین تب تا `readOwner` مشخص شود. */
  const publishActiveClaim = useCallback(
    (id: string | null, active: boolean) => {
      if (!id || !signedIn) return;
      const claims = { ...activeClaimsRef.current };
      const ids = new Set(claims[id] ?? []);
      if (active) ids.add(tabId);
      else ids.delete(tabId);
      if (ids.size > 0) claims[id] = [...ids];
      else delete claims[id];
      activeClaimsRef.current = claims;
      publish('chat-active', { conversationId: id, tabId, active });
    },
    [publish, signedIn, tabId],
  );

  const isReadOwner = useCallback(
    (id: string | null) => Boolean(id && readOwnerTabId(activeClaimsRef.current, id, tabId) === tabId),
    [tabId],
  );

  const syncUnread = useCallback(async () => {
    if (!signedIn) return;
    try {
      const count = Math.max(0, Number(await api.unreadCount()) || 0);
      setUnreadTotal(count);
      publishChatSnapshot(count);
    } catch {
      /* unread count is optional */
    }
  }, [api, publishChatSnapshot, signedIn]);

  const loadMessages = useCallback(
    async (id: string) => {
      setLoadingMessages(true);
      try {
        const page = await api.listMessages(id);
        setMessages(mergeMessages([], page.messages));
        setHasMoreMessages(page.hasMore);
        setError(null);
      } catch (err) {
        setError(messageOf(err));
      } finally {
        setLoadingMessages(false);
      }
    },
    [api],
  );

  const openList = useCallback(
    (nextVariant: ChatVariant = 'drawer') => {
      if (!requireSession()) return;
      dismissAllLauncherNotices();
      clearSelection();
      publishActiveClaim(conversationId, false);
      setVariant(nextVariant);
      setView('list');
      setConversationId(null);
      setActivePeer(null);
      setOpen(true);
      setError(null);
      void refreshConversations();
    },
    [clearSelection, conversationId, dismissAllLauncherNotices, publishActiveClaim, requireSession, refreshConversations],
  );

  const openChat = useCallback(
    async (input: OpenChatInput, nextVariant: ChatVariant = 'drawer') => {
      if (!requireSession()) return;
      dismissAllLauncherNotices();
      clearSelection();
      publishActiveClaim(conversationId, false);
      setVariant(nextVariant);
      setOpen(true);
      setView('thread');
      setBusy(true);
      setError(null);
      setProjectLabel(input.projectLabel ?? null);
      try {
        let peerId = input.peerUserId?.trim() ?? '';
        const contextProjectId = input.projectId?.trim() ?? null;
        const directConversationId = input.conversationId?.trim() ?? '';

        // فاز ۱۲٫۸-و: اگر شناسهٔ گفتگو معلوم است، همان مکالمه را مستقیماً
        // باز می‌کنیم تا کاربر نیازی به پیدا کردن آن در فهرست نداشته باشد.
        if (directConversationId) {
          const page = await api.listConversations();
          const found = page.conversations.find((row) => row.id === directConversationId);
          if (!found) throw new Error('گفتگو یافت نشد');
          setConversationId(found.id);
          publishActiveClaim(found.id, true);
          setActivePeer(found.peer);
          setProjectId(found.projectId);
          await loadMessages(found.id);
          clearFreshConversation(found.id);
          if (isReadOwner(found.id)) {
            void api.markRead(found.id).then(syncUnread).catch(() => undefined);
          }
          void refreshConversations();
          return;
        }

        // بند ۳: مخاطب سفارش ازپیشتعیین‌شده است؛ سرور تصمیم می‌گیرد.
        if (!peerId && contextProjectId) {
          const result = await api.peerByProject(contextProjectId);
          peerId = result.peer.id;
        }
        if (!peerId) throw new Error('مخاطب گفتگو مشخص نشده است');

        const { conversation } = await api.openConversation(peerId, contextProjectId ?? undefined);
        setConversationId(conversation.id);
        publishActiveClaim(conversation.id, true);
        setActivePeer(conversation.peer);
        setProjectId(conversation.projectId ?? contextProjectId);
        await loadMessages(conversation.id);
        // ورود به گفتگو = خواندهشدن پیام‌ها (نه بازکردن فهرست)
        clearFreshConversation(conversation.id);
        if (isReadOwner(conversation.id)) {
          void api.markRead(conversation.id).then(syncUnread).catch(() => undefined);
        }
        void refreshConversations();
      } catch (err) {
        setError(messageOf(err));
        showToast({ type: 'error', title: 'باز کردن گفتگو انجام نشد', message: messageOf(err) });
      } finally {
        setBusy(false);
      }
    },
    [api, clearFreshConversation, clearSelection, conversationId, dismissAllLauncherNotices, isReadOwner, loadMessages, publishActiveClaim, refreshConversations, requireSession, showToast, syncUnread],
  );

  const close = useCallback(() => {
    publishActiveClaim(conversationId, false);
    setOpen(false);
    clearSelection();
  }, [clearSelection, conversationId, publishActiveClaim]);

  const backToList = useCallback(() => {
    publishActiveClaim(conversationId, false);
    clearSelection();
    setView('list');
    setConversationId(null);
    setActivePeer(null);
    setMessages([]);
    setError(null);
    void refreshConversations();
  }, [clearSelection, conversationId, publishActiveClaim, refreshConversations]);

  const loadMoreConversations = useCallback(async () => {
    if (!signedIn || loadingConversations || !hasMoreConversations) return;
    setLoadingConversations(true);
    try {
      const page = await api.listConversations(20, conversations.length);
      setConversations((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...page.conversations.filter((item) => !seen.has(item.id))];
      });
      setHasMoreConversations(page.hasMore);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoadingConversations(false);
    }
  }, [api, conversations.length, hasMoreConversations, loadingConversations, signedIn]);

  const loadMoreMessages = useCallback(async () => {
    const id = conversationId;
    if (!signedIn || !id || loadingMessages || !hasMoreMessages || messages.length === 0) return;
    setLoadingMessages(true);
    try {
      const before = Math.min(...messages.map((m) => Number(m.seq) || 0));
      const page = await api.listMessages(id, before);
      setMessages((prev) => mergeMessages(prev, page.messages));
      setHasMoreMessages(page.hasMore);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoadingMessages(false);
    }
  }, [api, conversationId, hasMoreMessages, loadingMessages, messages, signedIn]);

  const searchUsers = useCallback(
    async (query: string) => {
      const q = query.trim();
      if (q.length < 2) {
        setSearchResults([]);
        setSearching(false);
        return;
      }
      setSearching(true);
      try {
        setSearchResults(await api.searchUsers(q));
      } catch (err) {
        setError(messageOf(err));
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    },
    [api],
  );

  const clearSearch = useCallback(() => {
    setSearchResults([]);
    setSearching(false);
  }, []);

  const openWithUser = useCallback(
    async (peer: ChatPeer) => {
      clearSearch();
      await openChat({ peerUserId: peer.id }, variant);
    },
    [clearSearch, openChat, variant],
  );

  const pushMessage = useCallback((message: ChatMessage) => {
    setMessages((prev) => mergeMessages(prev, [message]));
    void refreshConversations();
  }, [refreshConversations]);

  const sendMessage = useCallback(
    async (body: SendMessageBody): Promise<boolean> => {
      const id = conversationId;
      if (!id || busy) return false;
      setBusy(true);
      setError(null);
      try {
        const result = await api.sendMessage(id, body);
        pushMessage(result.message);
        return true;
      } catch (err) {
        setError(messageOf(err));
        showToast({ type: 'error', title: 'ارسال انجام نشد', message: messageOf(err) });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [api, busy, conversationId, pushMessage, showToast],
  );

  /** فاز ۱۲٫۹-ز: پیوستهای آماده همراه همان پیام متنی فرستاده می‌شوند. */
  const sendText = useCallback(
    (text: string, files: SelectedFile[] = [], links: SelectedLink[] = []) =>
      sendMessage({
        text,
        clientNonce: createNonce(),
        ...(files.length > 0 ? { fileIds: files.map((file) => file.id) } : {}),
        ...(links.length > 0 ? { linkIds: links.map((link) => link.id) } : {}),
        ...(projectId ? { projectId } : {}),
      }),
    [projectId, sendMessage],
  );

  const sendAttachments = useCallback(
    (files: SelectedFile[], links: SelectedLink[]) =>
      sendMessage({
        clientNonce: createNonce(),
        fileIds: files.map((file) => file.id),
        linkIds: links.map((link) => link.id),
        ...(projectId ? { projectId } : {}),
      }),
    [projectId, sendMessage],
  );

  const clearError = useCallback(() => setError(null), []);

  /* ── Polling هوشمند: توقف در تب مخفی، فوراً پس از بازگشت ── */
  useEffect(() => {
    if (!signedIn) return undefined;
    // تنها رهبر شمارنده را می‌خواند؛ پیروها از اسنپشات BroadcastChannel استفاده می‌کنند.
    if (isLeader) void refreshUnread();
    // Phase 12.17: skip business polling while realtime is connected.
    if (connected) return undefined;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let lastInteraction = Date.now();
    const noteInteraction = () => {
      lastInteraction = Date.now();
    };

    const schedule = () => {
      if (!alive) return;
      const hidden = typeof document !== 'undefined' && document.hidden;
      const { delay, stop } = pollDelayFor({
        hidden,
        idleMs: Date.now() - lastInteraction,
        failures,
      });
      // فاز ۱۰: تب پیرو و تب آفلاین هیچ تایمر شبک‌ای نمی‌سازند.
      if (stop || delay === null || !isLeader || !online) return;
      timer = setTimeout(() => void tick(), delay * multiplier);
    };

    const tick = async () => {
      if (!alive) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!isLeader || !online) return; // فقط تب رهبر پایش پس‌زمینه دارد
      const activeId = openRef.current ? conversationRef.current : null;
      try {
        const [count, page] = await Promise.all([
          api.unreadCount(),
          activeId ? api.listMessages(activeId) : Promise.resolve(null),
        ]);
        if (!alive) return;
        setUnreadTotal(count);
        publishChatSnapshot(count);
        if (page) {
          setMessages((prev) => mergeMessages(prev, page.messages));
          if (activeId && isReadOwner(activeId)) {
            void api.markRead(activeId).then(syncUnread).catch(() => undefined);
          }
        }
        failures = 0;
      } catch {
        failures = Math.min(failures + 1, 6);
      } finally {
        schedule();
      }
    };

    const onVisibility = () => {
      if (timer) clearTimeout(timer);
      if (!document.hidden) void tick();
      else schedule();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pointerdown', noteInteraction);
      window.addEventListener('keydown', noteInteraction);
    }
    if (isLeader && online) void tick();

    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pointerdown', noteInteraction);
        window.removeEventListener('keydown', noteInteraction);
      }
    };
  }, [api, refreshUnread, signedIn, isLeader, isReadOwner, online, multiplier, publishChatSnapshot, syncUnread, connected]);

  /** تب‌های پیرو شمارنده، پرچم و فهرست گفتگو‌ها را بدون HTTP از رهبر می‌گیرند. */
  useEffect(() => {
    if (!signedIn || isLeader) return undefined;
    return subscribe((message) => {
      if (message.channel !== 'chat') return;
      const payload = message.payload as
        | { unreadTotal?: unknown; freshConversationIds?: unknown; conversations?: unknown }
        | null;
      const count = Number(payload?.unreadTotal ?? 0);
      if (Number.isFinite(count)) setUnreadTotal(Math.max(0, count));
      const ids = Array.isArray(payload?.freshConversationIds) ? payload.freshConversationIds : null;
      if (ids) {
        freshIdsRef.current = new Set(ids.filter((id): id is string => typeof id === 'string'));
        setFreshMessage(freshIdsRef.current.size > 0);
      }
      if (Array.isArray(payload?.conversations)) {
        setConversations(payload.conversations as ChatConversation[]);
      }
    });
  }, [isLeader, signedIn, subscribe]);

  /** تمام تب‌ها claim مکالمه فعال را می‌بینند تا کوچک‌ترین tabId مسئول markRead شود. */
  useEffect(() => subscribe((message) => {
    if (message.channel !== 'chat-active') return;
    const payload = message.payload as
      | { conversationId?: unknown; tabId?: unknown; active?: unknown }
      | null;
    const id = typeof payload?.conversationId === 'string' ? payload.conversationId : '';
    const owner = typeof payload?.tabId === 'string' ? payload.tabId : '';
    const active = Boolean(payload?.active);
    if (!id || !owner) return;
    const claims = { ...activeClaimsRef.current };
    const owners = new Set(claims[id] ?? []);
    if (active) owners.add(owner);
    else owners.delete(owner);
    if (owners.size > 0) claims[id] = [...owners];
    else delete claims[id];
    activeClaimsRef.current = claims;
  }), [subscribe]);
  /** پیام‌های مکالمه فعال را از صاحب markRead بدون HTTP اضافی می‌گیرند. */
  useEffect(() => subscribe((message) => {
    if (message.channel !== 'chat-thread') return;
    const payload = message.payload as
      | { conversationId?: unknown; messages?: unknown }
      | null;
    const id = typeof payload?.conversationId === 'string' ? payload.conversationId : '';
    if (!openRef.current || id !== conversationRef.current || !Array.isArray(payload?.messages)) return;
    setMessages((prev) => mergeMessages(prev, payload.messages as ChatMessage[]));
  }), [subscribe]);

  /** تب رهبر اسنپشات فعلی را هنگام ارتقا و باز شدن تب پخش می‌کند. */
  useEffect(() => {
    if (!signedIn || !isLeader) return;
    publishChatSnapshot(unreadTotal);
  }, [isLeader, publishChatSnapshot, signedIn, unreadTotal]);

  // Phase 12.17: realtime events replace business polling while connected.
  useRealtimeEvent(
    ['chat.message.created', 'chat.message.read'],
    (event) => {
      if (!signedIn) return;
      const payload = event.payload ?? {};
      const changedId = typeof payload.conversationId === 'string' ? payload.conversationId : null;
      const activeId = openRef.current ? conversationRef.current : null;
      if (event.type === 'chat.message.created' && activeId && changedId === activeId) {
        void (async () => {
          if (!isReadOwner(activeId)) return;
          try {
            const page = await api.listMessages(activeId);
            setMessages((prev) => mergeMessages(prev, page.messages));
            publishThreadSnapshot(activeId, page.messages);
            void api.markRead(activeId).then(syncUnread).catch(() => undefined);
          } catch {
            /* retry on next event, visibility or reconnect */
          }
        })();
        if (isLeader) void syncUnread();
        return;
      }
      if (event.type === 'chat.message.created') {
        if (changedId) {
          freshIdsRef.current.add(changedId);
          setFreshMessage(true);
          void queueLauncherNoticeFromEvent(event);
        }
        if (isLeader) {
          void syncUnread();
          void refreshConversations();
        }
        return;
      }
      if (event.type === 'chat.message.read') {
        clearFreshConversation(changedId);
        if (isLeader) {
          void syncUnread();
          void refreshConversations();
        }
        return;
      }
      if (isLeader) void refreshConversations();
    },
  );

  const value = useMemo<ChatContextValue>(
    () => ({
      open,
      variant,
      view,
      conversationId,
      activePeer,
      projectId,
      projectLabel,
      conversations,
      messages,
      hasMoreConversations,
      hasMoreMessages,
      loadingConversations,
      loadingMessages,
      searching,
      searchResults,
      busy,
      error,
      unreadTotal,
      freshMessage,
      launcherNotices,
      dismissLauncherNotice,
      dismissAllLauncherNotices,
      signedIn,
      selectedMessageIds,
      forwardOpen,
      openList,
      openChat,
      close,
      backToList,
      setVariant,
      refreshConversations,
      loadMoreConversations,
      loadMoreMessages,
      searchUsers,
      clearSearch,
      openWithUser,
      sendText,
      sendAttachments,
      toggleSelectedMessage,
      setSelectedMessages,
      clearSelection,
      openForwardDialog,
      closeForwardDialog,
      finishForward,
      clearError,
    }),
    [
      open, variant, view, conversationId, activePeer, projectId, projectLabel,
      conversations, messages, hasMoreConversations, hasMoreMessages,
      loadingConversations, loadingMessages, searching, searchResults, busy,
      error, unreadTotal, freshMessage, launcherNotices,
      dismissLauncherNotice, dismissAllLauncherNotices, signedIn, selectedMessageIds, forwardOpen,
      openList, openChat, close, backToList,
      refreshConversations, loadMoreConversations, loadMoreMessages,
      searchUsers, clearSearch, openWithUser, sendText, sendAttachments,
      toggleSelectedMessage, setSelectedMessages, clearSelection,
      openForwardDialog, closeForwardDialog, finishForward, clearError,
    ],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const context = useContext(ChatContext);
  if (!context) throw new Error('useChat باید درون ChatProvider استفاده شود');
  return context;
}
