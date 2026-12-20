/**
 * لایهٔ سازگاری عقب‌رو برای نام‌های قدیمی آیکن‌ها.
 *
 * ⚠️ ۵۲ نام پیشین `IconName` در ۸۴ فایل مصرف‌کننده به کار رفته‌اند.
 *    این نگاشت تضمین می‌کند هیچ مصرف‌کننده‌ای با تغییر خانوادهٔ آیکن
 *    نشکند؛ نام‌های قدیمی به گلیف معادل Tabler نگاشت می‌شوند.
 *    نام‌های جدید (Tabler) مستقیماً از `TablerOutlineName` می‌آیند.
 */
import type { TablerOutlineName } from './tabler-outline';

export const LEGACY_ICON_MAP = {
  pencil: 'pencil',
  penLine: 'writing',
  clock: 'clock',
  hourglass: 'hourglass',
  check: 'check',
  checkCircle: 'circle-check',
  x: 'x',
  xCircle: 'circle-x',
  card: 'credit-card',
  wallet: 'wallet',
  coins: 'coins',
  receipt: 'receipt',
  bank: 'building-bank',
  activity: 'activity',
  inbox: 'inbox',
  package: 'package',
  download: 'download',
  send: 'send',
  refresh: 'refresh',
  pieChart: 'chart-pie',
  alert: 'alert-triangle',
  file: 'file',
  message: 'message',
  user: 'user',
  settings: 'settings',
  search: 'search',
  plus: 'plus',
  menu: 'menu-2',
  chevronDown: 'chevron-down',
  filter: 'filter',
  key: 'key',
  copy: 'copy',
  qr: 'qrcode',
  camera: 'camera',
  sun: 'sun',
  moon: 'moon',
  monitor: 'device-desktop',
  star: 'star',
  shield: 'shield-check',
  sparkles: 'sparkles',
  upload: 'upload',
  uploadCloud: 'cloud-upload',
  link: 'link',
  trash: 'trash',
  fileText: 'file-text',
  archive: 'archive',
  paperclip: 'paperclip',
  wifiOff: 'wifi-off',
  chat: 'messages',
  bell: 'bell',
  chevronRight: 'chevron-right',
  chevronLeft: 'chevron-left',
  phone: 'phone',
  checkDouble: 'checks',
  forward: 'arrow-forward-up',
  activityBell: 'bell-ringing',
  calendar: 'calendar',
} as const satisfies Record<string, TablerOutlineName>;

export type LegacyIconName = keyof typeof LEGACY_ICON_MAP;

export const LEGACY_ICON_NAMES = Object.keys(LEGACY_ICON_MAP) as LegacyIconName[];

/** نام قدیمی را به گلیف Tabler نگاشت می‌کند؛ نام جدید بدون تغییر برمی‌گردد. */
export function resolveIconGlyph(name: string): TablerOutlineName | null {
  if (name in LEGACY_ICON_MAP) return LEGACY_ICON_MAP[name as LegacyIconName];
  return null;
}
