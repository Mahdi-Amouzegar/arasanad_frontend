'use client';

/**
 * فاز ۱۲٫۳۸ — صفحه مستقل بررسی و moderation پیام‌ها در پنل مدیر.
 *
 * ⚠️ هیچ جدول/سیستم چت تکراری ساخته نمی‌شود: تمام داده‌ها از همان جداول
 *    `conversations`/`messages` و APIهای موجود می‌آیند. پیام‌های پنهان‌شده
 *    فقط برای manager قابل مشاهدهاند.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatCountFa } from '@/lib/number-format.mjs';
import { useAuth } from '@/lib/account';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { RelativeTime } from '@/components/ui/JalaliDate';
import { Skeleton } from '@/components/ui/Skeleton';
import { createAdminApi } from '@/lib/admin/api';
import {
  createChatApi,
  type AdminConversationView,
} from '@/lib/chat/api';
import type { ChatMessage, ChatPeer } from '@/lib/chat/core.mjs';

function messageText(message: ChatMessage): string {
  if (message.body?.trim()) return message.body;
  if (message.files.length > 0) return `${formatCountFa(message.files.length)} فایل پیوست`;
  if (message.links.length > 0) return 'لینک پیوست';
  return 'پیام';
}

export function AdminChat() {
  const { authedRequest } = useAuth();
  const adminApi = useMemo(() => createAdminApi(authedRequest), [authedRequest]);
  const chatApi = useMemo(() => createChatApi(authedRequest), [authedRequest]);

  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<Array<{ id: string; label: string }>>([]);
  const [userA, setUserA] = useState('');
  const [peers, setPeers] = useState<Array<ChatPeer & { conversationId: string }>>([]);
  const [peerId, setPeerId] = useState('');
  const [view, setView] = useState<AdminConversationView | null>(null);
  const [chatState, setChatState] = useState<{ enabled: boolean; reason: string | null } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const searchUsers = useCallback(() => {
    const value = query.trim();
    if (value.length < 1) {
      setUsers([]);
      return;
    }
    void adminApi.users(value, 0)
      .then((data) => setUsers(
        data.users.map((item) => ({
          id: item.id,
          label: `${item.displayName || item.username}${item.role === 'admin' ? ' (مدیر)' : ''}`,
        })),
      ))
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'جستجوی کاربر انجام نشد'));
  }, [adminApi, query]);

  useEffect(() => {
    if (!userA) {
      setPeers([]);
      setPeerId('');
      setChatState(null);
      return;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    void Promise.all([
      chatApi.adminPeers(userA),
      chatApi.adminChatControl(userA),
    ])
      .then(([foundPeers, control]) => {
        if (!alive) return;
        setPeers(foundPeers);
        setPeerId((current) => (foundPeers.some((peer) => peer.id === current) ? current : ''));
        setChatState({ enabled: control.enabled, reason: control.reason });
      })
      .catch((caught) => {
        if (alive) setError(caught instanceof Error ? caught.message : 'اطلاعات کاربر دریافت نشد');
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [chatApi, userA]);

  useEffect(() => {
    setView(null);
    if (!userA || !peerId) return;
    let alive = true;
    setLoading(true);
    void chatApi.adminConversation(userA, peerId)
      .then((data) => { if (alive) setView(data); })
      .catch((caught) => {
        if (alive) setError(caught instanceof Error ? caught.message : 'گفتگو دریافت نشد');
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [chatApi, userA, peerId]);

  const loadMore = useCallback(async () => {
    if (!userA || !peerId || !view?.hasMore || view.messages.length === 0) return;
    const oldest = view.messages[0];
    if (!oldest) return;
    setBusy('more');
    try {
      const next = await chatApi.adminConversation(userA, peerId, oldest.seq);
      setView((current) => current ? {
        conversation: next.conversation,
        hasMore: next.hasMore,
        messages: [...next.messages, ...current.messages],
      } : next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'بارگذاری پیام‌های پیشین انجام نشد');
    } finally {
      setBusy(null);
    }
  }, [chatApi, userA, peerId, view]);

  const toggleMessage = useCallback(async (message: ChatMessage) => {
    setBusy(message.id);
    try {
      await chatApi.adminSetMessageVisibility(message.id, !message.isHidden);
      setView((current) => current ? {
        ...current,
        messages: current.messages.map((item) => item.id === message.id
          ? { ...item, isHidden: !message.isHidden }
          : item),
      } : current);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'تغییر وضعیت پیام انجام نشد');
    } finally {
      setBusy(null);
    }
  }, [chatApi]);

  const toggleChatControl = useCallback(async () => {
    if (!userA || !chatState) return;
    setBusy('chat-control');
    try {
      await chatApi.adminSetChatControl(userA, !chatState.enabled);
      setChatState({ enabled: !chatState.enabled, reason: chatState.reason });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'تغییر اجازه چت انجام نشد');
    } finally {
      setBusy(null);
    }
  }, [chatApi, userA, chatState]);

  const userLabel = users.find((item) => item.id === userA)?.label ?? '—';
  const peerLabel = peers.find((item) => item.id === peerId)
    ? (peers.find((item) => item.id === peerId)?.displayName
        || peers.find((item) => item.id === peerId)?.username)
    : '';

  return (
    <div className="prj-stack adm-chat-page">
      {error ? (
        <div className="prj-alert" role="alert">
          <Icon name="alert" size={18} />
          <span>{error}</span>
          <Button variant="ghost" size="sm" onClick={() => setError(null)}>بستن</Button>
        </div>
      ) : null}

      <Card>
        <CardHeader title="انتخاب کاربران و گفتگو" />
        <CardBody>
          <div className="adm-chat-selectors">
            <div>
              <label className="adm-field" htmlFor="adm-chat-search">
                <span>جستجوی کاربر</span>
                <Input
                  id="adm-chat-search"
                  value={query}
                  placeholder="نام یا نام کاربری"
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <Button variant="secondary" size="sm" onClick={searchUsers}>جستجو</Button>
              <label className="adm-field" htmlFor="adm-chat-user">
                <span>کاربر اصلی</span>
                <select
                  id="adm-chat-user"
                  value={userA}
                  onChange={(event) => setUserA(event.target.value)}
                >
                  <option value="">انتخاب کاربر</option>
                  {users.map((item) => (
                    <option key={item.id} value={item.id}>{item.label}</option>
                  ))}
                </select>
              </label>
              {userA && chatState ? (
                <div className="adm-chat-control">
                  <Badge tone={chatState.enabled ? 'success' : 'danger'}>
                    {chatState.enabled ? 'ارسال پیام فعال' : 'ارسال پیام غیرفعال'}
                  </Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy === 'chat-control'}
                    onClick={() => void toggleChatControl()}
                  >
                    {chatState.enabled ? 'غیرفعال کردن چت' : 'فعال کردن مجدد چت'}
                  </Button>
                  {chatState.reason ? (
                    <span className="prj-muted">دلیل: {chatState.reason}</span>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div>
              <label className="adm-field" htmlFor="adm-chat-peer">
                <span>مخاطب دارای سابقه گفتگو</span>
                <select
                  id="adm-chat-peer"
                  value={peerId}
                  disabled={!userA}
                  onChange={(event) => setPeerId(event.target.value)}
                >
                  <option value="">انتخاب مخاطب</option>
                  {peers.map((peer) => (
                    <option key={peer.id} value={peer.id}>
                      {peer.displayName || peer.username}
                    </option>
                  ))}
                </select>
              </label>
              {userA && !loading && peers.length === 0 ? (
                <p className="prj-note">این کاربر هنوز گفتگویی ندارد.</p>
              ) : null}
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={peerLabel ? `گفتگوی ${userLabel} و ${peerLabel}` : 'پیام‌های گفتگو'}
          actions={view?.conversation ? (
            <Badge tone="info">
              {view.conversation.hiddenCount.toLocaleString('fa-IR')} پیام پنهان
            </Badge>
          ) : undefined}
        />
        <CardBody>
          {!userA || !peerId ? (
            <EmptyState
              icon={<Icon name="message" size={26} />}
              title="گفتگویی انتخاب نشده است"
              description="کاربر اصلی و مخاطب دارای سابقه گفتگو را انتخاب کنید."
            />
          ) : loading && !view ? (
            <Skeleton height={180} />
          ) : !view?.messages.length ? (
            <EmptyState
              icon={<Icon name="message" size={26} />}
              title="پیامی یافت نشد"
              description="بین این دو کاربر پیامی ثبت نشده است."
            />
          ) : (
            <div className="adm-chat-thread">
              {view.hasMore ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy === 'more'}
                  onClick={() => void loadMore()}
                >
                  پیام‌های پیشین
                </Button>
              ) : null}
              {view.messages.map((message) => {
                const mine = userA !== null && message.senderId === userA;
                return (
                  <div
                    key={message.id}
                    className={`adm-chat-msg ${mine ? 'adm-chat-msg--right' : 'adm-chat-msg--left'}`}
                  >
                    <div className="adm-chat-msg__head">
                      <strong>{message.senderName}</strong>
                      <RelativeTime value={message.createdAt} />
                      {message.isHidden ? <Badge tone="warning">پنهان</Badge> : null}
                    </div>
                    <p className="adm-chat-msg__body">{messageText(message)}</p>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy === message.id}
                      onClick={() => void toggleMessage(message)}
                    >
                      {message.isHidden ? 'نمایش مجدد' : 'پنهان کردن'}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
