import { connect, sleep } from './cdp.mjs';
const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
await c.navigate('https://web.telegram.org/k/#@ArasanadBot');
await sleep(4500);
const clicked = await c.evaluate(`(async () => {
  const nodes = [...document.querySelectorAll('.ListItem, .row, .search-result, a')];
  const target = nodes.find((n) => (n.innerText || '').includes('@ArasanadBot'));
  if (!target) return { ok: false, count: nodes.length };
  target.click();
  await new Promise((r) => setTimeout(r, 3000));
  return { ok: true, url: location.href };
})()`);
await sleep(1500);
const info = await c.evaluate(`(() => {
  const t = (document.body && document.body.innerText) || '';
  const bubbles = [...document.querySelectorAll('.bubble')]
    .map((e) => (e.innerText || '').trim().slice(0, 120)).filter(Boolean);
  return {
    clicked: true,
    url: location.href,
    bubbles: bubbles.slice(-8),
    replyButtons: [...document.querySelectorAll('.reply-markup-row .reply-markup-button')]
      .map((b) => (b.innerText || '').trim()).slice(0, 10),
    composer: Boolean(document.querySelector('.input-message-input, #editable-message-text')),
    snippet: t.slice(0, 300),
  };
})()`);
console.log(JSON.stringify({ clicked, info }, null, 1));
await c.close();
process.exit(0);
