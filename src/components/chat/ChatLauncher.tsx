'use client';

/**
 * لانچر شناور (پیشنهاد ۲٫۲ مالک پروژه).
 *
 * ⚠️ این دکمه در «هر صفحه‌ای» از برنامه وجود دارد — حتی صفحات عمومی که
 *    سایدبار پنل ندارند — و همان `ChatProvider` را فعال می‌کند.
 * ⚠️ نشان عددی از شمارندهٔ سراسری گفتگو‌ها تغذیه می‌شود، نه دادهٔ ساختگی.
 * ⚠️ فاز ۱۲٫۲۰-C: آواتار و وضعیت «پیام تازه» از همان state سراسری خوانده
 *    می‌شود تا تب‌های پیرو بدون درخواست اضافی همان را نشان دهند.
 * ⚠️ اعلان‌های پیام تازه موقت‌اند: هر پیام یک کارت مستقل با تایمر مستقل،
 *    بستن دستی، بستن با اولین کلیک صفحه، سقف تعداد و کلید پایدار messageId.
 */

import { useEffect } from 'react';
import { Icon } from '@/components/ui/Icon';
import { PeerAvatar } from './PeerAvatar';
import { useChat } from './ChatProvider';
import { formatBadge, latestUnreadPreview } from '@/lib/chat/core.mjs';
import { formatCountFa } from '@/lib/number-format.mjs';

export function ChatLauncher() {
  const {
    open,
    variant,
    signedIn,
    openList,
    openChat,
    unreadTotal,
    freshMessage,
    conversations,
    launcherNotices,
    dismissLauncherNotice,
    dismissAllLauncherNotices,
  } = useChat();
  const preview = latestUnreadPreview(conversations);
  const hasNotices = launcherNotices.length > 0;

  // تنها یک Listener سراسری برای «اولین کلیک روی صفحه»؛ بدون جلوگیری از
  // رسیدن کلیک به عنصر مقصد و بدون دخالت در دکمهٔ بستن هر کارت.
  useEffect(() => {
    if (!hasNotices) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      // کارت‌های اعلان خودشان کلیک را مدیریت می‌کنند (باز کردن گفتگو یا
      // بستن همان کارت). بستن با pointerdown باعث می‌شد کارت پیش از رسیدن
      // click غیرفعال شود و کلیک باز کردن گفتگو از دست برود.
      if (target instanceof Element && target.closest('.chat-launcher__preview')) {
        return;
      }
      dismissAllLauncherNotices();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [hasNotices, dismissAllLauncherNotices]);

  if (!signedIn || (open && variant === 'popover')) return null;

  return (
    <>
      {hasNotices ? (
        <div className="chat-launcher__notices" role="region" aria-label="پیام‌های تازه">
          {launcherNotices.map((notice) => (
            <div
              key={notice.id}
              className="chat-launcher__preview"
              data-leaving={notice.leaving ? 'true' : 'false'}
            >
              <button
                type="button"
                className="chat-launcher__preview-open"
                onClick={() => {
                  dismissAllLauncherNotices();
                  void openChat(
                    {
                      conversationId: notice.conversationId,
                      peerUserId: notice.peerId ?? undefined,
                    },
                    'popover',
                  );
                }}
              >
                <strong>{notice.peerName}</strong>
                <span>{notice.preview}</span>
              </button>
              <button
                type="button"
                className="chat-launcher__preview-close"
                data-launcher-notice-close="true"
                aria-label={`بستن اعلان پیام ${notice.peerName}`}
                onClick={(event) => {
                  event.stopPropagation();
                  dismissLauncherNotice(notice.id);
                }}

              >
                <Icon name="x" size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <button
        type="button"
        className={`chat-launcher${freshMessage ? ' chat-launcher--fresh' : ''}`}
        onClick={() => openList('popover')}
        aria-label={`باز کردن گفتگو‌ها${unreadTotal > 0 ? `، ${formatCountFa(unreadTotal)} پیام خوانده‌نشده` : ''}${freshMessage ? '، پیام خوانده‌نشده تازه' : ''}`}
        title="گفتگو‌ها"
      >
        {preview ? (
          <span className="chat-launcher__avatar">
            <PeerAvatar name={preview.peerName} userId={preview.peerId} small />
          </span>
        ) : (
          <Icon name="phone" size={22} />
        )}
        <span className="chat-launcher__pulse" aria-hidden="true">
          <Icon name="chat" size={12} />
        </span>
        {unreadTotal > 0 ? (
          <span className="chat-launcher__badge">{formatBadge(unreadTotal)}</span>
        ) : null}
      </button>
    </>
  );
}
