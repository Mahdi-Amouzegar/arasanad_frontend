/** سرور ایزولهٔ UAT بستهٔ ۴: Worker واقعی + D1 شبیه‌سازی‌شده؛ بدون Production. */
import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
import app from '../../arasanad_backend/.test-build/index.js';
import { createTestDb } from '../../arasanad_backend/tests/support/d1.mjs';
import { seedSession } from '../../arasanad_backend/tests/support/harness.mjs';

const { db, raw } = createTestDb();
const env = {
  DB: db,
  ENVIRONMENT: 'test',
  ALLOWED_ORIGINS: 'http://localhost:3000',
  JWT_SECRET: 'uat-only-jwt-secret-not-production',
  OTP_PEPPER: 'uat-only-otp-pepper-not-production',
  TELEGRAM_BOT_USERNAME: 'ArasanadTestBot',
  TELEGRAM_BOT_TOKEN: '',
  ADMIN_TELEGRAM_USERNAMES: '',
  MEDIA_STORAGE: 'mock',
  TELEGRAM_NOTIFICATIONS: 'off',
  TELEGRAM_FILE_DELIVERY: 'off',
  ONLINE_PAYMENTS: 'off',
  DANGER_ZONE_ENABLED: 'off',
};
const ctx = { app, env, db, raw };
const admin = await seedSession(ctx, { username: 'uat_admin' });
raw.prepare("UPDATE users SET role='admin' WHERE id=?").run(admin.userId);
const customer = await seedSession(ctx, { username: 'uat_customer' });
writeFileSync('C:/Users/any/AppData/Local/Temp/arasanad-uat-tokens.json', JSON.stringify({
  admin: admin.token, customer: customer.token,
  adminUserId: admin.userId, customerUserId: customer.userId,
}), { mode: 0o600 });

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1:8787');
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value === 'string') headers.set(key, value);
    }
    const request = new Request(url, {
      method: req.method, headers,
      body: body && req.method !== 'GET' && req.method !== 'HEAD' ? body : undefined,
    });
    const response = await app.fetch(request, env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: { code: 'UAT_SERVER_ERROR' } }));
  }
}).listen(8787, '127.0.0.1', () => {
  console.log('isolated design UAT API ready on 127.0.0.1:8787');
});
