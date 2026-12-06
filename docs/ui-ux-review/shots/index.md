# شواهد ورود Sectionها در صفحات عمومی — فاز ۱۲٫۶۵

**تاریخ:** ۶ دسامبر ۲۰۲۶ · **سایت:** `https://arasanad.ir` (Production) ·
**نشست:** Chrome مدیر روی CDP `9222` · **روش:** CDP مستقیم (بدون Playwright)

> این پوشه شواهد اختصاصی «انیمیشن ورود Sectionها در همهٔ صفحات عمومی» است.
> آرشیو عمومی‌تر (پنل، منوی حساب، تب پرداخت، هیرو) در
> `docs/ui-ux-review/screenshots/after/` با فهرست در `README.md` همان پوشه است.

---

## ۱. پوشش مسیرها

| صفحه | مسیر | Section | آشکار در ورود | آشکار پس از اسکرول | پنهان‌مانده | سرریز افقی |
|---|---|---|---|---|---|---|
| home | `/` | 7 | 0 | 7 | 0 | 0 |
| about | `/about/` | 8 | 3 | 8 | 0 | 0 |
| services | `/services/` | 5 | 2 | 5 | 0 | 0 |
| pricing | `/pricing/` | 6 | 2 | 6 | 0 | 0 |
| portfolio | `/portfolio/` | 2 | 1 | 2 | 0 | 0 |
| contact | `/contact/` | 5 | 4 | 5 | 0 | 0 |
| faq | `/faq/` | 3 | 3 | 3 | 0 | 0 |
| terms | `/terms/` | 1 | 1 | 1 | 0 | 0 |
| privacy | `/privacy/` | 1 | 1 | 1 | 0 | 0 |
| revision-policy | `/revision-policy/` | 1 | 1 | 1 | 0 | 0 |
| projects | `/projects/` | 1 | 1 | 1 | 0 | 0 |
| profile | `/profile/` | 1 | 1 | 1 | 0 | 0 |
| calculator | `/calculator/` | 0 | 0 | 0 | 0 | 0 |
| login | `/login/` | 0 | 0 | 0 | 0 | 0 |

**تفسیر:**

- «آشکار در ورود» تعداد Sectionهایی است که پیش از هر اسکرولی نمایش داده
  شده‌اند (داخل دید ⇒ بدون انیمیشن). «آشکار پس از اسکرول» باید برابر کل باشد.
- `calculator` و `login` عمداً هیچ `data-reveal` ندارند: ورود سریع به فرم
  مهم‌تر از افکت است.
- **صفر پنهان‌مانده** در همهٔ مسیرها با اسکرول تند عمدی (۰٫۷۵ صفحه در هر
  ۱۱۰ms) — یعنی نگهبان «عبور از دید» کار می‌کند.

## ۲. آزمون‌های رفتاری

| آزمون | نتیجه |
|---|---|
| ورود مستقیم به `/#services` | مقصد در دید، `data-revealed=true`، `opacity=1`، همهٔ بخش‌های بالاتر نیز آشکار |
| اجرای یک‌باره | اسکرول به پایین، بازگشت به بالا، اسکرول دوباره: `revealed=true` و `opacity=1` بدون اجرای مجدد |
| `prefers-reduced-motion` | ۶ Section، **صفر** پنهان |
| بدون JavaScript | `reveal-armed` اضافه نشد، ۵ Section با `data-reveal`، **صفر** پنهان با opacity |

## ۳. فایل‌ها

برای هر مسیر دو تصویر ثبت شده است:

- `<route>_before.png` — بالای صفحه، پیش از عبور از Sectionها
- `<route>_after.png` — پس از عبور از همهٔ Sectionها و بازگشت به بالا

فهرست: `home`, `about`, `services`, `pricing`, `portfolio`, `contact`, `faq`,
`terms`, `privacy`, `revision-policy`, `projects`, `profile`, `calculator`,
`login` (هر کدام `_before` و `_after`).

## ۴. الگوی مشترک

پیاده‌سازی واحد در `src/components/public/ScrollReveal.tsx` + توکن‌های
`src/styles/public.css`، مستند در `design.md §40.6`:

| مقدار | کاربرد |
|---|---|
| `data-reveal` | پیش‌فرض: fade + ۱۸px عمودی |
| `data-reveal="left"` / `"right"` | بخش دوستونه: ۱۰px افقی |
| `data-reveal="clip"` | گالری: `clip-path` |
| `data-reveal="stagger"` | شبکهٔ کارت: تأخیر پله‌ای تا ۸ گام |
| `data-reveal="text"` | عنوان مستقل: فقط fade |

**مدل مسلح‌سازی:** حالت مخفی CSS تنها با کلاس `html.reveal-armed` فعال می‌شود
که خودِ کامپوننت و فقط پس از آماده‌شدن Observer اضافه می‌کند. بدون JavaScript
هیچ کلاسی اضافه نمی‌شود و هیچ محتوایی پنهان نیست.
