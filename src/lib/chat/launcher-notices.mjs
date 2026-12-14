/**
 * منطق خالص اعلان‌های موقت پیام تازه در Chat Launcher.
 *
 * ⚠️ هر پیام واقعی جدید یک اعلان مستقل با کلید پایدار `messageId` می‌سازد؛
 *    دریافت تکراری همان پیام در Replay/Reconnect/پخش تب‌ها نباید اعلان
 *    تکراری بسازد.
 * ⚠️ سقف تعداد اعلان‌های هم‌زمان محدود است و حذف قدیمی‌ترین‌ها فقط روی
 *    همین صف نمایشی اثر دارد؛ نه روی داده‌های چت یا شمارندهٔ خوانده‌نشده.
 * ⚠️ متن هر اعلان فقط از پیام هم‌شناسهٔ همان رویداد ساخته می‌شود؛ هرگز
 *    «آخرین پیام گفتگو» یا پیش‌نمایش گفتگو به رویداد دیگری نسبت داده نمی‌شود.
 */

import { messagePreview, peerName } from './core.mjs';

export const LAUNCHER_NOTICE_TTL_MS = 6000;
export const LAUNCHER_NOTICE_EXIT_MS = 180;
export const MAX_LAUNCHER_NOTICES = 4;
/** رویدادهای قدیمی‌تر از این فاصله نسبت به باز شدن نشست، Replay تاریخی‌اند. */
export const LAUNCHER_NOTICE_REPLAY_GRACE_MS = 15_000;

export function launcherNoticeIdForEvent(payload, fallbackSeq) {
  const messageId = typeof payload?.messageId === 'string' ? payload.messageId.trim() : '';
  if (messageId) return messageId;
  const conversationId = typeof payload?.conversationId === 'string'
    ? payload.conversationId.trim()
    : '';
  const seq = payload?.seq ?? fallbackSeq;
  if (!conversationId || seq === null || seq === undefined || seq === '') return '';
  return `${conversationId}:${seq}`;
}

export function isFreshLauncherEvent(createdAt, mountedAt, graceMs = LAUNCHER_NOTICE_REPLAY_GRACE_MS) {
  const at = Date.parse(String(createdAt ?? ''));
  const base = Number(mountedAt);
  if (!Number.isFinite(at) || !Number.isFinite(base)) return false;
  return at >= base - graceMs;
}

/** زمان پیام برای مرتب‌سازی نمایش؛ مقدار نامعتبر در انتهای صف (قدیمی) می‌نشیند. */
function noticeTime(item) {
  const ms = Date.parse(String(item?.createdAt ?? ''));
  return Number.isFinite(ms) ? ms : 0;
}

export function addLauncherNotice(list, notice, max = MAX_LAUNCHER_NOTICES) {
  const current = Array.isArray(list) ? list : [];
  if (!notice?.id) return { list: current, added: false, evicted: [] };
  if (current.some((item) => item.id === notice.id)) {
    return { list: current, added: false, evicted: [] };
  }
  // ⚠️ پاسخ API ممکن است نامرتب برسد؛ ترتیب نمایش بر اساس زمان پیام است و
  //    در زمان برابر، ترتیب ورود (جدیدترین ابتدا) حفظ می‌شود.
  const ordered = [notice, ...current]
    .map((item, index) => ({ item, index }))
    .sort((left, right) => (noticeTime(right.item) - noticeTime(left.item)) || (left.index - right.index))
    .map((entry) => entry.item);
  const limit = Math.max(1, Number(max) || MAX_LAUNCHER_NOTICES);
  const evicted = ordered.slice(limit).map((item) => item.id);
  return { list: ordered.slice(0, limit), added: true, evicted };
}

/**
 * یافتن قطعی پیام همان رویداد در پاسخ API.
 * ⚠️ اگر `messageId` رویداد در پاسخ نباشد، هیچ پیام دیگری (مثلاً آخرین پیام
 *    گفتگو) جای آن را نمی‌گیرد و `null` برمی‌گردد. در نبود `messageId` فقط
 *    تطابق دقیق `seq` پیام سروری مجاز است.
 */
export function findLauncherEventMessage(messages, payload) {
  const list = Array.isArray(messages) ? messages : [];
  const conversationId = typeof payload?.conversationId === 'string'
    ? payload.conversationId.trim()
    : '';
  const messageId = typeof payload?.messageId === 'string' ? payload.messageId.trim() : '';
  const sameConversation = (item) => Boolean(item)
    && (!conversationId || !item.conversationId || item.conversationId === conversationId);
  if (messageId) {
    return list.find((item) => sameConversation(item) && item.id === messageId) ?? null;
  }
  const seq = Number(payload?.seq);
  if (!Number.isFinite(seq) || seq <= 0) return null;
  return list.find((item) => sameConversation(item) && Number(item.seq) === seq) ?? null;
}

/**
 * اعلان جایگزین هنگام خطای API؛ فقط نام مخاطب از گفتگو می‌آید و هیچ متنی
 * از `lastMessagePreview` نمایش داده نمی‌شود چون ممکن است متعلق به پیام
 * دیگری در همان گفتگو باشد.
 */
export function buildLauncherFallbackNotice(conversation, id, createdAt) {
  if (!conversation || typeof conversation.id !== 'string' || !conversation.id) return null;
  if (typeof id !== 'string' || !id) return null;
  return {
    id,
    conversationId: conversation.id,
    peerId: conversation.peer?.id ?? null,
    peerName: peerName(conversation.peer),
    preview: 'پیام جدید',
    createdAt: typeof createdAt === 'string' ? createdAt : '',
    leaving: false,
  };
}

export function removeLauncherNotice(list, id) {
  return (Array.isArray(list) ? list : []).filter((item) => item.id !== id);
}

export function markLeavingLauncherNotices(list) {
  return (Array.isArray(list) ? list : []).map((item) => ({ ...item, leaving: true }));
}

export function buildLauncherNotice(message) {
  if (!message || typeof message.id !== 'string' || !message.id) return null;
  if (typeof message.conversationId !== 'string' || !message.conversationId) return null;
  const preview = messagePreview(message);
  return {
    id: message.id,
    conversationId: message.conversationId,
    peerId: typeof message.senderId === 'string' && message.senderId ? message.senderId : null,
    peerName: typeof message.senderName === 'string' && message.senderName.trim()
      ? message.senderName.trim()
      : 'کاربر',
    preview: preview || 'پیام جدید',
    createdAt: typeof message.createdAt === 'string' ? message.createdAt : '',
    leaving: false,
  };
}
