/**
 * فاز ۱۲٫۵۵٫۳ — آزمون واقعی مسیر صف‌گذاری در Production با فایل UAT.
 *
 * فقط یک فایل آزمایشی ۴۸ بایتی (c55a00ca…) هدف است؛ هیچ فایل مشتری لمس
 * نمی‌شود. مقصد parspack انتخاب می‌شود چون نسخهٔ معتبر آن از قبل وجود دارد،
 * پس Job با «استفاده از نسخهٔ موجود» کامل می‌شود و هیچ بایتی جابه‌جا نمی‌شود.
 *
 * توکن فقط داخل صفحهٔ احراز هویت‌شده استفاده می‌شود و هرگز چاپ نمی‌شود.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(
  'C:/Users/any/.workbuddy-ai/binaries/node/versions/22.22.2-6/node_modules/@playwright/cli/node_modules/playwright-core',
);

const FILE_ID = 'c55a00ca-8ff2-4053-b5cc-45b45529c4a7';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9222', { timeout: 90000 });
const context = browser.contexts()[0];
const page = context.pages().find((p) => p.url().startsWith('https://arasanad.ir')) || context.pages()[0];
if (!page) { console.log('no-page'); process.exit(1); }

const out = await page.evaluate(async ({ fileId }) => {
  const token = localStorage.getItem('arasanad_token');
  if (!token) return { auth: false };
  const call = async (path, init = {}) => {
    const res = await fetch(`https://api.arasanad.ir/api/v1${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 200) }; }
    return { status: res.status, body };
  };

  const key = `uat-1255-exec-${Date.now().toString(36)}`;
  const payload = {
    destinationProvider: 'parspack',
    idempotencyKey: key,
    fileIds: [fileId],
  };

  const first = await call('/admin/storage/reconciliation/execute', {
    method: 'POST', body: JSON.stringify(payload),
  });
  const second = await call('/admin/storage/reconciliation/execute', {
    method: 'POST', body: JSON.stringify(payload),
  });
  const run = await call('/admin/storage/transfers/run', { method: 'POST', body: '{}' });
  const jobs = await call('/admin/storage/transfers');

  const mine = (jobs.body?.data?.jobs || []).filter((job) => String(job.idempotencyKey ?? '').startsWith(key));
  return {
    key,
    first: {
      status: first.status,
      ok: first.body?.ok,
      code: first.body?.error?.code ?? null,
      queued: first.body?.data?.queued ?? null,
      skipped: first.body?.data?.skipped ?? null,
      idempotent: first.body?.data?.idempotent ?? null,
      notes: first.body?.data?.report?.notes ?? null,
    },
    second: {
      status: second.status,
      ok: second.body?.ok,
      idempotent: second.body?.data?.idempotent ?? null,
      queued: second.body?.data?.queued ?? null,
    },
    run: { status: run.status, data: run.body?.data ?? null },
    jobsForThisKey: mine.map((job) => ({
      id: job.id, status: job.status, step: job.step, decision: job.decision,
      destination: job.destinationProvider, attempts: job.attempts,
    })),
    totalJobs: (jobs.body?.data?.jobs || []).length,
  };
}, { fileId: FILE_ID });

console.log(JSON.stringify(out, null, 1));
process.exit(0);
