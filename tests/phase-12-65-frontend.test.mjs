/**
 * فاز ۱۲٫۶۵ — تست‌های قرارداد محاسبه‌گر، شمارندهٔ انیمیشنی، Hero و ورود تدریجی.
 *
 * ⚠️ این تست‌ها منبع را می‌خوانند (مثل بقیهٔ تست‌های فرانت) چون هدف، قفل‌کردن
 *    قراردادهای طراحی است: کادر نتیجه هرگز unmount نشود، انیمیشن فقط
 *    `transform/opacity` باشد، و محتوا بدون JavaScript هم دیده شود.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

test('P1265-C01: کادر نتیجهٔ محاسبه‌گر همیشه رندر می‌شود و هرگز unmount نمی‌شود', () => {
  const source = read('src/app/pricing/PricingCalculator.tsx');

  assert.ok(source.includes('className="calc-result"'), 'کادر نتیجه وجود ندارد');
  // الگوی ممنوع: رندر شرطی کل کادر
  assert.ok(!/\{\s*result\s*\?\s*\(\s*<div className="calc-result"/.test(source),
    'کادر نتیجه شرطی رندر می‌شود و با هر محاسبه ناپدید/ظاهر می‌شود');
  assert.ok(source.includes('data-state={state}'), 'وضعیت کادر اعلام نمی‌شود');
  assert.ok(source.includes('data-busy'), 'نشانگر به‌روزرسانی وجود ندارد');
  assert.ok(source.includes('calc-estimate') && source.includes('calc-deposit') && source.includes('calc-per-page'),
    'سه مقدار شناسهٔ پایدار ندارند');
});

test('P1265-C02: نخستین برآورد خودکار و محافظت از پاسخ کهنه', () => {
  const source = read('src/app/pricing/PricingCalculator.tsx');

  assert.ok(source.includes('DEBOUNCE_MS'), 'Debounce تعریف نشده است');
  assert.ok(source.includes('setTimeout(() => { void runQuote(); }'), 'برآورد خودکار زمان‌بندی نمی‌شود');
  assert.ok(source.includes('AbortController'), 'درخواست قبلی لغو نمی‌شود');
  assert.ok(source.includes('requestRef.current !== ticket'), 'پاسخ کهنه رد نمی‌شود');
  // تغییر ورودی نباید نتیجه را پاک کند.
  assert.ok(!source.includes('resetResult'), 'نتیجه با تغییر ورودی پاک می‌شود');
  // هیچ محاسبهٔ محلی مجاز نیست.
  for (const forbidden of ['calculateEstimate', 'calculateDeposit', 'SERVICE_TYPES']) {
    assert.ok(!source.includes(forbidden), `محاسبهٔ محلی ${forbidden} باقی است`);
  }
});

test('P1265-C03: شمارندهٔ انیمیشنی Easing، لغو کنترل‌شده و کاهش حرکت دارد', () => {
  const source = read('src/components/ui/AnimatedMoney.tsx');

  assert.ok(source.includes('easeOutCubic'), 'Easing طبیعی ندارد');
  assert.ok(source.includes('cancelAnimationFrame'), 'انیمیشن قبلی لغو نمی‌شود');
  assert.ok(source.includes('prefers-reduced-motion'), 'کاهش حرکت رعایت نمی‌شود');
  assert.ok(source.includes('aria-hidden="true"'), 'عنصر بصری برای Screen Reader پنهان نیست');
  assert.ok(source.includes('shownRef'), 'ادامه از مقدار نمایش‌داده‌شده تضمین نشده است');
  // کران مدت انیمیشن
  assert.match(source, /MIN_MS = \d+/);
  assert.match(source, /MAX_MS = \d+/);
});

test('P1265-C04: اعلام نتیجه یک‌بار و برای Screen Reader', () => {
  const calc = read('src/app/pricing/PricingCalculator.tsx');
  assert.ok(calc.includes('aria-live="polite"'), 'اعلان دسترس‌پذیر وجود ندارد');
  assert.ok(calc.includes('className="sr-only"'), 'اعلان با کلاس sr-only نیست');
  assert.ok(calc.includes('formatMoneyFa'), 'اعلان از مسیر واحد قالب‌بندی پول نمی‌آید');

  const globals = read('src/styles/globals.css');
  assert.ok(globals.includes('.sr-only'), 'کلاس sr-only تعریف نشده است');
});

test('P1265-C05: hero__media در موبایل ارتفاع قطعی و Clip ندارد', () => {
  const css = read('src/styles/public.css');
  const block = css.slice(css.indexOf('.hero-mock {'), css.indexOf('.hero-mock__bar {'))
    // توضیحات CSS ممکن است به الگوی ممنوع اشاره کنند؛ فقط اعلان‌ها سنجیده شوند.
    .replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!block.includes('aspect-ratio'), 'ارتفاع هنوز با aspect-ratio قطعی می‌شود');
  assert.ok(block.includes('min-height'), 'کف ارتفاع تعریف نشده است');
  assert.ok(block.includes('flex-direction: column'), 'چیدمان ستونی حفظ نشده است');
});

test('P1265-C06: Hover نرخ‌نامه فقط transform است و Layout را جابه‌جا نمی‌کند', () => {
  const css = read('src/styles/public.css');
  assert.ok(css.includes(".pricing-matrix__table td.pricing-matrix__rate:hover .tabular"),
    'قاعدهٔ Hover نرخ وجود ندارد');
  assert.ok(css.includes('transform: scale(1.1)'), 'بزرگ‌نمایی با transform انجام نمی‌شود');
  assert.ok(css.includes('transform-origin: center'), 'نقطهٔ مبنا تعیین نشده است');
  // نباید font-size در حالت hover تغییر کند
  const hoverBlock = css.slice(css.indexOf('.pricing-matrix__table td.pricing-matrix__rate:hover'));
  assert.ok(!/hover[^{]*\{[^}]*font-size/.test(hoverBlock.slice(0, 200)),
    'اندازهٔ قلم در Hover تغییر می‌کند و Layout را می‌شکند');
});

test('P1265-C07: ورود تدریجی، یک‌باره و ایمن در برابر نبود JavaScript', () => {
  const reveal = read('src/components/public/ScrollReveal.tsx');

  assert.ok(reveal.includes("dataset.revealed = 'true'"), 'وضعیت نمایش ثبت نمی‌شود');
  assert.ok(reveal.includes('unobserve'), 'عنصر پس از نمایش رصد نمی‌شود (اجرای مجدد)');
  assert.ok(reveal.includes('hashchange') && reveal.includes('popstate'),
    'Anchor و Back/Forward مدیریت نمی‌شوند');
  assert.ok(reveal.includes('requestAnimationFrame(revealUpTo)'),
    'ورود مستقیم به بخش میانی بی‌درنگ رسیدگی نمی‌شود');
  assert.ok(reveal.includes('has-reveal'), 'حالت مخفی بدون نگهبان فعال می‌شود');
  assert.ok(reveal.includes('2500'), 'بازگردانی اضطراری در نبود باندل وجود ندارد');
  assert.ok(reveal.includes('prefers-reduced-motion'), 'کاهش حرکت رعایت نمی‌شود');

  const css = read('src/styles/public.css');
  assert.ok(css.includes('html.has-reveal [data-reveal]'),
    'حالت اولیه فقط با کلاس نگهبان اعمال نمی‌شود');
  assert.ok(css.includes("[data-revealed='true']"), 'وضعیت نمایش در CSS تعریف نشده است');
  assert.ok(/@media \(prefers-reduced-motion: reduce\)[\s\S]{0,400}data-reveal/.test(css),
    'کاهش حرکت برای ورود تدریجی تعریف نشده است');
});

test('P1265-C08: پوستهٔ عمومی هر دو قطعه را سوار می‌کند', () => {
  const layout = read('src/components/public/PublicLayout.tsx');
  assert.ok(layout.includes('<ScrollReveal />'), 'رفتار ورود سوار نشده است');
  assert.ok(layout.includes('REVEAL_INIT_SCRIPT'), 'اسکریپت پیش از رنگ‌آمیزی تزریق نمی‌شود');
});

test('P1265-C09: صفحهٔ اصلی فقط بخش‌های زیر خط دید را علامت‌گذاری می‌کند', () => {
  const home = read('src/app/page.tsx');
  // هیرو (LCP) نباید پنهان شود.
  const heroIndex = home.indexOf('<section className="hero">');
  const firstReveal = home.indexOf('data-reveal');
  assert.ok(heroIndex >= 0 && firstReveal > heroIndex, 'بخش هیرو با ورود تدریجی پنهان می‌شود');
  assert.ok(home.includes('data-reveal="stagger"'), 'گروه کارت‌ها استگر ندارد');
});

test('P1265-C10: Mask/Clip، Text و Timeline Reveal فقط transform/opacity و ایمن‌اند', () => {
  const css = read('src/styles/public.css');

  assert.ok(css.includes('@keyframes hero-clip-in'), 'ورود Clip هیرو تعریف نشده است');
  assert.ok(css.includes('clip-path: inset(0 0 0 0'), 'حالت پایانی Clip صریح نیست');
  assert.ok(css.includes('@keyframes text-rise'), 'Text Reveal تعریف نشده است');
  assert.ok(css.includes('@keyframes marker-pop'), 'Timeline Reveal تعریف نشده است');

  // ورود هیرو نباید به Observer وابسته باشد (CSS خالص).
  assert.ok(/\.hero-mock \{[^}]*animation: hero-clip-in/.test(css),
    'هیرو انیمیشن CSS خالص ندارد');

  // همهٔ این افکت‌ها باید در reduced-motion خاموش شوند.
  const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  assert.ok(reduced.includes('.hero-mock'), 'هیرو در reduced-motion خاموش نمی‌شود');
  assert.ok(reduced.includes('marker-pop') || reduced.includes('steps-timeline__marker'),
    'Timeline در reduced-motion خاموش نمی‌شود');
});
