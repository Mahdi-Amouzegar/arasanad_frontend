/**
 * Batch 9 / Subphase 23 — قابلتکرار Performance measurement harness.
 *
 * ⚠️ اصول (docs/122 §15): INP آزمایشگاهی فقط با web-vitals رسمی (onINP)؛
 *    Field INP در نبود CrUX/RUM «در دسترس نیست»؛ LCP/CLS/TTFB جداگانه،
 *    cold/warm جدا، پنج اجرا؛ پنج اجرای lab معادل p75 میدانی نیستند.
 * ⚠️ محیط: مرورگر Headless ایزوله (9333) — نشست‌های 9222/9224 untouched.
 *    هر اجرا در BrowserContext تازه (کش خالی)؛ warm همان context reload می‌کند.
 *
 * Usage: node tools/batch9-perf.mjs --phase=baseline --out=baseline.json
 *        node tools/batch9-perf.mjs --phase=baseline --routes=home --viewports=1440 --runs=2 [--fast=1]
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
const PORT = 3000, BASE = `http://localhost:${PORT}`, CDP_PORT = 9333;
const EVIDENCE_DIR = path.join(ROOT, 'docs', 'ui-ux-review', 'screenshots', 'phase-12.66-batch9-2026-12-20');
const WV_PATH = path.join(ROOT, '..', '.uat-tmp', 'b9-tools', 'node_modules', 'web-vitals', 'dist', 'web-vitals.umd.cjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function arg(n, f) { const h = process.argv.find((a) => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : f; }
const PHASE=arg('phase','baseline'), OUT_FILE=arg('out',`${PHASE}.json`), RUNS=Number(arg('runs','5'));
const RF=arg('routes','').split(',').filter(Boolean), VF=arg('viewports','').split(',').filter(Boolean), FAST=arg('fast','0')==='1';

const MIME={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.ico':'image/x-icon','.txt':'text/plain; charset=utf-8','.xml':'application/xml','.webmanifest':'application/manifest+json'};
const server=createServer((req,res)=>{const p=decodeURIComponent(new URL(req.url,BASE).pathname);let f=path.join(OUT,p);if(p.endsWith('/'))f=path.join(f,'index.html');if(!existsSync(f)&&existsSync(`${f}.html`))f=`${f}.html`;if(existsSync(f)&&statSync(f).isDirectory())f=path.join(f,'index.html');if(!existsSync(f)){res.statusCode=404;res.end('nf');return;}res.setHeader('content-type',MIME[path.extname(f)]??'application/octet-stream');res.setHeader('cache-control',p==='/'||p.endsWith('/')||p.endsWith('.html')?'public, max-age=600':'public, max-age=14400');res.setHeader('access-control-allow-origin','*');res.end(readFileSync(f));});
await new Promise((r)=>server.listen(PORT,'127.0.0.1',r));

const wvSource=readFileSync(WV_PATH,'utf8');
const setupSource=`(() => {
  window.__b9={lcp:0,lcpElement:null,cls:0,longTasks:[],inp:null,inpAttribution:null,interactions:[],inpError:null};const p=window.__b9;
  try{new PerformanceObserver((l)=>{for(const e of l.getEntries()){p.lcp=e.startTime;const el=e.element;p.lcpElement=el?{tag:el.tagName,id:el.id||null,cls:String(el.className||'').slice(0,120),size:e.size,url:e.url||null}:{tag:null,size:e.size,url:e.url||null};}}).observe({type:'largest-contentful-paint',buffered:true});new PerformanceObserver((l)=>{for(const e of l.getEntries())if(!e.hadRecentInput)p.cls+=e.value;}).observe({type:'layout-shift',buffered:true});new PerformanceObserver((l)=>{for(const e of l.getEntries())p.longTasks.push({start:Math.round(e.startTime),duration:Math.round(e.duration)});}).observe({type:'longtask',buffered:true});}catch(e){p.observerError=String(e);}
  try{if(window.webVitals&&typeof window.webVitals.onINP==='function'){window.webVitals.onINP((m)=>{p.inp=m.value;p.inpAttribution=m.attribution?{interactionType:m.attribution.interactionType||null,eventType:m.attribution.eventType||null}:null;},{reportAllChanges:true});}else p.inpError='web-vitals.onINP unavailable';}catch(e){p.inpError=String(e);}
  return true;
})()`;
const collectSource=`(() => {const nav=performance.getEntriesByType('navigation')[0];const res=performance.getEntriesByType('resource');const p=window.__b9||{};const long=p.longTasks||[];return{ttfb:Math.round(nav?.responseStart||0),lcp:Math.round(p.lcp||0),lcpElement:p.lcpElement||null,cls:Number((p.cls||0).toFixed(4)),inp:p.inp==null?null:Math.round(p.inp),inpAttribution:p.inpAttribution||null,inpError:p.inpError||null,longTasks:long.length,longMs:Math.round(long.reduce((s,t)=>s+t.duration,0)),tbt:Math.round(long.reduce((s,t)=>s+Math.max(0,t.duration-50),0)),requests:res.length,transferKB:Math.round(res.reduce((s,r)=>s+(r.transferSize||0),0)/1024),domContentLoaded:Math.round(nav?.domContentLoadedEventEnd||0),load:Math.round(nav?.loadEventEnd||0),interactionCount:(p.interactions||[]).length,ready:document.readyState,href:location.href};})()`;
const fpsSource=`new Promise((resolve)=>{const duration=1200;let frames=0,long=0;const start=performance.now();let last=start;let done=false;const finish=(s)=>{if(done)return;done=true;const e=performance.now()-start;window.scrollTo(0,0);resolve({fps:s?0:Math.round(frames/(e/1000)*10)/10,longFrames:long});};setTimeout(()=>finish(true),duration+1400);const tick=(now)=>{frames++;if(now-last>50)long++;last=now;const t=now-start;const max=Math.max(0,document.documentElement.scrollHeight-innerHeight);if(max>0)window.scrollTo(0,Math.round((Math.sin(t/500)*0.5+0.5)*Math.min(max,1200)));if(t<duration)requestAnimationFrame(tick);else finish(false);};requestAnimationFrame(tick);})`;

const VIEWPORTS=[{name:'1440',width:1440,height:900,mobile:false},{name:'1280',width:1280,height:800,mobile:false},{name:'1024',width:1024,height:768,mobile:false},{name:'768',width:768,height:1024,mobile:false},{name:'390',width:390,height:844,mobile:true}];
const ROUTES=[{name:'home',path:'/',tokenPort:null},{name:'pricing',path:'/pricing/',tokenPort:null},{name:'admin',path:'/admin/',tokenPort:9222},{name:'panel',path:'/panel/',tokenPort:9224}];
const chosenRoutes=ROUTES.filter(r=>!RF.length||RF.includes(r.name)), chosenVps=VIEWPORTS.filter(v=>!VF.length||VF.includes(v.name));
const median=(a)=>{const s=[...a].sort((x,y)=>x-y);if(!s.length)return null;const m=Math.floor(s.length/2);return s.length%2?s[m]:Math.round((s[m-1]+s[m])/2*10)/10;};
const stats=(a)=>{const s=a.filter(v=>typeof v==='number'&&Number.isFinite(v));if(!s.length)return{median:null,min:null,max:null,spread:null,values:[]};return{median:median(s),min:Math.min(...s),max:Math.max(...s),spread:Math.max(...s)-Math.min(...s),values:s};};

async function client(wsUrl){const ws=new WebSocket(wsUrl);await new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('ws timeout')),8000);ws.addEventListener('open',()=>{clearTimeout(t);res();},{once:true});ws.addEventListener('error',()=>{clearTimeout(t);rej(new Error('ws error'));},{once:true});});let id=1;const pending=new Map();ws.addEventListener('message',(ev)=>{let m;try{m=JSON.parse(ev.data);}catch{return;}const e=pending.get(m.id);if(!e)return;pending.delete(m.id);m.error?e.rej(new Error(m.error.message)):e.res(m.result);});const send=(method,params={},timeout=30000)=>new Promise((res,rej)=>{const i=id++;const t=setTimeout(()=>{pending.delete(i);rej(new Error('cdp timeout '+method));},timeout);pending.set(i,{res:(v)=>{clearTimeout(t);res(v);},rej:(e)=>{clearTimeout(t);rej(e);}});ws.send(JSON.stringify({id:i,method,params}));});const evaluate=async(expr,timeout=30000)=>{const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true,userGesture:true,allowUnsafeEvalBlockedByCSP:true},timeout);if(r.exceptionDetails)throw new Error('eval error');return r.result?.value;};return{ws,send,evaluate,close:()=>ws.close()};}

const tokens={};
{const {connect}=await import('./cdp.mjs');for(const p of [9222,9224]){const c=await connect(p,{fallbackToFirst:true});const t=await c.evaluate(`localStorage.getItem('arasanad_token')`).catch(()=>null);if(t)tokens[p]=t;await c.close();}}

const vInfo=await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`).then(r=>r.json());
const browser=await client(vInfo.webSocketDebuggerUrl);
const environment={phase:PHASE,measuredAt:new Date().toISOString(),host:'Windows 10 Pro — UAT host (2 logical cores, 4GB RAM, DPR=1)',browser:'Chrome 159.0.8154.108 Headless — isolated profile (9333), owner sessions 9222/9224 untouched',source:'Production static export (next build, no .env.local); local server production-equivalent headers; API patched to local UAT stack (127.0.0.1:8787, schema 0048)',cacheIsolation:'fresh BrowserContext per run (empty cache)',webVitals:'web-vitals UMD onINP (official algorithm), reportAllChanges=true',fieldData:'UNAVAILABLE — no CrUX/RUM field dataset',targets:'LCP<=2.5s, INP<=200ms, CLS<=0.1 are FIELD p75 goals, not lab thresholds',sessions:'manager/customer tokens read-only from 9222/9224 (never printed); public routes unauthenticated',cpuThrottling:'none; background: agent + two Chrome instances + local servers',runsPerCombination:RUNS,fastMode:FAST,viewports:chosenVps.map(v=>v.name),routes:chosenRoutes.map(r=>r.path)};

async function runInteractions(page){
  await page.evaluate(`(()=>{if(window.__b9)window.__b9.interactions=[];return true;})()`).catch(()=>{});
  const click=async(sel)=>{const box=await page.evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return null;const r=el.getBoundingClientRect();if(r.width<4||r.height<4||r.top<0||r.bottom>innerHeight)return null;return{x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`).catch(()=>null);if(!box)return false;await page.send('Input.dispatchMouseEvent',{type:'mousePressed',x:box.x,y:box.y,button:'left',clickCount:1}).catch(()=>{});await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:box.x,y:box.y,button:'left',clickCount:1}).catch(()=>{});return true;};
  await click('button,[role=button]'); await sleep(120);
  await click('input[type=number],input[inputmode=numeric]'); 
  for(const k of ['1','2']){await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:k,code:'Digit'+k,text:k,windowsVirtualKeyCode:48+Number(k)}).catch(()=>{});await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code:'Digit'+k,windowsVirtualKeyCode:48+Number(k)}).catch(()=>{});}
  await sleep(200);
}
const allRuns=[],grouped={};
for(const route of chosenRoutes){
  for(const vp of chosenVps){
    for(const cache of ['cold','warm']){
      const runs=[];
      for(let i=1;i<=RUNS;i+=1){
        const ctx=await browser.send('Target.createBrowserContext',{disposeOnDetach:true});
        const tgt=await browser.send('Target.createTarget',{url:'about:blank',browserContextId:ctx.browserContextId});
        // find page ws URL
        let wsUrl=null;for(let k=0;k<20;k+=1){const list=await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`).then(r=>r.json());const t=list.find(t=>t.id===tgt.targetId);if(t?.webSocketDebuggerUrl){wsUrl=t.webSocketDebuggerUrl;break;}await sleep(100);}
        if(!wsUrl){await browser.send('Target.disposeBrowserContext',{browserContextId:ctx.browserContextId}).catch(()=>{});continue;}
        const page=await client(wsUrl);
        await page.send('Page.enable');
        await page.send('Emulation.setDeviceMetricsOverride',{width:vp.width,height:vp.height,deviceScaleFactor:1,mobile:vp.mobile});
        await page.send('Emulation.setFocusEmulationEnabled',{enabled:true}).catch(()=>{});
        await page.send('Page.bringToFront').catch(()=>{});
        const token=tokens[route.tokenPort];
        if(token) await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{try{localStorage.setItem('arasanad_token',${JSON.stringify(token)});}catch{}return true;})()`});
        await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`${wvSource}\n${setupSource}`});
        if(cache==='warm'){await page.send('Page.navigate',{url:BASE+route.path}).catch(()=>{});await sleep(400);}
        await page.send('Page.navigate',{url:BASE+route.path}).catch(()=>{});
        let ready=false;for(let k=0;k<40;k+=1){await sleep(120);ready=await page.evaluate(`document.readyState`).catch(()=>null)==='complete';if(ready)break;}
        await sleep(FAST?800:1200);
        if(!FAST){ await runInteractions(page); }
        const metrics=await page.evaluate(collectSource).catch(()=>null);
        let fps=null;if(!FAST)fps=await page.evaluate(fpsSource,{timeoutMs:12000}).catch(()=>null);
        const run={route:route.path,routeName:route.name,viewport:vp.name,cache,run:i,auth:route.tokenPort?'authenticated':'public',cpuThrottling:'none',browser:'Chrome 159 Headless',...(metrics||{}),fps:fps?.fps??null,longFrames:fps?.longFrames??null};
        allRuns.push(run);runs.push(run);
        await page.close();
        await browser.send('Target.disposeBrowserContext',{browserContextId:ctx.browserContextId}).catch(()=>{});
      }
      const key=`${route.path}|${vp.name}|${cache}`;
      grouped[key]={route:route.path,viewport:vp.name,cache,runs:runs.length,lcp:stats(runs.map(r=>r.lcp)),cls:stats(runs.map(r=>r.cls)),ttfb:stats(runs.map(r=>r.ttfb)),labINP:stats(runs.map(r=>r.inp)),tbt:stats(runs.map(r=>r.tbt)),fps:stats(runs.map(r=>r.fps)),longTasks:stats(runs.map(r=>r.longTasks)),requests:stats(runs.map(r=>r.requests)),transferKB:stats(runs.map(r=>r.transferKB)),lcpElements:runs.map(r=>r.lcpElement)};
      console.log(`[b9] ${key} LCP=${grouped[key].lcp.median} CLS=${grouped[key].cls.median} TTFB=${grouped[key].ttfb.median} INP=${grouped[key].labINP.median} FPS=${grouped[key].fps.median}`);
    }
  }
}
browser.close();
mkdirSync(EVIDENCE_DIR,{recursive:true});
const outputPath=path.isAbsolute(OUT_FILE)?OUT_FILE:path.join(EVIDENCE_DIR,OUT_FILE);
writeFileSync(outputPath,JSON.stringify({environment,grouped,runs:allRuns},null,2));
console.log(`[b9] wrote ${outputPath} (${allRuns.length} runs)`);
server.close();process.exit(0);
