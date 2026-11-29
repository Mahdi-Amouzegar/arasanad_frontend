/**
 * فاز ۱۲٫۳۸ — بررسیهای ساختاری رابط کاربری moderation، بلاک و نگارش فارسی.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8');

function walk(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, acc);
    else acc.push(path);
  }
  return acc;
}

test('P1238-F01: صفحه moderation چت در مسیر و منوی مدیر ثبت شده است', () => {
  const page = read('src/app/admin/[[...slug]]/page.tsx');
  assert.match(page, /import \{ AdminChat \}/);
  assert.match(page, /href === '\/admin\/chat'/);
  assert.match(page, /<AdminChat \/>/);
  const nav = read('src/lib/navigation.ts');
  assert.match(nav, /href: '\/admin\/chat'/);
  const meta = read('src/lib/panel-pages.ts');
  assert.match(meta, /'\/admin\/chat':/);
});

test('P1238-F02: صفحه مدیر دو انتخابگر پویا و ابزار moderation دارد', () => {
  const component = read('src/components/admin/AdminChat.tsx');
  assert.match(component, /adminPeers\(userA\)/);
  assert.match(component, /adminConversation\(userA, peerId\)/);
  assert.match(component, /adminSetMessageVisibility/);
  assert.match(component, /adminSetChatControl/);
  assert.match(component, /adm-chat-msg--right/);
  assert.match(component, /adm-chat-msg--left/);
  assert.match(component, /پیامی در دسترس نیست|گفتگویی ندارد/);
});

test('P1238-F03: منوی بلاک در گفتگوی کاربر موجود است', () => {
  const thread = read('src/components/chat/MessageThread.tsx');
  assert.match(thread, /blockStatus\(conversationId\)/);
  assert.match(thread, /setBlock\(conversationId, !blockStatus\.blockedByMe\)/);
  assert.match(thread, /بلاک کردن مخاطب/);
  assert.match(thread, /رفع بلاک مخاطب/);
  assert.match(thread, /aria-label="گزینه/);
  const api = read('src/lib/chat/api.ts');
  assert.match(api, /conversations\/\$\{encodeURIComponent\(conversationId\)\}\/block/);
});

test('P1238-F04: نمایش Audit و وضعیت امتیازها خوانا هستند', () => {
  const audit = read('src/components/admin/AdminPanels.tsx');
  assert.match(audit, /auditView\(event\)/);
  assert.match(audit, /view\.actionLabel/);
  assert.match(audit, /view\.tehranTime/);
  assert.match(audit, /aria-expanded=\{open\}/);
  assert.doesNotMatch(audit, /jsonText\(/);
  const ratings = read('src/components/admin/AdminRatingsPanel.tsx');
  assert.match(ratings, /setVisibility\(/);
  assert.match(ratings, /rating\.isHidden \? 'پنهان' : 'منتشرشده'/);
  assert.match(ratings, /نمایش مجدد/);
});

test('P1238-F05: الگو‌های نگارشی مشخص‌شده در src باقی نماندهاند', () => {
  // الگوها تکهتکه ساختهاند تا خودِ تست، الگوی نادرست را در کد تکرار نکند.
  const forbidden = ['قابل' + 'استفاده', 'سفارش' + 'ها', 'تحویل' + 'ها'];
  const files = walk(join(root, 'src')).filter((file) => /\.(tsx?|mjs|css)$/.test(file));
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const pattern of forbidden) {
      assert.equal(text.includes(pattern), false, `${pattern} در ${file} باقی مانده است`);
    }
  }
});
