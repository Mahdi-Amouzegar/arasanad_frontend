import { connect, sleep } from './cdp.mjs';
const c = await connect(9224, { urlIncludes: 'web.telegram.org' });
await c.bringToFront();
for (let i = 0; i < 30; i += 1) {
  const has = await c.evaluate('Boolean(document.body && document.body.innerText.length > 50)').catch(() => false);
  if (has) break;
  await sleep(500);
}
const info = await c.evaluate(`(() => {
  const t = (document.body && document.body.innerText) || '';
  const items = [...document.querySelectorAll('.chat-list .chat-item, .ListItem, .chatlist-chat')];
  return {
    url: location.href,
    ready: document.readyState,
    loggedIn: !/Log in to Telegram|ورود به تلگرام/i.test(t),
    hasBot: /Arasanad|آراسند/i.test(t),
    chats: items.slice(0, 10).map((e) => (e.innerText || '').replace(/\\n/g, ' | ').slice(0, 60)),
    snippet: t.slice(0, 300),
  };
})()`);
console.log(JSON.stringify(info, null, 1));
await c.close();
process.exit(0);
