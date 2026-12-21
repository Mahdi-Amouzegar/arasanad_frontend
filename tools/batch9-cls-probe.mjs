/**
 * Batch 9 — متمرکز: منابع Layout Shift در /pricing/ و /admin/ (768px).
 * مشخص می‌کند کدام عنصر هنگام بارگذاری جابه‌جایی ایجاد می‌کند.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
const BASE = 'http://localhost:3000';
const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff','.txt':'text/plain','.xml':'application/xml','.webmanifest':'application/manifest+json' };
const server = createServer((req,res)=>{const p=decodeURIComponent(new URL(req.url,BASE).pathname);let f=path.join(OUT,p);if(p.endsWith('/'))f=path.join(f,'index.html');if(!existsSync(f)&&existsSync(`${f}.html`))f=`${f}.html`;if(existsSync(f)&&statSync(f).isDirectory())f=path.join(f,'index.html');if(!existsSync(f)){res.statusCode=404;res.end('nf');return;}res.setHeader('content-type',MIME[path.extname(f)]??'application/octet-stream');res.end(readFileSync(f));});
await new Promise((r)=>server.listen(3000,'127.0.0.1',r));

async function client(wsUrl){const ws=new WebSocket(wsUrl);await new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('ws timeout')),8000);ws.addEventListener('open',()=>{clearTimeout(t);res();},{once:true});ws.addEventListener('error',()=>{clearTimeout(t);rej(new Error('ws err'));},{once:true});});let id=1;const pending=new Map();ws.addEventListener('message',(ev)=>{let m;try{m=JSON.parse(ev.data);}catch{return;}const e=pending.get(m.id);if(!e)return;pending.delete(m.id);m.error?e.rej(new Error(m.error.message)):e.res(m.result);});const send=(method,params={},timeout=30000)=>new Promise((res,rej)=>{const i=id++;const t=setTimeout(()=>{pending.delete(i);rej(new Error('timeout '+method));},timeout);pending.set(i,{res:(v)=>{clearTimeout(t);res(v);},rej:(e)=>{clearTimeout(t);rej(e);}});ws.send(JSON.stringify({id:i,method,params}));});const evaluate=async(expr,timeout=30000)=>{const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true,userGesture:true,allowUnsafeEvalBlockedByCSP:true},timeout);return r.result?.value;};return{send,evaluate,close:()=>ws.close()};}

const v=await fetch(`http://127.0.0.1:${PORT}/json/version`).then(r=>r.json());
const browser=await client(v.webSocketDebuggerUrl);
const setup=`(()=>{window.__shifts=[];new PerformanceObserver((l)=>{for(const e of l.getEntries()){if(e.hadRecentInput)continue;const srcs=(e.sources||[]).map(s=>({node:s.node?.tagName+'.'+String(s.node?.className||'').slice(0,40),prev:s.previousRect&&{y:Math.round(s.previousRect.y),h:Math.round(s.previousRect.height)},cur:s.currentRect&&{y:Math.round(s.currentRect.y),h:Math.round(s.currentRect.height)}}));window.__shifts.push({value:e.value,time:Math.round(e.startTime),srcs});}}).observe({type:'layout-shift',buffered:true});return true;})()`;
const out={};
for(const route of ['/pricing/','/admin/']){
  for(const vp of [{w:768,h:1024},{w:1440,h:900}]){
    const ctx=await browser.send('Target.createBrowserContext',{disposeOnDetach:true});
    const tgt=await browser.send('Target.createTarget',{url:'about:blank',browserContextId:ctx.browserContextId});
    let wsUrl=null;for(let k=0;k<20;k+=1){const list=await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r=>r.json());const t=list.find(t=>t.id===tgt.targetId);if(t?.webSocketDebuggerUrl){wsUrl=t.webSocketDebuggerUrl;break;}await sleep(100);}
    if(!wsUrl)continue;
    const page=await client(wsUrl);
    await page.send('Page.enable');
    await page.send('Emulation.setDeviceMetricsOverride',{width:vp.w,height:vp.h,deviceScaleFactor:1,mobile:vp.w<500});
    await page.send('Page.addScriptToEvaluateOnNewDocument',{source:setup});
    await page.send('Page.navigate',{url:BASE+route}).catch(()=>{});
    await sleep(3000);
    const shifts=await page.evaluate(`window.__shifts`).catch(()=>[]);
    out[route+'|'+vp.w]={shifts, total:shifts?.reduce((s,x)=>s+x.value,0)};
    await page.close();
    await browser.send('Target.disposeBrowserContext',{browserContextId:ctx.browserContextId}).catch(()=>{});
  }
}
console.log(JSON.stringify(out,null,2));
browser.close();server.close();process.exit(0);
