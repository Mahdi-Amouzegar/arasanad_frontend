import { openSession, PORTS } from './uat-session.mjs';
for (const [role, port] of Object.entries(PORTS)) {
  try {
    const s = await openSession(port, { urlIncludes: 'arasanad.ir', createIfMissing: 'https://arasanad.ir/panel/' });
    console.log(role, JSON.stringify(s.diagnostics));
    await s.detach();
  } catch (e) { console.log(role, 'ERR', String(e).slice(0, 160)); }
}
process.exit(0);
