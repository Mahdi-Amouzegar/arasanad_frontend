/**
 * Phase 12.37 — structural checks for Pricing UI persistence, the single
 * public site/contact source, and admin notification access.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8');

test('P1237-F01: Pricing forms and drafts stay available after a successful save', () => {
  const component = read('src/components/admin/PricingSettings.tsx');
  assert.match(component, /const pricesRef = useRef\(prices\)/);
  assert.match(component, /setPrices\(preserveDrafts \? \{ \.\.\.initial, \.\.\.pricesRef\.current \} : initial\)/);
  assert.match(component, /await reload\(true\)/);
  const start = component.indexOf('async function submitChanges');
  const end = component.indexOf('async function toggleType');
  assert.ok(start >= 0 && end > start, 'save handler not found');
  const saveBlock = component.slice(start, end);
  assert.doesNotMatch(saveBlock, /setTab\('history'\)/);
  assert.match(component, /<form className="adm-form-inline" onSubmit=\{\(event\) => void addType\(event\)\}>/);
  assert.match(component, /<form className="adm-form-inline" onSubmit=\{\(event\) => void addLanguage\(event\)\}>/);
});

test('P1237-F02: add-type and add-language inputs have compact flex sizing', () => {
  const css = read('src/styles/admin.css');
  assert.match(css, /\.adm-form-inline > input,[\r\n]+\.adm-form-inline > \.field \{[\r\n]+  flex: 1 1 220px;/);
  assert.match(css, /\.adm-form-inline > \.field input \{[\r\n]+  flex: 0 0 auto;/);
});

test('P1237-F03: public consumers read the one DB-backed contact source', () => {
  const footer = read('src/components/public/SiteFooter.tsx');
  const contact = read('src/components/public/ContactContent.tsx');
  const sidebar = read('src/components/public/SiteSidebar.tsx');
  const admin = read('src/components/admin/AdminPanels.tsx');
  for (const source of [footer, contact, sidebar]) {
    assert.match(source, /useSiteContact\(\)/);
  }
  assert.doesNotMatch(footer, /CHANNELS/);
  assert.doesNotMatch(contact, /CHANNELS/);
  assert.doesNotMatch(sidebar, /BRAND\.hours/);
  assert.match(admin, /'site\.telegramHandle':/);
  assert.match(admin, /'site\.baleHandle':/);
  assert.match(admin, /'site\.typeiranUrl':/);

  const snapshot = JSON.parse(read('public/site-config.json'));
  const channel = (key) => snapshot.contact.channels.find((item) => item.key === key);
  assert.equal(channel('telegram').href, 'https://t.me/mehdi_amouz');
  assert.equal(channel('bale').href, 'https://ble.ir/mehdi_amouz');
  assert.equal(channel('phone').href, 'tel:+989364272899');
  assert.equal(channel('email').href, 'mailto:mhdamouz@gmail.com');
  assert.equal(channel('typeiran').href, 'https://typeiran.com/user/18673');
});

test('P1237-F04: the build-time snapshot preserves the public contact block', () => {
  const script = read('scripts/fetch-site-config.mjs');
  assert.match(script, /normalizeContact\(data\.contact\)/);
  assert.match(script, /contact: DEFAULT_CONTACT/);
});

test('P1237-F05: admin drawer reaches notifications and channel settings', () => {
  const nav = read('src/lib/navigation.ts');
  const pages = read('src/lib/panel-pages.ts');
  const panel = read('src/app/panel/[[...slug]]/page.tsx');
  const notifications = read('src/components/chat/PanelNotifications.tsx');
  const zwnj = String.fromCharCode(8204);
  assert.ok(nav.includes(`href: '/panel/notifications', label: 'اعلان${zwnj}ها', icon: 'navigation.notifications'`));
  assert.ok(pages.includes(`'/panel/notifications': { title: 'اعلان${zwnj}ها', phase: 12.37`));
  assert.match(panel, /<PanelNotifications \/>/);
  assert.match(notifications, /<NotificationSettingsPanel \/>/);
});

test('P1237-F06: order forms use the type-language catalog, not legacy price fields', () => {
  const form = read('src/components/projects/ProjectNewForm.tsx');
  const tizpa = read('src/components/tizpa/TizpaLauncher.tsx');
  const publicPricing = read('src/app/pricing/page.tsx');
  const catalogAdmin = read('src/components/admin/PublicCatalogAdmin.tsx');
  assert.match(form, /getPricingCatalog\(/);
  assert.match(form, /languageId: language/);
  assert.match(tizpa, /getPricingCatalog\(/);
  assert.match(tizpa, /languageId: language/);
  assert.doesNotMatch(publicPricing, /<PricingAdminPanel \/>/);
  assert.doesNotMatch(catalogAdmin, /<AdminPricingEditor/);
});
