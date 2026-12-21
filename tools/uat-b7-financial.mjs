/**
 * UAT مالی واقعی B7 روی پشتهٔ محلی ایزوله (Worker 8787 + Schema 0048 + Frontend 3000).
 *
 * ⚠️ فقط localhost؛ هیچ Production/Commit/Deploy. نشست‌های CDP 9222/9224 حفظ
 *    می‌شوند (فقط آدرس تب عوض و در پایان بازگردانده می‌شود). توکن‌ها چاپ نمی‌شوند.
 * ⚠️ دادهٔ آزمون با کاربران تازه در SQLite محلی ساخته می‌شود تا ارقام سناریوها
 *    دقیق و قابل‌تکرار باشند؛ دادهٔ قبلی حذف نمی‌شود.
 */
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { connect, sleep } from './cdp.mjs';
import { publicIdFromUserId } from '../../arasanad_backend/.test-build/lib/public-id.js';
import { signToken } from '../../arasanad_backend/.test-build/lib/crypto.js';

const ROOT = 'E:/programming-projects/React/arasanad';
const BE = join(ROOT, 'arasanad_backend');
const DB_FILE = join(BE, '.wrangler', 'uat-local', 'uat.sqlite');
const MOCK_MESSAGES = join(BE, '.wrangler', 'uat-local', 'telegram-mock', 'messages.json');
const API = 'http://127.0.0.1:8787/api/v1';
const WEB = 'http://127.0.0.1:3000';
const SHOTS = 'docs/ui-ux-review/screenshots/phase-12.66-b7-financial-uat-2026-12-19';
mkdirSync(SHOTS, { recursive: true });

const sha256 = (v) => createHash('sha256').update(v).digest('hex');
const nonce = (p) => `${p}_${randomUUID().replace(/-/g, '')}`;

function envValue(key) {
  const text = readFileSync(join(BE, '.dev.vars'), 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.startsWith(`${key}=`)) continue;
    let value = trimmed.slice(key.length + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    return value;
  }
  return '';
}

const pepper = envValue('OTP_PEPPER');
const webhookSecret = envValue('TELEGRAM_WEBHOOK_SECRET');
const jwtSecret = envValue('JWT_SECRET');
const raw = new DatabaseSync(DB_FILE);
raw.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');

function freshCode(prefix) {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let out = prefix;
  for (let i = 0; i < 9; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

function createUser(username, displayName) {
  const id = randomUUID();
  const now = new Date().toISOString();
  raw.prepare(
    `INSERT INTO users
      (id, public_id, username, username_lower, first_name, last_name, display_name,
       status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
  ).run(id, publicIdFromUserId(id), username, username.toLowerCase(), displayName, 'آزمون', displayName, now, now);
  raw.prepare('INSERT OR IGNORE INTO wallets (user_id, available, reserved, updated_at) VALUES (?, 0, 0, ?)').run(id, now);
  const code = freshCode('FNA');
  raw.prepare(
    `INSERT INTO otp_codes
      (id, user_id, purpose, code_hash, code_hint, created_by_device_id,
       created_at, expires_at, session_ttl_days)
     VALUES (?, ?, 'device_link', ?, ?, NULL, ?, ?, 30)`,
  ).run(randomUUID(), id, sha256(`${pepper}:${code}`), code.slice(0, 4), now,
    new Date(Date.now() + 720 * 60 * 1000).toISOString());
  return { id, username, displayName, code };
}

function seedFile(uploaderId, name) {
  const id = randomUUID();
  const now = new Date().toISOString();
  raw.prepare(
    `INSERT INTO files
      (id, uploader_id, original_name, storage_key, mime_type, extension,
       size_bytes, status, description, download_count, created_at, uploaded_at)
     VALUES (?, ?, ?, ?, 'application/pdf', 'pdf', 2048, 'uploaded', NULL, 0, ?, ?)`,
  ).run(id, uploaderId, name, `files/${uploaderId}/${id}.pdf`, now, now);
  return { id, name };
}

function seedTelegram(userId, tgId) {
  const now = new Date().toISOString();
  raw.prepare(
    "INSERT INTO auth_identities (id, user_id, provider, provider_user_id, created_at) VALUES (?, ?, 'telegram', ?, ?)",
  ).run(randomUUID(), userId, tgId, now);
  raw.prepare(
    `INSERT INTO telegram_links (user_id, telegram_chat_id, bot_started_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET telegram_chat_id = excluded.telegram_chat_id, updated_at = excluded.updated_at`,
  ).run(userId, tgId, now, now, now);
}

/** ساخت نشست مستقیم محلی برای UAT (بدون محدودیت نرخ OTP؛ فقط SQLite محلی). */
async function mintSession(userId, deviceId) {
  const sid = randomUUID();
  const now = new Date().toISOString();
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  raw.prepare(
    'INSERT OR IGNORE INTO devices (id, user_id, display_name, user_agent, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(deviceId, userId, deviceId, 'uat-b7-financial', now, now);
  raw.prepare(
    `INSERT INTO sessions
      (id, user_id, device_id, auth_method, created_at, expires_at, last_used_at, user_agent, ip_hash)
     VALUES (?, ?, ?, 'telegram_bot', ?, ?, ?, 'uat-b7-financial', NULL)`,
  ).run(sid, userId, deviceId, now, expires, now);
  const token = await signToken({ userId, deviceId, sessionId: sid, secret: jwtSecret, ttlSeconds: 30 * 24 * 60 * 60 });
  return { token, user: { id: userId } };
}

async function api(token, path, method = 'GET', body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, data: json.data ?? json };
}

const evidence = { date: new Date().toISOString(), stack: 'local isolated', scenarios: [] };
function record(id, title, role, channel, url, expected, actual, result, screenshots = [], extra = {}) {
  evidence.scenarios.push({ id, title, role, channel, url, expected, actual, result, screenshots, ...extra });
  console.log(`${result.padEnd(6)} ${id} — ${title}`);
}
const check = (cond, message) => { if (!cond) throw new Error(message); };

/* ── ساخت کاربران و دادهٔ پایه ── */
const adminRow = raw.prepare("SELECT id FROM users WHERE username = 'uat_admin'").get();
if (!adminRow) throw new Error('uat_admin not found; run local-stack init');
const admin = await mintSession(adminRow.id, 'b7-fin-admin');

const stamp = Date.now().toString(36);
const custA = createUser(`fin_a_${stamp}`, 'مشتری الف تسویه');
const custB = createUser(`fin_b_${stamp}`, 'مشتری ب رد و کیف');
const custC = createUser(`fin_c_${stamp}`, 'مشتری ج اضافه‌پرداخت');
const custD = createUser(`fin_d_${stamp}`, 'مشتری د سفارش نقدی');
const custE = createUser(`fin_e_${stamp}`, 'مشتری ه گزارش دوره');
const custR = createUser(`fin_r_${stamp}`, 'مشتری ر یادآوری');

const tokens = {};
for (const [key, user] of Object.entries({ A: custA, B: custB, C: custC, D: custD, E: custE, R: custR })) {
  const session = await mintSession(user.id, `b7-fin-${key}`);
  tokens[key] = session.token;
  user.session = session;
}

// کیف پول اولیه برای سناریوی B (رزرو/آزادسازی): ۱۰۰۰ واحد.
raw.prepare('UPDATE wallets SET available = 1000, reserved = 0 WHERE user_id = ?').run(custB.id);

// فایل رسید برای هر مشتری (انتخاب از طریق UI).
const fileA = seedFile(custA.id, `receipt-a-${stamp}.pdf`);
const fileB = seedFile(custB.id, `receipt-b-${stamp}.pdf`);
const fileC = seedFile(custC.id, `receipt-c-${stamp}.pdf`);
const fileD = seedFile(custD.id, `receipt-d-${stamp}.pdf`);
const fileE = seedFile(custE.id, `receipt-e-${stamp}.pdf`);
const fileR = seedFile(custR.id, `receipt-r-${stamp}.pdf`);
seedFile(admin.user.id, `admin-delivery-${stamp}.pdf`);

async function enableCredit(userId) {
  const res = await api(admin.token, `/admin/credit/users/${userId}`, 'PATCH', {
    enabled: true, reason: 'UAT مالی B7 محلی',
  });
  check(res.status === 200, `enable credit failed: ${res.status}`);
}
async function addOpening(userId, amount, description = 'بدهی آزمون UAT B7') {
  const res = await api(admin.token, '/admin/opening-balances', 'POST', {
    customerId: userId, direction: 'customer_debt', amount, effectiveDate: '2025-03-21',
    description, clientNonce: nonce('open'),
  });
  check(res.status === 200, `opening failed: ${res.status} ${JSON.stringify(res.data)}`);
}

for (const user of [custA, custB, custC, custE, custR]) await enableCredit(user.id);

const validBody = (name, extra = {}) => ({
  name, serviceTypeId: 'fa', language: 'فارسی', sourceType: 'چاپی',
  description: 'UAT مالی B7 محلی', sourcePageCount: 10, deliveryHours: 24,
  outputFormat: 'PDF', specialRequirements: 'ندارد',
  design: { mode: 'standard', submode: 'like_original', presetId: 'azad', spec: { fontFa: 'B Nazanin', bodySize: 14 } },
  ...extra,
});

async function createProject(token, name, extra = {}, fileIds = []) {
  const res = await api(token, '/projects', 'POST', { ...validBody(name, extra), fileIds });
  check(res.status === 200, `create project failed: ${res.status} ${JSON.stringify(res.data)}`);
  return res.data.project;
}
async function createDelivery(projectId, pages, rate) {
  const res = await api(admin.token, `/projects/${projectId}/deliveries`, 'POST', {
    pageCount: pages, pricePerPage: rate, fileIds: [evidence.adminFileId],
  });
  check(res.status === 200, `delivery failed: ${res.status} ${JSON.stringify(res.data)}`);
  return res.data.delivery;
}
const adminFiles = raw.prepare('SELECT id FROM files WHERE uploader_id = ? ORDER BY created_at DESC LIMIT 1').get(admin.user.id);
evidence.adminFileId = adminFiles.id;

async function declareSettlement(token, amount, walletAmount, fileId, note) {
  const res = await api(token, '/credit/me/settlement/payments', 'POST', {
    amount, walletAmount, note, fileIds: [fileId], clientNonce: nonce('cs'),
  });
  return res;
}
async function approveRequest(requestId, amount) {
  const res = await api(admin.token, `/payment-requests/${requestId}/approve`, 'POST', { amount });
  return res;
}

/* ── Setup A: بدهی ۵۰۰۰ ── */
await addOpening(custA.id, 5000, 'بدهی سناریوی الف');

/* ── Setup B: بدهی ۵۰۰۰ (کیف پول از قبل ۱۰۰۰) ── */
await addOpening(custB.id, 5000, 'بدهی سناریوی ب');

/* ── Setup C: بدهی ۲۰۰۰ ── */
await addOpening(custC.id, 2000, 'بدهی سناریوی ج');

/* ── Setup E: نمونهٔ ۵۰۰۰ − ۲۰۰۰ + ۳۰۰۰ + ۴۰۰۰ = ۱۰٬۰۰۰ ── */
await addOpening(custE.id, 5000, 'مانده اولیه سناریوی گزارش');
{
  const declared = await declareSettlement(tokens.E, 2000, 0, fileE.id, 'تسویه ۲۰۰۰ سناریوی گزارش');
  check(declared.status === 200, `E settlement declare failed ${declared.status}`);
  const approved = await approveRequest(declared.data.paymentRequestId, 2000);
  check(approved.status === 200, `E settlement approve failed ${approved.status}`);
  const p1 = await createProject(tokens.E, `سفارش اعتباری اول ${stamp}`, { paymentMode: 'credit' }, [fileE.id]);
  await createDelivery(p1.id, 3, 1000);
  const p2 = await createProject(tokens.E, `سفارش اعتباری دوم ${stamp}`, { paymentMode: 'credit' }, [fileE.id]);
  await createDelivery(p2.id, 4, 1000);
}

/* ── Setup D: سفارش نقدی تسویه‌شده + افزایش قیمت به ۶۵٬۰۰۰ ── */
const projectD = await createProject(tokens.D, `سفارش نقدی سناریوی د ${stamp}`, {}, [fileD.id]);
{
  const quote = await api(admin.token, `/projects/${projectD.id}/quote`, 'POST', {
    pricingMode: 'total', quotedPricePerPage: 60000, depositAmount: 30000, reason: 'نرخ آزمون UAT',
  });
  check(quote.status === 200, `D quote failed ${quote.status} ${JSON.stringify(quote.data)}`);
  async function pay(amount) {
    const res = await api(tokens.D, `/projects/${projectD.id}/payment-requests`, 'POST', {
      amount, note: 'پرداخت آزمون د', fileIds: [fileD.id], clientNonce: nonce('pay'),
    });
    check(res.status === 200, `D declare failed ${res.status} ${JSON.stringify(res.data)}`);
    const okRes = await api(admin.token, `/payment-requests/${res.data.paymentRequestId}/approve`, 'POST', {
      amount, fileIds: [],
    });
    check(okRes.status === 200, `D approve failed ${okRes.status} ${JSON.stringify(okRes.data)}`);
  }
  await pay(30000);
  const delivered = await api(admin.token, `/projects/${projectD.id}/deliveries`, 'POST', {
    pageCount: 1, pricePerPage: 60000, fileIds: [evidence.adminFileId],
  });
  check(delivered.status === 200, `D delivery failed ${delivered.status}`);
  await pay(30000);
  const correction = await api(admin.token, `/projects/${projectD.id}/accounting-corrections`, 'POST', {
    afterAmount: 65000, reason: 'افزایش قیمت پس از تسویه UAT', clientNonce: nonce('corr'),
  });
  check(correction.status === 200, `D correction failed ${correction.status} ${JSON.stringify(correction.data)}`);
  evidence.projectD = projectD.id;
}

/* ── Setup R: یادآوری، بدهی ۵۰۰۰ ── */
await addOpening(custR.id, 5000, 'بدهی سناریوی یادآوری');
evidence.users = {
  A: custA.id, B: custB.id, C: custC.id, D: custD.id, E: custE.id, R: custR.id,
};

/* ── ابزار مرورگر ── */
async function prepareTab(port, token, deviceId, url) {
  const tab = await connect(port, { fallbackToFirst: true });
  await tab.navigate(`${WEB}/login/`);
  await tab.evaluate(`(() => {
    localStorage.setItem('arasanad_token', ${JSON.stringify(token)});
    localStorage.setItem('arasanad_device_id', ${JSON.stringify(deviceId)});
    return true;
  })()`);
  await tab.navigate(url);
  await tab.waitReady();
  return tab;
}
async function waitFor(tab, expression, label, timeout = 20000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const ok = await tab.evaluate(`(() => { try { return Boolean(${expression}); } catch { return false; } })()`).catch(() => false);
    if (ok) return true;
    await sleep(300);
  }
  throw new Error(`waitFor timeout: ${label}`);
}
const waitText = (tab, needle, timeout) => waitFor(tab, `document.body.innerText.includes(${JSON.stringify(needle)})`, `text ${needle}`, timeout);
async function clickText(tab, text) {
  await tab.evaluate(`(() => {
    const els = [...document.querySelectorAll('button, a')];
    const el = els.find((e) => (e.innerText || e.textContent || '').trim() === ${JSON.stringify(text)});
    if (!el) throw new Error('button not found: ' + ${JSON.stringify(text)});
    el.click(); return true;
  })()`);
  await sleep(250);
}
async function clickRowAction(tab, needle, actionText) {
  await tab.evaluate(`(() => {
    const rows = [...document.querySelectorAll('tr')];
    const row = rows.find((r) => (r.innerText || '').includes(${JSON.stringify(needle)}));
    if (!row) throw new Error('row not found: ' + ${JSON.stringify(needle)});
    const btn = [...row.querySelectorAll('button')].find((b) => (b.innerText || '').trim() === ${JSON.stringify(actionText)});
    if (!btn) throw new Error('action not found: ' + ${JSON.stringify(actionText)});
    btn.click(); return true;
  })()`);
  await sleep(250);
}
async function setInput(tab, selector, value) {
  await tab.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error('input not found: ' + ${JSON.stringify(selector)});
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(150);
}
async function attachReceipt(tab, fileName) {
  await clickText(tab, 'پیوست رسید');
  await waitFor(tab, "!!document.querySelector('dialog[open]')", 'file modal open');
  await clickText(tab, 'فایل‌های موجود');
  await sleep(800);
  try {
    await waitFor(tab, `!!document.querySelector('input[type=checkbox][aria-label=${JSON.stringify(`انتخاب ${fileName}`)}]')`, `file checkbox ${fileName}`, 8000);
  } catch (error) {
    const dialogText = await tab.evaluate(`document.querySelector('dialog[open]')?.innerText ?? 'NO_DIALOG'`).catch(() => 'EVAL_FAIL');
    const bodyText = await tab.evaluate(`document.body.innerText.slice(0, 800)`).catch(() => 'EVAL_FAIL');
    throw new Error(`${error.message} | dialog=${String(dialogText).slice(0, 500)} | body=${String(bodyText).slice(0, 500)}`);
  }
  await tab.evaluate(`document.querySelector('input[type=checkbox][aria-label=${JSON.stringify(`انتخاب ${fileName}`)}]').click()`);
  await sleep(150);
  await clickText(tab, 'انتخاب فایل‌ها');
  await waitFor(tab, "!document.querySelector('dialog[open]')", 'file modal closed');
}
async function scrollToText(tab, text) {
  await tab.evaluate(`(() => {
    const els = [...document.querySelectorAll('div, section, article, h2, h3')]
      .filter((e) => (e.innerText || '').includes(${JSON.stringify(text)}));
    els.sort((a, b) => (a.innerText || '').length - (b.innerText || '').length);
    els[0]?.scrollIntoView({ block: 'start' });
    return true;
  })()`);
  await sleep(400);
}
async function shot(tab, name) {
  const path = join(SHOTS, name);
  await tab.screenshot(path);
  return path;
}

const adminTab = await prepareTab(9222, admin.token, 'b7-fin-admin-tab', `${WEB}/admin/payments/`);
const customerTab = await prepareTab(9224, tokens.A, 'b7-fin-customer-tab', `${WEB}/panel/pay/?tab=settlement`);
const results = [];

try {
  /* ═════════ سناریو A: تسویه بدهی اعتباری (جزئی + تأیید مدیر) ═════════ */
  await customerTab.navigate(`${WEB}/panel/pay/?tab=settlement`);
  await customerTab.waitReady();
  await waitText(customerTab, 'تسویه مانده حساب');
  await waitText(customerTab, '۵٬۰۰۰');
  await setInput(customerTab, '#cs-cash', '2000');
  await attachReceipt(customerTab, fileA.name);
  await clickText(customerTab, 'اعلام پرداخت تسویه');
  await waitText(customerTab, 'در انتظار تأیید مدیر');
  const afterDeclareA = await api(tokens.A, '/credit/me');
  check(afterDeclareA.data.receivables === 5000, `A debt changed before approval: ${afterDeclareA.data.receivables}`);
  const settlementA = await api(tokens.A, '/credit/me/settlement');
  const pendingA = settlementA.data.pendingPayments?.[0];
  check(pendingA, 'A pending payment missing');
  const shotA1 = await shot(customerTab, 'A1-customer-partial-declared.png');
  record('UAT-FIN-A1', 'اعلام پرداخت جزئی ۲۰۰۰ توسط مشتری؛ بدهی قبل از تأیید ۵۰۰۰', 'customer', 'browser',
    `${WEB}/panel/pay/?tab=settlement`, 'ثبت Pending و عدم کاهش بدهی', `بدهی=${afterDeclareA.data.receivables}، pending=${pendingA.paymentReference}`,
    'PASS', [shotA1]);

  await adminTab.navigate(`${WEB}/admin/payments/`);
  await adminTab.waitReady();
  await waitText(adminTab, pendingA.paymentReference);
  await clickRowAction(adminTab, pendingA.paymentReference, 'تأیید');
  for (let i = 0; i < 30; i += 1) {
    const s = await api(tokens.A, '/credit/me');
    if (s.data.receivables === 3000) break;
    await sleep(400);
  }
  const afterApproveA = await api(tokens.A, '/credit/me');
  check(afterApproveA.data.receivables === 3000, `A debt after approve=${afterApproveA.data.receivables}`);
  const shotA2 = await shot(adminTab, 'A2-admin-approved.png');
  await customerTab.navigate(`${WEB}/panel/pay/?tab=settlement`);
  await customerTab.waitReady();
  await waitText(customerTab, '۳٬۰۰۰');
  await waitText(customerTab, 'تأیید‌شده');
  const shotA3 = await shot(customerTab, 'A3-customer-after-approve.png');
  record('UAT-FIN-A2', 'مشاهده و تأیید پرداخت توسط مدیر و به‌روزرسانی بدهی به ۳۰۰۰', 'admin+customer', 'browser',
    `${WEB}/admin/payments/`, 'تأیید مدیر → بدهی ۳۰۰۰ و وضعیت تأیید‌شده', `بدهی=${afterApproveA.data.receivables}`,
    'PASS', [shotA2, shotA3]);

  /* ═════════ سناریو B: رد پرداخت و آزادسازی رزرو کیف پول ═════════ */
  const tabB = await prepareTab(9224, tokens.B, 'b7-fin-customer-b', `${WEB}/panel/pay/?tab=settlement`);
  await waitText(tabB, 'مانده کل بدهی اعتباری');
  await waitFor(tabB, "!!document.querySelector('#cs-cash')", 'B cash input');
  await setInput(tabB, '#cs-cash', '500');
  await setInput(tabB, '#cs-wallet', '500');
  await attachReceipt(tabB, fileB.name);
  await clickText(tabB, 'اعلام پرداخت تسویه');
  await waitText(tabB, 'در انتظار تأیید مدیر');
  const walletB1 = await api(tokens.B, '/wallet');
  check(walletB1.data.wallet.available === 500 && walletB1.data.wallet.reserved === 500,
    `B wallet after declare: ${JSON.stringify(walletB1.data.wallet)}`);
  const settlementB = await api(tokens.B, '/credit/me/settlement');
  const pendingB = settlementB.data.pendingPayments?.[0];
  check(pendingB, 'B pending missing');
  const shotB1 = await shot(tabB, 'B1-customer-wallet-reserved.png');
  await adminTab.navigate(`${WEB}/admin/payments/`);
  await adminTab.waitReady();
  await waitText(adminTab, pendingB.paymentReference);
  await clickRowAction(adminTab, pendingB.paymentReference, 'رد');
  for (let i = 0; i < 30; i += 1) {
    const w = await api(tokens.B, '/wallet');
    if (w.data.wallet.reserved === 0) break;
    await sleep(400);
  }
  const walletB2 = await api(tokens.B, '/wallet');
  const summaryB = await api(tokens.B, '/credit/me');
  check(walletB2.data.wallet.available === 1000 && walletB2.data.wallet.reserved === 0,
    `B wallet after reject: ${JSON.stringify(walletB2.data.wallet)}`);
  check(summaryB.data.receivables === 5000, `B debt after reject=${summaryB.data.receivables}`);
  const shotB2 = await shot(adminTab, 'B2-admin-rejected.png');
  record('UAT-FIN-B', 'پرداخت ترکیبی ۵۰۰ نقد + ۵۰۰ کیف پول، رد مدیر و آزادسازی رزرو', 'customer+admin', 'browser',
    `${WEB}/panel/pay/?tab=settlement`, 'رزرو ۵۰۰ آزاد و بدهی ۵۰۰۰ بدون تغییر',
    `wallet=${JSON.stringify(walletB2.data.wallet)}، debt=${summaryB.data.receivables}`, 'PASS', [shotB1, shotB2]);
  tabB.close();

  /* ═════════ سناریو C: اضافه‌پرداخت و انتقال مازاد به کیف پول ═════════ */
  const tabC = await prepareTab(9224, tokens.C, 'b7-fin-customer-c', `${WEB}/panel/pay/?tab=settlement`);
  await waitText(tabC, 'مانده کل بدهی اعتباری');
  await waitFor(tabC, "!!document.querySelector('#cs-cash')", 'C cash input');
  await setInput(tabC, '#cs-cash', '3000');
  await attachReceipt(tabC, fileC.name);
  await clickText(tabC, 'اعلام پرداخت تسویه');
  await waitText(tabC, 'در انتظار تأیید مدیر');
  const settlementC = await api(tokens.C, '/credit/me/settlement');
  const pendingC = settlementC.data.pendingPayments?.[0];
  check(pendingC, 'C pending missing');
  await adminTab.navigate(`${WEB}/admin/payments/`);
  await adminTab.waitReady();
  await waitText(adminTab, pendingC.paymentReference);
  await clickRowAction(adminTab, pendingC.paymentReference, 'تأیید');
  for (let i = 0; i < 30; i += 1) {
    const s = await api(tokens.C, '/credit/me');
    if (s.data.receivables === 0) break;
    await sleep(400);
  }
  const summaryC = await api(tokens.C, '/credit/me');
  const walletC = await api(tokens.C, '/wallet');
  check(summaryC.data.receivables === 0, `C debt after overpay=${summaryC.data.receivables}`);
  check(summaryC.data.creditBalance === 0, `C creditBalance should stay 0, got ${summaryC.data.creditBalance}`);
  check(walletC.data.wallet.available === 1000, `C wallet=${JSON.stringify(walletC.data.wallet)}`);
  const walletTxC = raw.prepare("SELECT kind, amount FROM wallet_transactions WHERE user_id = ? AND kind = 'credit'").all(custC.id);
  check(walletTxC.length === 1 && Number(walletTxC[0].amount) === 1000, 'C wallet_transactions credit missing');
  const ledgerC = raw.prepare("SELECT account, direction, COALESCE(SUM(amount),0) AS total FROM ledger_entries WHERE party_user_id = ? AND account = 'customer_wallet' GROUP BY account, direction").all(custC.id);
  const creditLedger = ledgerC.find((r) => r.direction === 'credit')?.total ?? 0;
  const debitLedger = ledgerC.find((r) => r.direction === 'debit')?.total ?? 0;
  check(Number(creditLedger) - Number(debitLedger) === 1000, `C ledger customer_wallet mismatch: ${JSON.stringify(ledgerC)}`);
  const shotC1 = await shot(tabC, 'C1-customer-overpay.png');
  record('UAT-FIN-C', 'اضافه‌پرداخت ۳۰۰۰ روی بدهی ۲۰۰۰ و انتقال ۱۰۰۰ مازاد به کیف پول', 'customer+admin', 'browser',
    `${WEB}/panel/pay/?tab=settlement`, 'بدهی ۰، کیف پول ۱۰۰۰، ledger customer_wallet +۱۰۰۰، customer_credit=۰',
    `debt=${summaryC.data.receivables}، wallet=${walletC.data.wallet.available}، ledger=${Number(creditLedger) - Number(debitLedger)}`,
    'PASS', [shotC1]);
  tabC.close();

  /* ═════════ سناریو D: بدهی سفارش نقدی پس از افزایش قیمت ═════════ */
  const tabD = await prepareTab(9224, tokens.D, 'b7-fin-customer-d', `${WEB}/panel/projects/detail/?id=${projectD.id}`);
  await waitText(tabD, 'بدهی این سفارش پس از اصلاح مبلغ');
  await waitText(tabD, '۵٬۰۰۰');
  const shotD1 = await shot(tabD, 'D1-customer-outstanding.png');
  await attachReceipt(tabD, fileD.name);
  await clickText(tabD, 'پرداخت بدهی این سفارش');
  await waitText(tabD, 'در انتظار تأیید مدیر');
  const outstandingD1 = await api(tokens.D, `/projects/${projectD.id}/outstanding-balance`);
  const pendingD = outstandingD1.data.pendingRequest;
  check(pendingD, 'D pending missing');
  await adminTab.navigate(`${WEB}/admin/payments/`);
  await adminTab.waitReady();
  await waitText(adminTab, pendingD.paymentReference);
  await clickRowAction(adminTab, pendingD.paymentReference, 'تأیید');
  for (let i = 0; i < 30; i += 1) {
    const o = await api(tokens.D, `/projects/${projectD.id}/outstanding-balance`);
    if (o.data.outstanding === 0) break;
    await sleep(400);
  }
  const outstandingD2 = await api(tokens.D, `/projects/${projectD.id}/outstanding-balance`);
  check(outstandingD2.data.outstanding === 0 && outstandingD2.data.canPay === false,
    `D after approve: ${JSON.stringify(outstandingD2.data)}`);
  // افزایش دوبارهٔ قیمت: ۶۵٬۰۰۰ → ۶۸٬۰۰۰
  const again = await api(admin.token, `/projects/${projectD.id}/accounting-corrections`, 'POST', {
    afterAmount: 68000, reason: 'افزایش دوباره UAT', clientNonce: nonce('corr2'),
  });
  check(again.status === 200, `D second correction failed ${again.status}`);
  const outstandingD3 = await api(tokens.D, `/projects/${projectD.id}/outstanding-balance`);
  check(outstandingD3.data.outstanding === 3000 && outstandingD3.data.canPay === true,
    `D after second increase: ${JSON.stringify(outstandingD3.data)}`);
  await tabD.navigate(`${WEB}/panel/projects/detail/?id=${projectD.id}`);
  await tabD.waitReady();
  await waitText(tabD, '۳٬۰۰۰');
  await waitFor(tabD, "!!document.querySelector('#op-amount')", 'D pay form re-enabled');
  const shotD2 = await shot(tabD, 'D2-customer-outstanding-again.png');
  record('UAT-FIN-D', 'بدهی سفارش نقدی پس از افزایش قیمت، پرداخت/تأیید و فعال‌شدن مجدد پس از افزایش دوباره', 'customer+admin', 'browser',
    `${WEB}/panel/projects/detail/?id=${projectD.id}`, '۵۰۰۰ → پرداخت/تأیید → ۰ → افزایش دوباره → ۳۰۰۰ و فرم فعال',
    `afterPay=${outstandingD2.data.outstanding}، afterAgain=${outstandingD3.data.outstanding}، canPay=${outstandingD3.data.canPay}`,
    'PASS', [shotD1, shotD2]);
  tabD.close();

  /* ═════════ سناریو E: گزارش دوره‌های تسویه و ناوبری ═════════ */
  const tabE = await prepareTab(9224, tokens.E, 'b7-fin-customer-e', `${WEB}/panel/pay/?tab=settlement`);
  await waitText(tabE, 'تسویه مانده حساب');
  await waitText(tabE, '۱۰٬۰۰۰');
  await clickText(tabE, 'مشاهدهٔ گزارش کامل و دوره‌های قبلی');
  await waitText(tabE, 'گزارش از آخرین تسویه');
  await waitText(tabE, 'دوره ۱ از ۱');
  const bodyE1 = await tabE.evaluate('document.body.innerText');
  check(bodyE1.includes('۱۰٬۰۰۰'), 'E sample closing 10000 missing');
  check(!bodyE1.includes('۱۱٬۰۰۰'), 'E wrong 11000 present');
  const bothDisabled1 = await tabE.evaluate(`(() => {
    const prev=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='دوره تسویه قبلی');
    const next=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='دوره تسویه بعدی');
    return { prev: prev?.disabled, next: next?.disabled };
  })()`);
  check(bothDisabled1.prev === true && bothDisabled1.next === true,
    `E single period nav should both be disabled: ${JSON.stringify(bothDisabled1)}`);
  await scrollToText(tabE, 'گزارش از آخرین تسویه');
  const shotE0 = await shot(tabE, 'E0-sample-5000-2000-3000-4000-10000.png');

  // ایجاد تسویهٔ دوم (۱۰۰۰) برای ساخت دورهٔ تاریخی و آزمون ناوبری
  {
    const d2 = await declareSettlement(tokens.E, 1000, 0, fileE.id, 'تسویه ۱۰۰۰ برای ناوبری دوره');
    check(d2.status === 200, `E second settlement declare ${d2.status}`);
    const a2 = await approveRequest(d2.data.paymentRequestId, 1000);
    check(a2.status === 200, `E second settlement approve ${a2.status}`);
  }
  await tabE.navigate(`${WEB}/panel/pay/?tab=settlement`);
  await tabE.waitReady();
  await waitText(tabE, '۹٬۰۰۰');
  await clickText(tabE, 'مشاهدهٔ گزارش کامل و دوره‌های قبلی');
  await waitText(tabE, 'گزارش از آخرین تسویه');
  await waitText(tabE, 'دوره ۲ از ۲');
  const prevBtnDisabled1 = await tabE.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='دوره تسویه قبلی'); return b?.disabled; })()`);
  const nextBtnDisabled1 = await tabE.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='دوره تسویه بعدی'); return b?.disabled; })()`);
  check(prevBtnDisabled1 === false && nextBtnDisabled1 === true, `E nav state current: prev=${prevBtnDisabled1} next=${nextBtnDisabled1}`);
  await scrollToText(tabE, 'گزارش از آخرین تسویه');
  const shotE1 = await shot(tabE, 'E1-settlement-current-period.png');
  await clickText(tabE, 'دوره تسویه قبلی');
  await waitText(tabE, 'دوره ۱ از ۲');
  const bodyE2 = await tabE.evaluate('document.body.innerText');
  check(bodyE2.includes('۳٬۰۰۰'), 'E previous closing 3000 missing');
  const prevBtnDisabled2 = await tabE.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='دوره تسویه قبلی'); return b?.disabled; })()`);
  const nextBtnDisabled2 = await tabE.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='دوره تسویه بعدی'); return b?.disabled; })()`);
  check(prevBtnDisabled2 === true && nextBtnDisabled2 === false, `E nav state prev: prev=${prevBtnDisabled2} next=${nextBtnDisabled2}`);
  await scrollToText(tabE, 'گزارش از آخرین تسویه');
  const shotE2 = await shot(tabE, 'E2-settlement-previous-period.png');
  const apiPeriod0 = await api(tokens.E, '/reports/me/settlements?period=0');
  const apiPeriod1 = await api(tokens.E, '/reports/me/settlements?period=1');
  check(apiPeriod0.data.selectedPeriod.closingBalance === 3000, 'E api period0 closing');
  check(apiPeriod1.data.selectedPeriod.closingBalance === 9000, 'E api period1 closing');
  check(apiPeriod0.data.selectedPeriod.closingBalance === apiPeriod1.data.selectedPeriod.openingBalance,
    'E period boundary opening != previous closing');
  // عدم تکرار رویداد مرزی: تسویهٔ اول فقط در دورهٔ ۰ و سفارش‌ها فقط در دورهٔ ۱
  const p0Settlements = apiPeriod0.data.selectedPeriod.rows.filter((r) => r.kind === 'settlement').length;
  const p1Settlements = apiPeriod1.data.selectedPeriod.rows.filter((r) => r.kind === 'settlement').length;
  const p1Orders = apiPeriod1.data.selectedPeriod.rows.filter((r) => r.kind === 'order').length;
  check(p0Settlements === 1 && p1Settlements === 1 && p1Orders === 2,
    `E boundary rows p0s=${p0Settlements} p1s=${p1Settlements} p1o=${p1Orders}`);
  record('UAT-FIN-E', 'گزارش از آخرین تسویه: نمونهٔ ۵۰۰۰−۲۰۰۰+۳۰۰۰+۴۰۰۰=۱۰٬۰۰۰ و ناوبری دوره‌ها', 'customer', 'browser',
    `${WEB}/panel/pay/?tab=settlement`, 'نمونهٔ ۱۰٬۰۰۰، دورهٔ جاری ۹٬۰۰۰، دوره قبل ۳٬۰۰۰، مرز پیوسته و بدون تکرار رویداد',
    `sample=10000، current=${apiPeriod1.data.selectedPeriod.closingBalance}، prev=${apiPeriod0.data.selectedPeriod.closingBalance}، p0s=${p0Settlements}، p1s=${p1Settlements}، p1o=${p1Orders}`,
    'PASS', [shotE0, shotE1, shotE2]);

  /* ═════════ سناریو F: Telegram Mock (نه Telegram واقعی) ═════════ */
  const tgCustomer = `88${String(Date.now()).slice(-7)}`;
  const tgAdmin = String(Number(tgCustomer) + 1);
  seedTelegram(custE.id, tgCustomer);
  seedTelegram(admin.user.id, tgAdmin);
  const mockBefore = (() => { try { return JSON.parse(readFileSync(MOCK_MESSAGES, 'utf8')).length; } catch { return 0; } })();
  let updateId = Date.now() * 10;
  async function tgHook(update) {
    const res = await fetch('http://127.0.0.1:8787/webhooks/telegram', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': webhookSecret },
      body: JSON.stringify(update),
    });
    return res.status;
  }
  const tgCallback = (tgId, data) => ({
    update_id: updateId++,
    callback_query: {
      id: `cb-${updateId}`, from: { id: tgId },
      message: { message_id: 900 + updateId, chat: { id: tgId } }, data,
    },
  });
  await tgHook(tgCallback(tgCustomer, 'settle:1'));
  await tgHook(tgCallback(tgCustomer, 'settle:0'));
  await tgHook(tgCallback(tgAdmin, `settle:a:${custE.id}:1`));
  const afterCustomer = JSON.parse(readFileSync(MOCK_MESSAGES, 'utf8')).slice(mockBefore);
  const edits = afterCustomer.filter((m) => m.action === 'editMessageText');
  check(edits.length >= 3, `F expected 3 editMessageText, got ${edits.length}`);
  check(edits[0].text.includes('دوره ۲ از ۲') && edits[0].text.includes('۹٬۰۰۰'), 'F current period telegram text mismatch');
  check(edits[1].text.includes('دوره ۱ از ۲') && edits[1].text.includes('۳٬۰۰۰'), 'F prev period telegram text mismatch');
  check(edits[2].text.includes('دوره ۲ از ۲') && edits[2].text.includes('مشتری'), 'F admin view text mismatch');
  // تلاش مشتری برای callback مدیر
  const beforeForge = JSON.parse(readFileSync(MOCK_MESSAGES, 'utf8')).length;
  await tgHook(tgCallback(tgCustomer, `settle:a:${custE.id}:1`));
  const forged = JSON.parse(readFileSync(MOCK_MESSAGES, 'utf8')).slice(beforeForge);
  check(forged.some((m) => m.action === 'sendMessage' && m.text.includes('فقط برای مدیر')), 'F forged admin callback not denied');
  // webhook بدون secret
  const noSecret = await fetch('http://127.0.0.1:8787/webhooks/telegram', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(tgCallback(tgCustomer, 'settle:1')),
  });
  const noSecretJson = await noSecret.json().catch(() => ({}));
  check(noSecret.status === 200 && noSecretJson?.data?.accepted === false,
    `F webhook without secret should be ignored: status=${noSecret.status} body=${JSON.stringify(noSecretJson)}`);
  record('UAT-FIN-F', 'گزارش Telegram (Mock محلی): editMessageText، ناوبری دوره و کنترل مالکیت', 'customer+admin', 'telegram-mock',
    'POST /webhooks/telegram (local mock)', 'ویرایش پیام، اعداد یکسان با وب، رد callback جعلی و secret',
    `edits=${edits.length}، forgedDenied=true، noSecretAccepted=false`, 'PASS', [], { mockMessages: 'backend/.wrangler/uat-local/telegram-mock/messages.json' });
  tabE.close();

  /* ═════════ سناریو R: یادآوری — مرزها در UI و مسیر مثبت ═════════ */
  const setClock = async (iso) => {
    const res = await fetch('http://127.0.0.1:8787/__uat/clock', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ iso }),
    });
    check(res.status === 200, `clock set failed ${res.status}`);
  };
  const remindersTab = await prepareTab(9222, admin.token, 'b7-fin-admin-reminders', `${WEB}/admin/balance-reminders/`);
  // 08:59 → خارج از بازه
  await setClock('2026-06-01T05:29:00.000Z');
  await remindersTab.navigate(`${WEB}/admin/balance-reminders/`);
  await remindersTab.waitReady();
  await waitText(remindersTab, custR.username);
  await clickRowAction(remindersTab, custR.username, 'انتخاب');
  await waitText(remindersTab, 'پیش‌نمایش یادآوری برای');
  await waitFor(remindersTab, "[...document.querySelectorAll('button')].some(x=>x.innerText.includes('تأیید و ارسال یادآوری'))", 'R send button 0859');
  await waitText(remindersTab, 'خارج از بازه');
  const disabledAt0859 = await remindersTab.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.includes('تأیید و ارسال یادآوری')); return b?.disabled; })()`);
  check(disabledAt0859 === true, 'R send button should be disabled at 08:59');
  const shotR1 = await shot(remindersTab, 'R1-reminder-blocked-0859.png');
  // 09:00 → مجاز + ارسال مثبت
  await setClock('2026-06-01T05:30:00.000Z');
  await remindersTab.navigate(`${WEB}/admin/balance-reminders/`);
  await remindersTab.waitReady();
  await waitText(remindersTab, custR.username);
  await clickRowAction(remindersTab, custR.username, 'انتخاب');
  await waitText(remindersTab, 'پیش‌نمایش یادآوری برای');
  await waitFor(remindersTab, "[...document.querySelectorAll('button')].some(x=>x.innerText.includes('تأیید و ارسال یادآوری'))", 'R send button 0900');
  await waitText(remindersTab, 'درون بازهٔ مجاز');
  await waitText(remindersTab, 'خودکار');
  await waitText(remindersTab, '۵٬۰۰۰');
  const enabledAt0900 = await remindersTab.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.innerText.includes('تأیید و ارسال یادآوری')); return b?.disabled; })()`);
  check(enabledAt0900 === false, 'R send button should be enabled at 09:00');
  await scrollToText(remindersTab, 'پیش‌نمایش یادآوری برای');
  const shotR2 = await shot(remindersTab, 'R2-reminder-allowed-0900-preview.png');
  await clickText(remindersTab, 'تأیید و ارسال یادآوری');
  await waitText(remindersTab, 'یادآوری ثبت شد');
  const historyR1 = await api(admin.token, `/admin/balance-reminders/history?customerId=${custR.id}`);
  check(historyR1.data.reminders.length === 1 && historyR1.data.reminders[0].status === 'sent', 'R first send not recorded');
  await scrollToText(remindersTab, 'سابقهٔ یادآوری‌های این مشتری');
  const shotR3 = await shot(remindersTab, 'R3-reminder-sent-history.png');
  // ارسال تکراری همان پیام → مسدود
  await waitText(remindersTab, 'پیام یکسان در ۲۴ ساعت گذشته');
  const dupBlocked = await api(admin.token, `/admin/balance-reminders/${custR.id}/send`, 'POST', {
    channel: 'inapp', confirm: true, clientNonce: nonce('dup'),
  });
  check(dupBlocked.status === 409, `R duplicate send status=${dupBlocked.status}`);
  // تغییر مالی مؤثر → یادآوری جدید
  await addOpening(custR.id, 1000, 'افزایش بدهی برای یادآوری جدید');
  await remindersTab.navigate(`${WEB}/admin/balance-reminders/`);
  await remindersTab.waitReady();
  await waitText(remindersTab, custR.username);
  await clickRowAction(remindersTab, custR.username, 'انتخاب');
  await waitText(remindersTab, 'پیش‌نمایش یادآوری برای');
  await waitFor(remindersTab, "[...document.querySelectorAll('button')].some(x=>x.innerText.includes('تأیید و ارسال یادآوری'))", 'R send button after change');
  await waitText(remindersTab, '۶٬۰۰۰');
  await waitText(remindersTab, 'مجاز');
  await clickText(remindersTab, 'تأیید و ارسال یادآوری');
  await waitText(remindersTab, 'یادآوری ثبت شد');
  const historyR2 = await api(admin.token, `/admin/balance-reminders/history?customerId=${custR.id}`);
  check(historyR2.data.reminders.length === 2, `R history after change=${historyR2.data.reminders.length}`);
  await scrollToText(remindersTab, 'سابقهٔ یادآوری‌های این مشتری');
  const shotR4 = await shot(remindersTab, 'R4-reminder-after-debt-change.png');
  await setClock(null);
  record('UAT-FIN-R', 'یادآوری: مرز ۰۸:۵۹ مسدود و ۰۹:۰۰ مجاز، ارسال مثبت، dedupe ۲۴ساعته و تغییر مالی', 'admin', 'browser',
    `${WEB}/admin/balance-reminders/`, '۰۸:۵۹ مسدود، ۰۹:۰۰ مجاز، ارسال ثبت شد، تکراری ۴۰۹، تغییر بدهی مجاز',
    `blocked0859=${disabledAt0859}، allowed0900=${!enabledAt0900}، dup=${dupBlocked.status}، history=${historyR2.data.reminders.length}`,
    'PASS', [shotR1, shotR2, shotR3, shotR4]);
  remindersTab.close();
} finally {
  try { await fetch('http://127.0.0.1:8787/__uat/clock', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); } catch { /* ignore */ }
  await adminTab.navigate('https://arasanad.ir/').catch(() => {});
  await customerTab.navigate('https://arasanad.ir/').catch(() => {});
  adminTab.close();
  customerTab.close();
  writeFileSync(join(SHOTS, 'uat-evidence.json'), JSON.stringify(evidence, null, 2));
  raw.close();
  const pass = evidence.scenarios.filter((s) => s.result === 'PASS').length;
  console.log(`\nخلاصه: ${pass}/${evidence.scenarios.length} PASS — شواهد: ${SHOTS}`);
}
