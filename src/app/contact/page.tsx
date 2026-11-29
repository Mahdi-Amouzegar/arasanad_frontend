import type { Metadata } from 'next';
import { ContactContent } from '@/components/public/ContactContent';

export const metadata: Metadata = {
  title: 'تماس با ما',
  description: 'راه\u200cهای ارتباط با آراسند: تلگرام، بله، تلفن و ایمیل.',
  alternates: { canonical: '/contact/' },
};

export default function ContactPage() {
  return <ContactContent />;
}
