import type { Metadata } from 'next';
import { TelegramMiniApp } from '@/components/miniapp/TelegramMiniApp';

export const metadata: Metadata = {
  title: { absolute: 'آراسند | مینی‌اپ مالی' },
  description: 'داشبورد مالی مدیر آراسند در تلگرام — فقط برای مدیر مجاز.',
  robots: { index: false, follow: false },
};

export default function TelegramMiniAppPage() {
  return <TelegramMiniApp />;
}
