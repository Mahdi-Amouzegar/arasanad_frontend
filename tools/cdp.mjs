/**
 * کلاینت مینیمال CDP — بدون هیچ وابستگی خارجی.
 *
 * ⚠️ چرا: مسیر بستهٔ Playwright همراه محیط (`.workbuddy-ai/binaries/...`) پس از
 *    به‌روزرسانی runtime ناپدید شد و ابزارهای UAT را از کار انداخت. Node 22
 *    خودش `WebSocket` دارد، پس پروتکل CDP را مستقیم استفاده می‌کنیم: پایدارتر،
 *    بدون نصب، و بدون وابستگی به نسخهٔ Node یا پوشهٔ باینری‌ها.
 *
 * قابلیت‌ها: ناوبری، ارزیابی JS، اسکرین‌شات، فعال‌سازی Tab، شبیه‌سازی رسانه،
 * غیرفعال‌سازی JS و CPU Throttling — همان چیزی که تست‌های UAT لازم دارند.
 */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** فهرست Tabهای قابل اشتراک در یک پورت CDP. */
export async function listTargets(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(8000) });
  const all = await res.json();
  return all.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl);
}

/**
 * اتصال به یک Tab.
 * @param {number} port
 * @param {{ urlIncludes?: string, fallbackToFirst?: boolean }} options
 */
export async function connect(port, options = {}) {
  const targets = await listTargets(port);
  if (targets.length === 0) throw new Error(`no page targets on ${port}`);

  const target = options.urlIncludes
    ? targets.find((t) => t.url.includes(options.urlIncludes))
    : targets[0];
  const chosen = target ?? (options.fallbackToFirst === false ? null : targets[0]);
  if (!chosen) throw new Error(`no matching target on ${port}`);

  const ws = new WebSocket(chosen.webSocketDebuggerUrl);
  const pending = new Map();
  let nextId = 1;

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('ws open timeout')), 10000);
    ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
    ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('ws error')); }, { once: true });
  });

  const listeners = new Map();

  ws.addEventListener('message', (event) => {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    if (!msg.id) {
      /* رویدادهای CDP (مثل Page.fileChooserOpened) */
      const handlers = listeners.get(msg.method);
      if (handlers) for (const handler of [...handlers]) {
        try { handler(msg.params); } catch { /* شنونده نباید اتصال را بشکند */ }
      }
      return;
    }
    const entry = pending.get(msg.id);
    if (!entry) return;
    pending.delete(msg.id);
    if (msg.error) entry.reject(new Error(`${msg.error.message} (${msg.error.code})`));
    else entry.resolve(msg.result);
  });

  function send(method, params = {}, timeoutMs = 30000) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`cdp timeout: ${method}`));
      }, timeoutMs);
      pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (error) => { clearTimeout(timer); reject(error); },
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  /** ارزیابی JS با پشتیبانی Promise و برگرداندن مقدار خام. */
  async function evaluate(expression, { awaitPromise = true, timeoutMs = 60000 } = {}) {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise,
      returnByValue: true,
      userGesture: true,
      allowUnsafeEvalBlockedByCSP: true,
    }, timeoutMs);
    if (result.exceptionDetails) {
      const text = result.exceptionDetails.exception?.description
        ?? result.exceptionDetails.text
        ?? 'evaluate failed';
      throw new Error(text.slice(0, 300));
    }
    return result.result?.value;
  }

  async function navigate(url, { timeoutMs = 60000 } = {}) {
    await send('Page.navigate', { url }, timeoutMs);
    // انتظار برای پایان بارگذاری با Polling صریح.
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const state = await evaluate('document.readyState', { timeoutMs: 5000 }).catch(() => 'unknown');
      if (state === 'complete') return true;
      await sleep(200);
    }
    return false;
  }

  async function screenshot(filePath) {
    const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true }, 60000);
    const { writeFileSync } = await import('node:fs');
    writeFileSync(filePath, Buffer.from(data, 'base64'));
    return filePath;
  }

  /** فعال‌سازی Tab در مرورگر (معادل کلیک روی Tab). */
  async function bringToFront() {
    await send('Page.bringToFront').catch(() => {});
  }

  /**
   * انتظار تا آماده‌شدن واقعی Tab: visible + readyState کامل + ضربان رندرکننده.
   * ⚠️ صرف موفقیت اتصال CDP به معنی آماده بودن مرورگر نیست.
   */
  async function waitReady({ requireVisible = true, attempts = 30 } = {}) {
    for (let i = 0; i < attempts; i += 1) {
      const state = await evaluate(`(() => ({
        ready: document.readyState,
        visibility: document.visibilityState,
        href: location.href,
      }))()`, { timeoutMs: 5000 }).catch(() => null);
      if (state && state.ready === 'complete' && (!requireVisible || state.visibility === 'visible')) {
        const beat = await evaluate(`new Promise((resolve) => {
          const frames = [];
          const start = performance.now();
          const tick = (now) => {
            frames.push(now);
            if (frames.length >= 3) return resolve({ ok: true, spanMs: Math.round(now - start) });
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
          setTimeout(() => resolve({ ok: false, spanMs: -1 }), 2000);
        })`, { timeoutMs: 6000 }).catch(() => ({ ok: false }));
        if (beat?.ok) return { ...state, heartbeat: beat };
      }
      await sleep(250);
    }
    return null;
  }

  return {
    port,
    target: chosen,
    send,
    on(method, handler) {
      if (!listeners.has(method)) listeners.set(method, new Set());
      const set = listeners.get(method);
      set.add(handler);
      return () => set.delete(handler);
    },
    evaluate,
    navigate,
    screenshot,
    bringToFront,
    waitReady,
    async close() {
      try { ws.close(); } catch { /* بی‌اهمیت */ }
    },
  };
}

export { sleep };
