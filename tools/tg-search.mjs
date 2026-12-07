import { connect, sleep } from './cdp.mjs';
const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
await sleep(500);
const opened = await c.evaluate(`(async () => {
  const input = document.querySelector('#telegram-search-input, .input-search input, input[type="text"]');
  if (!input) return { ok: false, reason: 'no-input' };
  input.focus();
  input.click();
  await new Promise((r) => setTimeout(r, 400));
  input.value = 'Arasanad';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 2500));
  const rows = [...document.querySelectorAll('.search-super .ListItem, .search-results .ListItem, .chat-item')]
    .map((e) => (e.innerText || '').replace(/\\n/g, ' | ').slice(0, 70)).slice(0, 8);
  return { ok: true, rows };
})()`);
console.log(JSON.stringify(opened, null, 1));
await c.close();
process.exit(0);
