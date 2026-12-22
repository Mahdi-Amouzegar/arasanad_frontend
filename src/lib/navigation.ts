import type { IconSemanticKey } from '@/lib/icons';
import { DANGER_ZONE_ENABLED } from './config';

export interface NavItem {
  href: string;
  label: string;
  /** کلید معنایی مرکزی آیکن — نه نام خام کتابخانه */
  icon: IconSemanticKey;
  /** شمارنده‌ی اختیاری (اعلان‌های خوانده‌نشده و…) */
  badge?: number;
}

export interface NavGroup {
  /** برچسب گروه — در سایدبار نمایش داده می‌شود */
  label?: string;
  items: NavItem[];
}

/**
 * ناوبری پنل سفارش‌دهنده.
 * Batch 12 / B12-04.01: گروهبندی بر اساس وظیفهٔ کاربر؛ تمام hrefها و نگارش
 * فارسی بدون تغییر حفظ شده‌اند. گروه نخست حداکثر ۵ آیتم دارد (نوار موبایل).
 */

export const CUSTOMER_NAV: NavGroup[] = [
  {
    label: 'نمای کلی',
    items: [
      { href: '/panel', label: 'داشبورد', icon: 'navigation.dashboard' },
      { href: '/panel/projects', label: 'سفارشات من', icon: 'navigation.orders' },
      { href: '/panel/projects/new', label: 'ثبت سفارش جدید', icon: 'navigation.newOrder' },
      { href: '/panel/projects/operations', label: 'سفارش‌گردانی', icon: 'navigation.operations' },
      { href: '/panel/projects/delivery', label: 'تحویل و اصلاح', icon: 'navigation.delivery' },
    ],
  },
  {
    label: 'مالی',
    items: [
      { href: '/panel/wallet', label: 'کیف پول', icon: 'navigation.wallet' },
      { href: '/panel/reports', label: 'گزارش مالی من', icon: 'navigation.reports' },
      { href: '/panel/pay', label: 'پرداخت / شارژ', icon: 'navigation.payments' },
    ],
  },
  {
    label: 'ارتباطات',
    items: [
      { href: '/panel/messages', label: 'پیام‌ها', icon: 'navigation.messages' },
      { href: '/panel/notifications', label: 'اعلان‌ها', icon: 'navigation.notifications' },
    ],
  },
  {
    label: 'فایل‌ها و حساب',
    items: [
      { href: '/panel/files', label: 'فایل‌های من', icon: 'navigation.files' },
      { href: '/panel/profile', label: 'پروفایل من', icon: 'navigation.profile' },
    ],
  },
];

/**
 * ناوبری پنل مدیر.
 * Batch 12 / B12-04.01: گروهبندی بر اساس گردش کار مدیریتی
 * (صف کاری / مالی / قیمت‌گذاری / سامانه و دسترسی). پرچم DANGER_ZONE حفظ شد.
 */

export const ADMIN_NAV: NavGroup[] = [
  {
    label: 'نمای کلی و صف کاری',
    items: [
      { href: '/admin', label: 'داشبورد', icon: 'navigation.dashboard' },
      { href: '/admin/projects', label: 'سفارشات سامانه', icon: 'navigation.orders' },
      { href: '/admin/payments', label: 'بررسی پرداخت‌ها', icon: 'navigation.payments' },
      { href: '/admin/messages', label: 'پیام‌ها', icon: 'navigation.messages' },
      { href: '/admin/chat', label: 'مدیریت پیام‌ها', icon: 'navigation.chatAdmin' },
    ],
  },
  {
    label: 'مالی و حسابداری',
    items: [
      { href: '/admin/payment-references', label: 'شناسه‌های پرداخت آراسند', icon: 'finance.invoice' },
      { href: '/admin/wallets', label: 'کیف پول‌ها', icon: 'navigation.wallet' },
      { href: '/admin/refunds', label: 'برگشت وجه', icon: 'navigation.refunds' },
      { href: '/admin/reconciliation', label: 'گزارش مغایرت', icon: 'navigation.reconciliation' },
      { href: '/admin/reports', label: 'گزارش‌های مالی', icon: 'navigation.reports' },
      { href: '/admin/ledger', label: 'دفتر حساب و گزارش‌ها', icon: 'navigation.ledger' },
      { href: '/admin/balance-reminders', label: 'یادآوری مانده حساب', icon: 'navigation.reminders' },
    ],
  },
  {
    label: 'قیمت‌گذاری و نمونه‌کارها',
    items: [
      { href: '/admin/pricing', label: 'قیمت‌گذاری', icon: 'navigation.pricing' },
      { href: '/pricing', label: 'نرخ‌نامه', icon: 'navigation.pricing' },
      { href: '/portfolio', label: 'نمونه‌کارها', icon: 'navigation.portfolio' },
    ],
  },
  {
    label: 'سامانه، کاربران و دسترسی',
    items: [
      { href: '/admin/users', label: 'کاربران', icon: 'navigation.users' },
      { href: '/admin/files', label: 'فایل‌های موجود', icon: 'navigation.files' },
      { href: '/admin/storage', label: 'ذخیره‌سازی', icon: 'navigation.storage' },
      { href: '/admin/settings', label: 'تنظیمات', icon: 'navigation.settings' },
      { href: '/panel/notifications', label: 'اعلان‌ها', icon: 'navigation.notifications' },
      { href: '/admin/audit', label: 'سوابق حسابرسی', icon: 'navigation.audit' },
      ...(DANGER_ZONE_ENABLED
        ? [{ href: '/admin/danger', label: 'منطقه پرخطر', icon: 'navigation.danger' } satisfies NavItem]
        : []),
    ],
  },
];

/** ناوبری عمومی (صفحات بدون پنل). */
export const PUBLIC_NAV: NavGroup[] = [
  {
    items: [
      { href: '/', label: 'صفحه اصلی', icon: 'navigation.home' },
      { href: '/services/', label: 'خدمات', icon: 'navigation.services' },
      { href: '/pricing/', label: 'نرخ‌نامه', icon: 'navigation.pricing' },
      { href: '/portfolio/', label: 'نمونه‌کارها', icon: 'navigation.portfolio' },
      { href: '/faq/', label: 'پرسش‌های متداول', icon: 'navigation.faq' },
      { href: '/revision-policy/', label: 'سیاست اصلاح', icon: 'navigation.revisionPolicy' },
      { href: '/about/', label: 'درباره ما', icon: 'navigation.about' },
      { href: '/contact/', label: 'تماس با ما', icon: 'navigation.contact' },
    ],
  },
];

/** لنگرهای درون صفحه‌ی اصلی — در ستون کنار راست، زیر ناوبری. */
export const PUBLIC_ANCHORS: NavItem[] = [
  { href: '/#services', label: 'خدمات ما', icon: 'navigation.services' },
  { href: '/#how', label: 'نحوه‌ی سفارش', icon: 'navigation.newOrder' },
];

/**
 * نوار پایین موبایل (design.md §4.6 — حداکثر ۵ آیتم).
 * «محاسبه نرخ» آیتم میانی و برجسته است؛ بقیه‌ی صفحات از Drawer در دسترس‌اند.
 */
export const PUBLIC_MOBILE_NAV: NavItem[] = [
  { href: '/', label: 'خانه', icon: 'navigation.home' },
  { href: '/pricing/', label: 'نرخ‌نامه', icon: 'navigation.pricing' },
  { href: '/calculator/', label: 'محاسبه نرخ', icon: 'navigation.calculator' },
  { href: '/contact/', label: 'تماس', icon: 'navigation.contact' },
  { href: '/login/', label: 'ورود', icon: 'navigation.login' },
];
