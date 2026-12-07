/**
 * Phase 12.66 — batch 1 content/UI fixes and evidence locks.
 *
 * Source-level guards, consistent with the rest of this repo: no bundler, no
 * jsdom, no network. Persian strings below are kept verbatim from the single
 * product copy so a typo cannot silently reintroduce the legacy text.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const LABEL = 'پنل کاربری تایپیران';
const LINK_TEXT = 'ورود به پنل';
const URL = 'https://typeiran.com/user/18673';
const LEGACY_LABEL = 'لینک تایپیران';

test('P1266-C01: the TypeIran channel uses one human-readable contract everywhere', () => {
  const config = read('src/lib/site-config.ts');
  const content = read('src/content/site.ts');
  const snapshot = read('public/site-config.json');
  const fetcher = read('scripts/fetch-site-config.mjs');

  for (const [name, source] of [['site-config', config], ['content', content], ['snapshot', snapshot], ['fetcher', fetcher]]) {
    assert.ok(source.includes(LABEL), `${name}: missing new label`);
    assert.ok(source.includes(LINK_TEXT), `${name}: missing link text`);
    assert.ok(!source.includes(LEGACY_LABEL), `${name}: legacy label remains`);
  }

  const parsed = JSON.parse(snapshot);
  const item = parsed.contact.channels.find((row) => row.key === 'typeiran');
  assert.equal(item.label, LABEL);
  assert.equal(item.value, LINK_TEXT);
  assert.equal(item.linkText, LINK_TEXT);
  assert.equal(item.href, URL);
  assert.equal(item.external, true);
  assert.equal(item.value, LINK_TEXT, 'raw URL must not be the displayed value');
  assert.ok(!item.label.includes('typeiran.com'), 'raw URL must not be the label');
  assert.equal(item.href, URL, 'raw URL must only live in href');

  assert.match(config, /linkText\?: string/);
  assert.match(config, /item\?\.linkText === 'string'/);
  assert.match(fetcher, /asText\(item\.linkText\)/);
});

test('P1266-C02: only the link text is clickable, with safe external attributes', () => {
  const footer = read('src/components/public/SiteFooter.tsx');
  const contact = read('src/components/public/ContactContent.tsx');
  const css = read('src/styles/public.css');

  assert.match(footer, /if \(channel\.linkText\)/);
  assert.match(footer, /rel: 'noopener noreferrer'/);
  assert.match(footer, /target: '_blank'/);
  assert.match(footer, /\{channel\.linkText\}/);
  assert.match(footer, /public-footer__channel/);
  assert.match(footer, /channel\.label !== channel\.value/, 'older duplicate-text guard must stay');

  assert.match(contact, /if \(channel\.linkText\)/);
  assert.match(contact, /channel-card__value--link/);
  assert.match(contact, /rel: 'noopener noreferrer'/);
  assert.doesNotMatch(
    contact.slice(contact.indexOf('if (channel.linkText)'), contact.indexOf('return (')),
    /href=\{channel\.href\}/,
  );

  assert.match(css, /\.public-footer__channel \{/);
  assert.match(css, /\.channel-card__value--link \{/);
  assert.match(css, /direction: rtl;/);
});

test('P1266-C03: file size appears exactly once in the attached-files row', () => {
  const detail = read('src/components/projects/ProjectDetail.tsx');
  const badge = read('src/components/files/UploaderBadge.tsx');
  const start = detail.indexOf('initialFiles.map((file)');
  assert.ok(start > 0, 'attached-files list not found');
  const block = detail.slice(start, detail.indexOf('<FileActions', start));

  assert.ok(!block.includes('formatBytesFa(file.sizeBytes)'), 'duplicate size is still rendered');
  assert.match(block, /<CopyableCode value=\{file\.fileCode\}/, 'file code was removed');
  assert.match(block, /<RelativeTime value=\{file\.createdAt\}/, 'upload date was removed');
  assert.match(block, /<UploaderBadge/, 'uploader badge was removed');
  assert.match(block, /sizeBytes=\{file\.sizeBytes\}/, 'size is no longer passed to the badge');
  assert.match(badge, /fm-uploader__size/, 'badge must still render the size');
  assert.match(badge, /fm-uploader__name/, 'uploader name must stay');
});

test('P1266-C04: responsive rate sheet keeps the desktop matrix and a safe mobile list', () => {
  const matrix = read('src/components/public/PricingMatrix.tsx');
  const css = read('src/styles/public.css');

  assert.match(matrix, /pricing-matrix__table/);
  assert.match(matrix, /pricing-matrix__mobile/);
  assert.match(matrix, /aria-pressed=\{language\.id === selectedLanguage\.id\}/);
  assert.match(css, /\.pricing-matrix__list li > span[\s\S]*min-width: 0[\s\S]*overflow-wrap: anywhere/);
  assert.match(css, /\.pricing-matrix__list li > strong[\s\S]*white-space: nowrap/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*\.pricing-matrix__table[\s\S]*display: none/);
});

test('P1266-C05: already-implemented features are locked against accidental rebuild', () => {
  const glossary = read('src/components/finance/FinanceGlossary.tsx');
  const terms = (glossary.match(/^    key: '/gm) ?? []).length;
  assert.ok(terms >= 19, `glossary has only ${terms} terms`);
  for (const field of ['simple:', 'where:', 'how:', 'example:']) {
    assert.ok(glossary.includes(field), `glossary is missing ${field}`);
  }

  const analytics = read('src/components/finance/FinanceAnalytics.tsx');
  assert.match(analytics, /rpt-year-breakdown/);
  assert.match(analytics, /yearOptions/);
  assert.match(analytics, /customerIds/);

  const currency = read('src/components/admin/CurrencySettingsPanel.tsx');
  assert.match(currency, /تاریخچه/);

  const presets = read('src/components/admin/AdminCatalog.tsx');
  assert.ok(presets.includes('design-presets') || presets.includes('designPreset'),
    'preset management must stay available');
});
