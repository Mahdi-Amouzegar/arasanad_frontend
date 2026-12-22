/**
 * وضعیت اتصال اینترنت — هسته‌ی بدون وابستگی کتابخانه.
 *
 * الگو برداشته‌شده از `js/net.js` پروژه‌ی «راه فردا»، با این تفاوت‌ها:
 *   ۱. `navigator.onLine` فقط یک نشانه‌ی اولیه است، نه حقیقت نهایی؛
 *      وضعیت قطعی فقط پس از پروب واقعی اعلام می‌شود.
 *   ۲. پروب به‌جای یک نشانی ثابت، فهرستی از نشانی‌ها را به‌ترتیب می‌آزماید.
 *   ۳. نتیجه‌ی هر درخواست موفق/ناموفق برنامه با `noteRequestOutcome`
 *      وارد همین انبار می‌شود؛ بنابراین هیچ بخشی جداگانه شبکه را چک نمی‌کند.
 *   ۴. حالت `checking` برای نمایش اسپینر، از وضعیت `online/offline` جداست.
 *   ۵. `subscribe` با `useSyncExternalStore` سازگار است؛ رویداد سفارشی موجود
 *      در پروژه‌ی مرجع حذف شد چون همان کار را انجام می‌داد.
 */

import { getConnectivityConfig } from './config.mjs';
import { createStore } from './store.mjs';

export const NETWORK_STATUS = Object.freeze({
  UNKNOWN: 'unknown',
  ONLINE: 'online',
  OFFLINE: 'offline',
});

const INITIAL_STATE = Object.freeze({
  /** @type {'unknown'|'online'|'offline'} */
  status: 'unknown',
  /** @type {boolean|null} */
  online: null,
  /** آیا پروب‌ای هم‌اکنون در جریان است؟ */
  checking: false,
  /** منبع آخرین تغییر: init | browser-event | probe | request */
  source: 'init',
  reason: null,
  lastChangeAt: null,
  lastCheckedAt: null,
  latencyMs: null,
  effectiveType: null,
  downlink: null,
  rtt: null,
  /** فاز ۱۲٫۴۴: شمار شکست‌های پیاپی درخواست‌ها (پیش از صدور حکم آفلاین). */
  consecutiveFailures: 0,
});

/** به‌روزرسانی پرتکرار درخواست‌ها نباید هر بار رندر تازه‌ای بسازد. */
const REQUEST_NOTE_THROTTLE_MS = 5000;

export const networkStore = createStore(INITIAL_STATE);
export const getNetworkSnapshot = networkStore.getSnapshot;
export const subscribeNetwork = networkStore.subscribe;

/**
 * Batch 12 / B12-02.03 — عکس ثابت SSR برای `useSyncExternalStore`.
 * ⚠️ آرگومان سوم (`getServerSnapshot`) نباید گتر زندهٔ انبار باشد: بوتاسترپ
 *    سراسری در `useEffect` انبار را حین Hydration تغییر می‌دهد و ری‌اکت با خواندن
 *    دوبارهٔ عکس «سرور» مقدار متفاوتی می‌گیرد ⇒ Minified React error #418.
 *    این شیء منجمد همان وضعیت اولیه‌ای است که SSR رندر کرده، پس نخستین رندر
 *    کلاینت همیشه با HTML استاتیک مطابقت دارد.
 */
export const NETWORK_SSR_SNAPSHOT = INITIAL_STATE;

let started = false;
let lastProbeAt = 0;
let monitorTimer = null;
let listenersAttached = false;
let handlers = null;
let connectionListenerTarget = null;

/**
 * فاز ۱۲٫۴۴ — گاردهای هم‌زمانی:
 *  - `activeProbe`: تنها یک پروب در هر لحظه اجرا می‌شود (single-flight).
 *  - `verdictEpoch`: هر حکم تازه این شمارنده را جلو می‌برد؛ نتیجهٔ پروبی که
 *    پیش از حکم تازه‌تری شروع شده باشد دور ریخته می‌شود (stale guard).
 *  - `consecutiveFailures`: شکست پیاپی درخواست‌ها پیش از اعلام آفلاین.
 *  - `confirmProbeTimer`: نخستین شکست، یک پروب تأییدی سریع برنامه‌ریزی می‌کند.
 */
let activeProbe = null;
let verdictEpoch = 0;
let consecutiveFailures = 0;
let confirmProbeTimer = null;

function currentFetch() {
  return getConnectivityConfig().fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : null);
}

function currentWindow() {
  return getConnectivityConfig().windowImpl ?? (typeof window !== 'undefined' ? window : null);
}

function currentNavigator() {
  return getConnectivityConfig().navigatorImpl ?? (typeof navigator !== 'undefined' ? navigator : null);
}

function currentConnection() {
  const cfg = getConnectivityConfig();
  const nav = currentNavigator();
  return (
    cfg.connectionImpl ??
    nav?.connection ??
    nav?.mozConnection ??
    nav?.webkitConnection ??
    null
  );
}

/** خواندن Network Information API در مرورگر‌های پشتیبانی‌کننده. */
function readNetworkInfo() {
  const conn = currentConnection();
  if (!conn) return getNetworkSnapshot();
  return networkStore.setState({
    effectiveType: typeof conn.effectiveType === 'string' ? conn.effectiveType : null,
    downlink: Number.isFinite(conn.downlink) ? conn.downlink : null,
    rtt: Number.isFinite(conn.rtt) ? conn.rtt : null,
  });
}

/** @param {string | { url: string, method?: string, validate?: Function }} source */
function normalizeProbe(source) {
  if (typeof source === 'string') return { url: source, method: 'HEAD', validate: null };
  return {
    url: source.url,
    method: source.method ?? 'HEAD',
    validate: typeof source.validate === 'function' ? source.validate : null,
  };
}

/**
 * ثبت حکم شبکه. تنها جایی است که وضعیت `online/offline` تغییر می‌کند.
 * هر حکم، `verdictEpoch` را جلو می‌برد تا نتایج کهنه کنار گذاشته شوند.
 */
function applyVerdict(online, meta = {}) {
  const prev = networkStore.getSnapshot();
  const status = online ? 'online' : 'offline';
  const changed = prev.status !== status;
  const now = Date.now();
  verdictEpoch += 1;
  if (online) consecutiveFailures = 0;
  return networkStore.setState({
    status,
    online,
    checking: false,
    source: meta.source ?? 'probe',
    reason: online ? null : (meta.reason ?? null),
    lastCheckedAt: now,
    lastChangeAt: changed ? now : prev.lastChangeAt,
    latencyMs: typeof meta.latencyMs === 'number' ? meta.latencyMs : prev.latencyMs,
    consecutiveFailures: online ? 0 : prev.consecutiveFailures,
  });
}

/**
 * فاز ۱۲٫۴۴: نخستین شکست درخواست، حکم نهایی نیست.
 * یک پروب تأییدی سریع اجرا می‌شود؛ اگر شبکه واقعاً قطع باشد همان پروب
 * (که چند نشانی را می‌آزماید) حکم آفلاین می‌دهد و اگر فقط API در دسترس
 * نباشد، وضعیت «آنلاین» می‌ماند.
 */
function scheduleConfirmProbe() {
  if (confirmProbeTimer) return;
  // پروب تأییدی بخشی از چرخه‌ی پایشگر است؛ بدون پایشگر فعال اجرا نمی‌شود.
  if (!started) return;
  const cfg = getConnectivityConfig();
  confirmProbeTimer = setTimeout(() => {
    confirmProbeTimer = null;
    void probeConnection({ force: true, timeoutMs: cfg.offlineProbeTimeoutMs });
  }, 0);
  if (confirmProbeTimer && typeof confirmProbeTimer.unref === 'function') {
    confirmProbeTimer.unref();
  }
}

/**
 * پروب واقعی دسترسی به اینترنت.
 *
 * هر پاسخ HTTP — حتی ۴۰۴، ۴۰۵ یا ۵xx — یعنی مسیر شبکه برقرار است؛
 * فقط خطای شبکه یا اتمام مهلت به معنای آفلاین‌بودن است.
 * `validate` اختیاری جلوی پاسخ جعلی captive portal را می‌گیرد.
 *
 * @param {{ force?: boolean, timeoutMs?: number }} [options]
 * @returns {Promise<boolean>}
 */
export function probeConnection({ force = false, timeoutMs } = {}) {
  // single-flight: پروب هم‌زمان دوم ساخته نمی‌شود؛ فراخوان بعدی همان نتیجه را می‌گیرد.
  if (activeProbe) return activeProbe;

  const cfg = getConnectivityConfig();
  const offlineNow = networkStore.getSnapshot().status === 'offline';
  const now = Date.now();
  const minInterval = offlineNow ? cfg.offlineProbeMinIntervalMs : cfg.probeMinIntervalMs;
  if (!force && lastProbeAt > 0 && now - lastProbeAt < minInterval) {
    return Promise.resolve(isOnline());
  }
  lastProbeAt = now;

  const run = runProbe({ cfg, timeoutMs, startEpoch: verdictEpoch });
  activeProbe = run;
  return run.finally(() => {
    if (activeProbe === run) activeProbe = null;
  });
}

async function runProbe({ cfg, timeoutMs, startEpoch }) {
  networkStore.setState({ checking: true, source: 'probe' });

  const fetchImpl = currentFetch();
  if (!fetchImpl) {
    networkStore.setState({ checking: false });
    return isOnline();
  }

  const offlineNow = networkStore.getSnapshot().status === 'offline';
  const limit = timeoutMs ?? (offlineNow ? cfg.offlineProbeTimeoutMs : cfg.probeTimeoutMs);
  let reason = 'probe-failed';

  for (const raw of cfg.probeUrls) {
    const probe = normalizeProbe(raw);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limit);
    const startedAt = Date.now();
    try {
      const response = await fetchImpl(probe.url, {
        method: probe.method,
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!response) continue;

      if (probe.validate) {
        let text = '';
        try {
          const clone = typeof response.clone === 'function' ? response.clone() : response;
          text = await clone.text();
        } catch {
          text = '';
        }
        if (probe.validate(response, text) === false) {
          reason = 'captive-portal';
          continue;
        }
      }

      readNetworkInfo();
      // نتیجهٔ کهنه: در این فاصله حکم تازه‌تری (درخواست یا رویداد مرورگر) ثبت شده است.
      if (verdictEpoch !== startEpoch) return isOnline();
      return applyVerdict(true, { source: 'probe', latencyMs: Date.now() - startedAt }).online;
    } catch {
      clearTimeout(timer);
      reason = 'probe-failed';
    }
  }

  readNetworkInfo();
  if (verdictEpoch !== startEpoch) return isOnline();
  return applyVerdict(false, { source: 'probe', reason }).online;
}

/**
 * آیا اینترنت در دسترس است؟
 * در حالت `unknown` خوش‌بینانه `true` برمی‌گرداند تا رندر اولیه قفل نشود.
 */
export function isOnline() {
  return networkStore.getSnapshot().online !== false;
}

/** @returns {'unknown'|'online'|'offline'} */
export function getNetworkStatus() {
  return networkStore.getSnapshot().status;
}

/**
 * اعلام نتیجه‌ی یک درخواست واقعی برنامه به انبار شبکه.
 *
 * ⚠️ این تابع جایگزین تست‌های پراکنده است: لایه‌ی API و هر فرستنده‌ی
 *    فایل/پیام فقط نتیجه را گزارش می‌دهند و خودشان `fetch` جداگانه‌ای
 *    برای «چک‌کردن اینترنت» انجام نمی‌دهند.
 *
 * فاز ۱۲٫۴۴:
 *   - پاسخ HTTP هر وضعیتی (`2xx/4xx/5xx`) یعنی شبکه در دسترس است؛ فقط
 *     خطای شبکه/مهلت گزارش می‌شود.
 *   - درخواست لغوشده (`transient: true`) هیچ اطلاعاتی درباره‌ی شبکه ندارد
 *     و شمرده نمی‌شود.
 *   - یک شکست تنها، وضعیت را عوض نمی‌کند؛ پس از آستانه‌ی شکست پیاپی
 *     (`requestFailureThreshold`) حکم آفلاین صادر می‌شود.
 *
 * @param {{ ok: boolean, latencyMs?: number|null, reason?: string|null, transient?: boolean }} outcome
 */
export function noteRequestOutcome({ ok, latencyMs = null, reason = null, transient = false } = {}) {
  const prev = networkStore.getSnapshot();
  const now = Date.now();

  if (ok) {
    consecutiveFailures = 0;
    if (prev.status === 'online' && now - (prev.lastCheckedAt ?? 0) < REQUEST_NOTE_THROTTLE_MS) {
      return prev.consecutiveFailures === 0
        ? prev
        : networkStore.setState({ consecutiveFailures: 0 });
    }
    return applyVerdict(true, { source: 'request', latencyMs, reason: null });
  }

  // لغو درخواست (بستن تب، تغییر مسیر، مهلت خودکار) دلیل قطعی شبکه نیست.
  if (transient) return prev;

  consecutiveFailures += 1;
  const threshold = Math.max(1, Number(getConnectivityConfig().requestFailureThreshold ?? 1));

  if (prev.status === 'offline') {
    return networkStore.setState({ consecutiveFailures });
  }

  if (consecutiveFailures >= threshold) {
    return applyVerdict(false, { source: 'request', reason: reason ?? 'request-failed' });
  }

  // شکست نخست: حکم صادر نمی‌شود، فقط یک پروب تأییدی سریع اجرا می‌شود.
  scheduleConfirmProbe();
  return networkStore.setState({ consecutiveFailures });
}

/**
 * انتظار تا آنلاین‌شدن. برای صف‌ها، تلاش دوباره و ارسال فایل مناسب است.
 * @param {{ timeoutMs?: number, signal?: AbortSignal }} [options]
 * @returns {Promise<boolean>}
 */
export function waitForOnline({ timeoutMs = 5000, signal } = {}) {
  return new Promise((resolve) => {
    if (getNetworkSnapshot().status === 'online') {
      resolve(true);
      return;
    }

    let settled = false;
    let timer = null;
    let unsubscribe = () => {};

    const onAbort = () => finish(false);
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribe();
      signal?.removeEventListener?.('abort', onAbort);
      resolve(value);
    };

    unsubscribe = subscribeNetwork((snapshot) => {
      if (snapshot.status === 'online') finish(true);
    });
    timer = setTimeout(() => finish(false), Math.max(0, timeoutMs));
    signal?.addEventListener?.('abort', onAbort, { once: true });
    if (signal?.aborted) finish(false);

    // حکم تازه از ابزار خود کتابخانه، نه یک بررسی مستقل و تکراری
    void probeConnection({ force: true });
  });
}

/** شروع پایشگر سراسری. idempotent است؛ چندبار صدا‌زدن مشکلی ندارد. */
export function startNetworkMonitor() {
  if (started) return getNetworkSnapshot();
  started = true;

  const win = currentWindow();
  const nav = currentNavigator();
  const initial = nav && typeof nav.onLine === 'boolean' ? nav.onLine : null;

  networkStore.setState({
    status: initial === null ? 'unknown' : initial ? 'online' : 'offline',
    online: initial,
    source: 'init',
    lastChangeAt: Date.now(),
  });
  readNetworkInfo();

  handlers = {
    online: () => {
      networkStore.setState({ checking: true, source: 'browser-event' });
      void probeConnection({ force: true });
    },
    offline: () => applyVerdict(false, { source: 'browser-event', reason: 'offline-event' }),
    change: () => readNetworkInfo(),
  };

  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('online', handlers.online);
    win.addEventListener('offline', handlers.offline);
    listenersAttached = true;
  }

  const conn = currentConnection();
  if (conn && typeof conn.addEventListener === 'function') {
    try {
      conn.addEventListener('change', handlers.change);
      connectionListenerTarget = conn;
    } catch {
      connectionListenerTarget = null;
    }
  }

  void probeConnection({ force: true }).finally(() => scheduleMonitorProbe());

  return getNetworkSnapshot();
}

/**
 * پایشگر دوره‌ای با دوره‌ی متغیر: در حالت آفلاین سریع‌تر پروب می‌کند تا
 * بازگشت شبکه زودتر دیده شود؛ در حالت آنلاین از دوره‌ی آرام استفاده می‌کند.
 */
function scheduleMonitorProbe() {
  if (!started) return;
  const cfg = getConnectivityConfig();
  const offlineNow = networkStore.getSnapshot().status === 'offline';
  const delay = offlineNow ? cfg.offlineMonitorIntervalMs : cfg.monitorIntervalMs;
  monitorTimer = setTimeout(async () => {
    monitorTimer = null;
    if (!started) return;
    await probeConnection({ force: false });
    scheduleMonitorProbe();
  }, delay);
  if (monitorTimer && typeof monitorTimer.unref === 'function') monitorTimer.unref();
}

/** توقف پایشگر و آزاد‌سازی listenerها و تایمر‌ها. */
export function stopNetworkMonitor() {
  if (!started) return;
  started = false;

  const win = currentWindow();
  if (listenersAttached && win?.removeEventListener && handlers) {
    win.removeEventListener('online', handlers.online);
    win.removeEventListener('offline', handlers.offline);
  }
  if (connectionListenerTarget?.removeEventListener && handlers) {
    try {
      connectionListenerTarget.removeEventListener('change', handlers.change);
    } catch {
      /* محیط فاقد API */
    }
  }
  connectionListenerTarget = null;
  listenersAttached = false;
  handlers = null;

  if (monitorTimer) clearTimeout(monitorTimer);
  monitorTimer = null;
}

/** بازنشانی کامل — فقط برای تست‌ها. */
export function resetNetworkForTests() {
  stopNetworkMonitor();
  if (confirmProbeTimer) clearTimeout(confirmProbeTimer);
  confirmProbeTimer = null;
  activeProbe = null;
  lastProbeAt = 0;
  consecutiveFailures = 0;
  verdictEpoch = 0;
  networkStore.reset(INITIAL_STATE);
}
