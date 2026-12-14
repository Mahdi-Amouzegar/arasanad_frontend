import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LAUNCHER_NOTICE_EXIT_MS,
  LAUNCHER_NOTICE_TTL_MS,
  MAX_LAUNCHER_NOTICES,
  addLauncherNotice,
  buildLauncherFallbackNotice,
  buildLauncherNotice,
  findLauncherEventMessage,
  isFreshLauncherEvent,
  launcherNoticeIdForEvent,
  markLeavingLauncherNotices,
  removeLauncherNotice,
} from '../src/lib/chat/launcher-notices.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

const notice = (id, extra = {}) => ({
  id,
  conversationId: 'c1',
  peerId: 'u2',
  peerName: 'کاربر دوم',
  preview: `متن ${id}`,
  createdAt: '2026-12-14T10:00:00.000Z',
  leaving: false,
  ...extra,
});

test('notice TTL is a configurable 5-7 second window and exit animation is short', () => {
  assert.ok(LAUNCHER_NOTICE_TTL_MS >= 5000 && LAUNCHER_NOTICE_TTL_MS <= 7000);
  assert.ok(LAUNCHER_NOTICE_EXIT_MS > 0 && LAUNCHER_NOTICE_EXIT_MS <= 300);
  assert.ok(MAX_LAUNCHER_NOTICES >= 2 && MAX_LAUNCHER_NOTICES <= 6);
});

test('each message builds an independent notice with stable messageId', () => {
  const built = buildLauncherNotice({
    id: 'm-1',
    conversationId: 'c-1',
    senderId: 'u-2',
    senderName: 'سارا',
    kind: 'text',
    body: 'سلام وقت بخیر',
    createdAt: '2026-12-14T10:00:00.000Z',
  });
  assert.deepEqual(built, {
    id: 'm-1',
    conversationId: 'c-1',
    peerId: 'u-2',
    peerName: 'سارا',
    preview: 'سلام وقت بخیر',
    createdAt: '2026-12-14T10:00:00.000Z',
    leaving: false,
  });
  assert.equal(buildLauncherNotice(null), null);
  assert.equal(buildLauncherNotice({ id: 'm-2' }), null);
});

test('duplicate message ids are ignored and newest notices stay on top', () => {
  let state = [];
  let result = addLauncherNotice(state, notice('m-1'));
  assert.equal(result.added, true);
  state = result.list;
  result = addLauncherNotice(state, notice('m-1'));
  assert.equal(result.added, false);
  assert.equal(result.list.length, 1);
  state = addLauncherNotice(result.list, notice('m-2')).list;
  assert.deepEqual(state.map((item) => item.id), ['m-2', 'm-1']);
});

test('notice cap evicts only the oldest notices and never throws', () => {
  let state = [];
  let evicted = [];
  for (let i = 1; i <= MAX_LAUNCHER_NOTICES + 2; i += 1) {
    const result = addLauncherNotice(state, notice(`m-${i}`));
    state = result.list;
    evicted = result.evicted;
  }
  assert.equal(state.length, MAX_LAUNCHER_NOTICES);
  assert.equal(state[0].id, `m-${MAX_LAUNCHER_NOTICES + 2}`);
  assert.equal(evicted.length, 1);
});

test('single removal and bulk leaving keep other notices intact', () => {
  const state = [notice('m-3'), notice('m-2'), notice('m-1')];
  assert.deepEqual(removeLauncherNotice(state, 'm-2').map((item) => item.id), ['m-3', 'm-1']);
  const leaving = markLeavingLauncherNotices(state);
  assert.equal(leaving.every((item) => item.leaving === true), true);
  assert.equal(state.every((item) => item.leaving === false), true);
});

test('event key and replay guard distinguish fresh events from old replay', () => {
  assert.equal(launcherNoticeIdForEvent({ messageId: 'm-9', conversationId: 'c1' }, 4), 'm-9');
  assert.equal(launcherNoticeIdForEvent({ conversationId: 'c1', seq: 7 }, 4), 'c1:7');
  assert.equal(launcherNoticeIdForEvent({ conversationId: 'c1' }, 5), 'c1:5');
  const mounted = Date.parse('2026-12-14T10:00:00.000Z');
  assert.equal(isFreshLauncherEvent('2026-12-14T10:00:05.000Z', mounted), true);
  assert.equal(isFreshLauncherEvent('2026-12-14T09:50:00.000Z', mounted), false);
  assert.equal(isFreshLauncherEvent('not-a-date', mounted), false);
});

test('event message lookup is exact and never falls back to the last conversation message', () => {
  const messages = [
    { id: 'm-1', conversationId: 'c1', seq: 1 },
    { id: 'm-2', conversationId: 'c1', seq: 2 },
    { id: 'm-3', conversationId: 'c1', seq: 3 },
  ];
  assert.equal(findLauncherEventMessage(messages, { conversationId: 'c1', messageId: 'm-2' })?.id, 'm-2');
  assert.equal(findLauncherEventMessage(messages, { conversationId: 'c1', messageId: 'm-missing' }), null);
  assert.equal(findLauncherEventMessage(messages, { conversationId: 'c1', seq: 2 })?.id, 'm-2');
  assert.equal(findLauncherEventMessage(messages, { conversationId: 'c1' }), null);
  assert.equal(
    findLauncherEventMessage(messages, { conversationId: 'c1', messageId: 'm-2', seq: 3 })?.id,
    'm-2',
  );
  assert.equal(
    findLauncherEventMessage(
      [{ id: 'm-x', conversationId: 'c2', seq: 1 }],
      { conversationId: 'c1', messageId: 'm-x' },
    ),
    null,
  );
  assert.equal(findLauncherEventMessage([], { conversationId: 'c1', messageId: 'm-1' }), null);
});

test('API-error fallback shows a generic notice and never another message preview', () => {
  const fallback = buildLauncherFallbackNotice(
    {
      id: 'c1',
      peer: { id: 'u2', displayName: 'سارا' },
      lastMessagePreview: 'متن پیام دیگر',
    },
    'm-9',
    '2026-12-14T10:00:00.000Z',
  );
  assert.deepEqual(fallback, {
    id: 'm-9',
    conversationId: 'c1',
    peerId: 'u2',
    peerName: 'سارا',
    preview: 'پیام جدید',
    createdAt: '2026-12-14T10:00:00.000Z',
    leaving: false,
  });
  assert.equal(buildLauncherFallbackNotice(null, 'm-9', ''), null);
  assert.equal(buildLauncherFallbackNotice({ id: 'c1' }, '', ''), null);
});

test('out-of-order API responses still order notices by message time and evict the oldest', () => {
  let state = [];
  state = addLauncherNotice(state, notice('m-later', { createdAt: '2026-12-14T10:00:05.000Z' })).list;
  const result = addLauncherNotice(state, notice('m-earlier', { createdAt: '2026-12-14T10:00:01.000Z' }));
  assert.deepEqual(result.list.map((item) => item.id), ['m-later', 'm-earlier']);

  let capped = [];
  for (const [id, createdAt] of [
    ['m-3', '2026-12-14T10:00:03.000Z'],
    ['m-1', '2026-12-14T10:00:01.000Z'],
    ['m-4', '2026-12-14T10:00:04.000Z'],
    ['m-2', '2026-12-14T10:00:02.000Z'],
    ['m-5', '2026-12-14T10:00:05.000Z'],
  ]) {
    capped = addLauncherNotice(capped, notice(id, { createdAt })).list;
  }
  assert.deepEqual(capped.map((item) => item.id), ['m-5', 'm-4', 'm-3', 'm-2']);
});

test('replay guard compares event creation time with mount time, not receipt delay', () => {
  const mounted = Date.parse('2026-12-14T10:00:00.000Z');
  // پیام ساخته‌شده پس از mount حتی با تأخیر شبکهٔ زیاد پذیرفته می‌شود.
  assert.equal(isFreshLauncherEvent('2026-12-14T10:00:05.000Z', mounted), true);
  assert.equal(isFreshLauncherEvent('2026-12-14T10:05:00.000Z', mounted), true);
  // مرز پنجرهٔ ۱۵ ثانیه‌ای نسبت به زمان mount.
  assert.equal(isFreshLauncherEvent('2026-12-14T09:59:45.000Z', mounted), true);
  assert.equal(isFreshLauncherEvent('2026-12-14T09:59:44.999Z', mounted), false);
});

test('ChatProvider matches notices to the event message only and uses a safe generic fallback', () => {
  const provider = read('src/components/chat/ChatProvider.tsx');
  assert.ok(provider.includes('findLauncherEventMessage(page.messages'));
  assert.ok(provider.includes('buildLauncherFallbackNotice(conversation, key'));
  assert.ok(!provider.includes('page.messages[page.messages.length - 1]'));
  assert.ok(!provider.includes('conversation.lastMessagePreview'));
  const module = read('src/lib/chat/launcher-notices.mjs');
  assert.ok(module.includes('findLauncherEventMessage'));
  assert.ok(module.includes("preview: 'پیام جدید'"));
});

test('ChatProvider wires dedupe, timers, cleanup and queueing from realtime events', () => {
  const provider = read('src/components/chat/ChatProvider.tsx');
  assert.ok(provider.includes('queueLauncherNoticeFromEvent(event)'));
  assert.ok(provider.includes('seenLauncherIdsRef.current.has(key)'));
  assert.ok(provider.includes('seenLauncherIdsRef.current.add(key)'));
  assert.ok(provider.includes('LAUNCHER_NOTICE_TTL_MS'));
  assert.ok(provider.includes('LAUNCHER_NOTICE_EXIT_MS'));
  assert.ok(provider.includes('clearTimeout(timer)'));
  assert.ok(provider.includes('launcherNoticesRef'));
  assert.ok(provider.includes('dismissAllLauncherNotices'));
  assert.ok(provider.includes('document.hidden'));
});

test('ChatLauncher has independent close controls, single outside listener and stable keys', () => {
  const launcher = read('src/components/chat/ChatLauncher.tsx');
  assert.ok(launcher.includes('key={notice.id}'));
  assert.ok(launcher.includes('data-launcher-notice-close="true"'));
  assert.ok(launcher.includes('aria-label={`بستن اعلان پیام ${notice.peerName}`}'));
  assert.ok(launcher.includes('event.stopPropagation()'));
  assert.ok(launcher.includes("document.addEventListener('pointerdown', onPointerDown, true)"));
  assert.ok(launcher.includes("document.removeEventListener('pointerdown', onPointerDown, true)"));
  assert.ok(launcher.includes('dismissLauncherNotice(notice.id)'));
  assert.ok(launcher.includes('dismissAllLauncherNotices()'));
  assert.ok(launcher.includes('openChat('));
});

test('launcher notice styles cover enter/exit, mobile and reduced motion', () => {
  const css = read('src/styles/chat.css');
  assert.ok(css.includes('.chat-launcher__notices'));
  assert.ok(css.includes("@keyframes chat-launcher-notice-in"));
  assert.ok(css.includes(".chat-launcher__preview[data-leaving='true']"));
  assert.ok(css.includes('.chat-launcher__preview-close'));
  assert.ok(css.includes('prefers-reduced-motion'));
  assert.ok(css.includes('min(280px, calc(100vw - 2 * var(--sp-4)))'));
});
