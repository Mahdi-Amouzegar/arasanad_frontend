/**
 * Phase 12.66 — batch 3: the Telegram "توضیحات تکمیلی سفارش" stage must use
 * exactly the same field, limits and normalisation as the site order form.
 *
 * Source-level guards, consistent with the rest of this repo: no bundler, no
 * jsdom, no network. These lock the cross-repo contract so a future change
 * cannot silently create a parallel field or a second order-creation path.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FRONTEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BACKEND = path.resolve(FRONTEND, '..', 'arasanad_backend');
const readFrontend = (rel) => readFileSync(path.join(FRONTEND, rel), 'utf8');
const readBackend = (rel) => readFileSync(path.join(BACKEND, rel), 'utf8');

const form = () => readFrontend('src/components/projects/ProjectNewForm.tsx');
const api = () => readBackend('src/routes/projects.ts');
const bot = () => readBackend('src/lib/telegram-bot.ts');
const contract = () => readBackend('src/lib/telegram-order.ts');
const time = () => readBackend('src/lib/time.ts');

test('P1266-F01: site form and API use the single description field with max 2000', () => {
  const formSource = form();
  const apiSource = api();
  assert.match(formSource, /description:\s*description\.trim\(\)/,
    'form must send the trimmed description');
  assert.match(formSource, /label="توضیحات"/, 'form must expose the notes field');
  assert.match(apiSource, /optionalString\(body, 'description', \{ max: 2000, label: 'توضیحات' \}\)/);
  assert.match(apiSource, /description:\s*string \| null/, 'creation input accepts null');
});

test('P1266-F02: the Telegram flow reuses the same field and never invents a new one', () => {
  const contractSource = contract();
  const botSource = bot();
  assert.match(contractSource, /export const ORDER_DESCRIPTION_MAX = 2000;/);
  assert.match(contractSource, /ORDER_NAME_MIN = 3;/);
  assert.match(contractSource, /ORDER_NAME_MAX = 120;/);
  assert.match(contractSource, /draft\.description\?\.trim\(\)/,
    'summary must read the shared draft field');
  assert.match(botSource, /description: data\.description\?\.trim\(\) \? data\.description\.trim\(\) : null,/);
  assert.ok(!/orderNotes|telegramNotes|botNotes|descriptionText:/.test(botSource),
    'no parallel notes field is allowed in the bot');
  assert.match(botSource, /specialRequirements: null,/,
    'the real site field is passed through the shared creation path');
  // exactly one order-creation entry point
  const createCalls = botSource.match(/createProjectWithSideEffects\(/g) ?? [];
  assert.equal(createCalls.length, 1, 'exactly one order-creation call, no parallel path');
});

test('P1266-F03: catalog comes from live Backend sources, not static bot lists', () => {
  const botSource = bot();
  const contractSource = contract();
  assert.ok(!botSource.includes('PROJECT_LANGUAGES'), 'static language list removed from the bot');
  assert.match(contractSource, /listActiveServiceTypes\(db\)/);
  assert.match(contractSource, /listPricingLanguages\(db\)/);
  assert.match(contractSource, /getOutputFormatConfig\(db\)/);
  assert.match(botSource, /findStaleSelections\(catalog, data\)/,
    'stale selections are revalidated before writing an order');
});

test('P1266-F04: time display is Asia/Tehran only and never rewrites stored UTC', () => {
  const contractSource = contract();
  const timeSource = time();
  assert.match(timeSource, /BUSINESS_TIME_ZONE = 'Asia\/Tehran'/);
  assert.match(timeSource, /UTC ISO-8601/);
  assert.match(contractSource, /formatTehranDateTime/);
  assert.match(contractSource, /formatDeliveryDuration/);
  assert.ok(!/setHours|setTimezoneOffset|toLocaleString\('fa-IR'.*timeZone:\s*'UTC'/.test(contractSource));
});

test('P1266-F05: /start preserves drafts and duplicate files get an explicit message', () => {
  const botSource = bot();
  assert.match(botSource, /classifyBotState\(state\) === 'draft'/);
  assert.match(botSource, /classifyBotState\(state\) === 'sensitive'/);
  assert.match(botSource, /قبلاً دریافت/);
  assert.match(botSource, /تکمیل Retry/);
  assert.match(botSource, /status <> 'deleted'/, 'retry reuses the already-stored file');
});

test('P1266-F06: four logical sections and the independent optional notes stage', () => {
  const botSource = bot();
  const contractSource = contract();
  assert.match(contractSource, /ORDER_STEPS = \['spec', 'delivery', 'details', 'review'\]/);
  for (const state of ['order_spec', 'order_delivery', 'order_name', 'order_notes', 'order_review']) {
    assert.ok(botSource.includes(state), `missing state ${state}`);
  }
  for (const action of ['notes:edit', 'notes:skip', 'notes:next', 'notes:back',
    'spec:next', 'delivery:next', 'name:next', 'review:edit:notes']) {
    assert.ok(botSource.includes(action), `missing action ${action}`);
  }
  assert.match(botSource, /توضیحات تکمیلی سفارش/);
  assert.match(botSource, /بدون توضیحات/);
});
