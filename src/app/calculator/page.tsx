import type { Metadata } from 'next';
import { PublicLayout } from '@/components/public/PublicLayout';
import { PricingCalculator } from '@/app/pricing/PricingCalculator';

export const metadata: Metadata = {
  title: 'محاسبه‌گر هوشمند هزینه سفارش',
  description:
    'برآورد شفاف هزینه و بیعانه بر اساس نرخ‌نامهٔ رسمی سرور؛ بدون ثبت سفارش و بدون پرداخت.',
  alternates: { canonical: '/calculator/' },
};

export default function CalculatorPage() {
  return (
    <PublicLayout>
      <div className="section--tight">
        <PricingCalculator id="calculator-form" standalone />
      </div>
    </PublicLayout>
  );
}
