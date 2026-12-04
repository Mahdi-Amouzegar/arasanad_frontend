/** Phase 12.8-ط: configurable relative-date window tests. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RELATIVE_WINDOW_DAYS,
  configureRelativeTime,
  formatRelativeTime,
  relativeTimeWindowDays,
  resetRelativeTimeConfig,
} from '../src/lib/relative-time.mjs';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-11-18T12:00:00.000Z');
const exact = (value) => `EXACT:${value.toISOString().slice(0, 10)}`;

test('P128-T01: default window is ten days and relative text is Persian', () => {
  resetRelativeTimeConfig();
  assert.equal(DEFAULT_RELATIVE_WINDOW_DAYS, 10);
  assert.equal(relativeTimeWindowDays(), 10);
  assert.equal(formatRelativeTime(new Date(NOW.getTime() - 60 * 60 * 1000), { now: NOW, formatExact: exact }), '۱ ساعت پیش');
  assert.equal(formatRelativeTime(new Date(NOW.getTime() + 2 * DAY_MS), { now: NOW, formatExact: exact }), '۲ روز آینده');
  assert.equal(formatRelativeTime(new Date(NOW.getTime() - DAY_MS), { now: NOW, formatExact: exact }), 'دیروز');
});

test('P128-T02: dates outside the window fall back to the injected exact formatter', () => {
  resetRelativeTimeConfig();
  assert.equal(
    formatRelativeTime(new Date(NOW.getTime() - 11 * DAY_MS), { now: NOW, formatExact: exact }),
    'EXACT:2026-11-07',
  );
  assert.equal(
    formatRelativeTime(new Date(NOW.getTime() + 11 * DAY_MS), { now: NOW, formatExact: exact }),
    'EXACT:2026-11-29',
  );
  assert.equal(
    formatRelativeTime(new Date(NOW.getTime() + 10 * DAY_MS), { now: NOW, formatExact: exact }),
    '۱۰ روز آینده',
  );
});

test('P128-T03: caller can configure the global window at initialization', () => {
  assert.equal(configureRelativeTime({ windowDays: 2 }), 2);
  assert.equal(relativeTimeWindowDays(), 2);
  assert.equal(
    formatRelativeTime(new Date(NOW.getTime() - 3 * DAY_MS), { now: NOW, formatExact: exact }),
    'EXACT:2026-11-15',
  );
  assert.equal(
    formatRelativeTime(new Date(NOW.getTime() - 2 * DAY_MS), { now: NOW, formatExact: exact }),
    '۲ روز پیش',
  );
  resetRelativeTimeConfig();
  assert.equal(relativeTimeWindowDays(), 10);
});

test('P128-T04: per-call window override wins over the configured window', () => {
  resetRelativeTimeConfig();
  assert.equal(
    formatRelativeTime(new Date(NOW.getTime() - 2 * DAY_MS), {
      now: NOW,
      windowDays: 1,
      formatExact: exact,
    }),
    'EXACT:2026-11-16',
  );
  assert.throws(() => configureRelativeTime({ windowDays: 0 }), RangeError);
});

/* ═══════ فاز ۱۲٫۵۴ — نردبان بلندمدت (هفته، ماه، سال) ═══════ */

test('P1254-RT01: هفته و ماه و سال در پنجرهٔ بلند', () => {
  resetRelativeTimeConfig();
  const long = { now: NOW, windowDays: 3650, formatExact: exact };
  const at = (days) => new Date(NOW.getTime() - days * DAY_MS);
  const ahead = (days) => new Date(NOW.getTime() + days * DAY_MS);

  assert.equal(formatRelativeTime(at(20), long), '۳ هفته پیش');
  assert.equal(formatRelativeTime(at(45), long), '۲ ماه پیش');
  assert.equal(formatRelativeTime(at(200), long), '۷ ماه پیش');
  assert.equal(formatRelativeTime(at(800), long), '۲ سال پیش');
  assert.equal(formatRelativeTime(ahead(20), long), '۳ هفته دیگر');
  assert.equal(formatRelativeTime(ahead(400), long), '۱ سال دیگر');
});

test('P1254-RT02: آستانهٔ هفته رفتار پیشین ۱۰ روز را تغییر نمی‌دهد', () => {
  resetRelativeTimeConfig();
  assert.equal(
    formatRelativeTime(new Date(NOW.getTime() - 10 * DAY_MS), { now: NOW, formatExact: exact }),
    '۱۰ روز پیش',
  );
  assert.equal(
    formatRelativeTime(new Date(NOW.getTime() - 13 * DAY_MS), { now: NOW, windowDays: 30, formatExact: exact }),
    '۱۳ روز پیش',
  );
  assert.equal(
    formatRelativeTime(new Date(NOW.getTime() - 14 * DAY_MS), { now: NOW, windowDays: 30, formatExact: exact }),
    '۲ هفته پیش',
  );
});

test('P1254-RT03: مرزهای نیمه‌شب و تغییر ماه/سال شمسی در Tooltip دقیق', () => {
  resetRelativeTimeConfig();
  // ۳۰ ثانیه پیش از نیمه‌شب تهران (۲۰:۳۰ UTC = ۰۰:۰۰ تهران)
  const nearMidnight = new Date('2026-11-17T20:29:30.000Z');
  assert.equal(
    formatRelativeTime(nearMidnight, { now: new Date('2026-11-17T20:30:30.000Z'), formatExact: exact }),
    '۱ دقیقه پیش',
  );
  // سال شمسی تازه: ۱ فروردین
  const newYear = new Date('2027-03-20T20:31:00.000Z');
  assert.equal(
    formatRelativeTime(newYear, { now: new Date('2027-03-20T20:33:00.000Z'), formatExact: exact }),
    '۲ دقیقه پیش',
  );
});
