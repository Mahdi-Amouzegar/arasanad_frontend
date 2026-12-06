import { listTargets, connect } from './cdp.mjs';
for (const port of [9222, 9224]) {
  try {
    const targets = await listTargets(port);
    console.log(port, 'targets', targets.map(t => t.url.slice(0, 60)));
    const c = await connect(port, { urlIncludes: 'arasanad.ir' });
    await c.bringToFront();
    const ready = await c.waitReady();
    console.log(port, 'ready', JSON.stringify(ready));
    await c.close();
  } catch (e) { console.log(port, 'ERR', String(e).slice(0, 140)); }
}
process.exit(0);
