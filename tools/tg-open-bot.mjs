import { connect, sleep } from './cdp.mjs';
const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
await c.navigate('https://web.telegram.org/k/#@ArasanadBot');
await sleep(4000);
const info = await c.evaluate(`(() => {
  const t = (document.body && document.body.innerText) || '';
  const bubbles = [...document.querySelectorAll('.bubble .message, .bubble-content, .message')]
    .map((e) => (e.innerText || '').trim().slice(0, 90)).filter(Boolean);
  return {
    url: location.href,
    hasBotTitle: /Arasanad|آراسند/i.test(t),
    chatOpened: Boolean(document.querySelector('.bubbles, .chat-container')),
    lastMessages: bubbles.slice(-6),
    buttons: [...document.querySelectorAll('.reply-markup-button, .btn-primary, button')]
      .map((b) => (b.innerText || '').trim()).filter((x) => x && x.length < 40).slice(0, 12),
    snippet: t.slice(0, 260),
  };
})()`);
console.log(JSON.stringify(info, null, 1));
await c.close();
process.exit(0);
