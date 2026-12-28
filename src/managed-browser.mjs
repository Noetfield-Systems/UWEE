// Managed, disposable public-read browser step for an existing owner executor.
// Not an authentication broker, profile export, terminal, or standalone scheduler.
import {exactHttpsOrigin} from './access-route.mjs';
const keys=['ownerId','tenantId','workspaceId','subjectId'];
const validKey=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}$/.test(x);
const same=(a,b)=>a&&b&&keys.every(k=>validKey(a[k])&&a[k]===b[k]);
const authOrigins=new Set(['https://accounts.google.com','https://login.microsoftonline.com','https://id.apple.com']);
const boundedHost=o=>{const u=new URL(o);return !authOrigins.has(o)&&!u.port&&/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i.test(u.hostname)&&!u.hostname.endsWith('.localhost')&&!u.hostname.endsWith('.local')&&!u.hostname.endsWith('.internal')};
const validUrl=(url,origins)=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&origins.includes(u.origin)}catch{return false}};
const fail=code=>Object.assign(Error(code),{code});
const deadline=async(p,ms,late)=>{let timer;try{return await Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(fail('BROWSER_DEADLINE')),ms)})])}catch(e){if(e.code==='BROWSER_DEADLINE'&&late)p.then(late,()=>{}).catch(()=>{});throw e}finally{clearTimeout(timer)}};
const digest=async(value)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))).map(x=>x.toString(16).padStart(2,'0')).join('');
export async function runBrowserRead(request,{authority,ledger,host,now=Date.now}={}){
 const {identity,taskId,stepId,originGrant,mode='public-read',url,timeoutMs=15000,maxBytes=65536}=request??{};
 if(!same(identity,authority?.identity)||!validKey(taskId)||!validKey(stepId)||!validKey(originGrant)||mode!=='public-read'||!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>30000||!Number.isInteger(maxBytes)||maxBytes<1||maxBytes>262144||!['cloudflare-browser-run','isolated-linux-playwright'].includes(host?.kind)||typeof host.open!=='function'||typeof authority.resolveBrowserGrant!=='function'||typeof ledger?.claim!=='function'||typeof ledger?.record!=='function')throw fail('BROWSER_REQUEST_DENIED');
 const grant=await authority.resolveBrowserGrant({identity,taskId,originGrant,host:host.kind});
 if(!grant||!same(identity,grant.identity)||grant.taskId!==taskId||grant.handle!==originGrant||grant.host!==host.kind||grant.revoked!==false||grant.publicReadOnly!==true||grant.egressVerified!==true||!Number.isFinite(grant.expiresAt)||grant.expiresAt<now()+timeoutMs||!Array.isArray(grant.origins)||grant.origins.length<1||grant.origins.length>10||!grant.origins.every(o=>exactHttpsOrigin(o)&&boundedHost(o))||!validUrl(url,grant.origins))throw fail('BROWSER_GRANT_DENIED');
 // Include private URL only in the digest; durable records never serialize URL,
 // browser profile, session credentials, artifacts or provider errors.
 const requestDigest=await digest([identity.ownerId,identity.tenantId,identity.workspaceId,identity.subjectId,taskId,stepId,originGrant,host.kind,url,timeoutMs,maxBytes,[...grant.origins].sort()]);
 const claim=await ledger.claim({identity,taskId,stepId,requestDigest,host:host.kind,reserveMs:timeoutMs+60000});
 if(!same(identity,claim?.identity)||claim.taskId!==taskId||claim.stepId!==stepId||claim.requestDigest!==requestDigest)throw fail('BROWSER_CLAIM_DENIED');
 if(claim.state==='completed'||claim.state==='cleanup-unverified')return {status:'prior-receipt',receipt:claim.receipt};
 if(claim.state!=='claimed'||!validKey(claim.leaseId)||claim.budgetApproved!==true||!Number.isFinite(claim.reserveMs)||claim.reserveMs<timeoutMs+60000)throw fail('BROWSER_NOT_ADMITTED');
 const startedAt=now();let session=null,result=null,reason=null,cleanup='not-started';
 const close=async(s)=>{if(s){await deadline(Promise.resolve().then(()=>s.close()),5000);}};
 try{
  // No login, persistent profile or automatic provider fallback in this path.
  const opened=Promise.resolve().then(()=>host.open({origins:[...grant.origins],timeoutMs}));
  try{session=await deadline(opened,Math.max(1,timeoutMs-(now()-startedAt)),close)}catch(e){cleanup='unknown';throw e}
  cleanup='unknown';
  if(!session||typeof session.read!=='function'||typeof session.close!=='function')throw fail('INVALID_BROWSER_HOST');
  const remaining=timeoutMs-(now()-startedAt);
  if(remaining<=0||grant.expiresAt<=now())throw fail('BROWSER_DEADLINE');
  result=await deadline(Promise.resolve().then(()=>session.read({url,origins:[...grant.origins],timeoutMs:remaining,maxBytes})),remaining);
  const bytes=new TextEncoder().encode(result?.text??'').byteLength;
  if(typeof result?.text!=='string'||bytes>maxBytes||result.bytes!==bytes||!Number.isInteger(result.status)||result.status<200||result.status>=300||!grant.origins.includes(result.origin))throw fail('BROWSER_RESULT_DENIED');
 }catch(e){result=null;reason=['BROWSER_DEADLINE','BROWSER_RESULT_DENIED','INVALID_BROWSER_HOST'].includes(e?.code)?e.code:'BROWSER_OPERATION_FAILED'}
 finally{if(session){try{await close(session);cleanup='verified-closed'}catch{cleanup='unknown'}}}
 const receipt={schema:'uwee.browser-read-receipt.v1',taskId,stepId,requestDigest,host:host.kind,startedAt,finishedAt:now(),state:cleanup==='unknown'?'cleanup-unverified':result?'completed':'failed',reason:cleanup==='unknown'?'BROWSER_CLOSE_UNVERIFIED':reason,cleanup,origin:result?.origin??null,bytes:result?.bytes??0,status:result?.status??null};
 // The existing owner lease/receipt store must atomically reconcile this exact
 // lease. A crash/ambiguous write never authorizes a replacement browser.
 await ledger.record({identity,leaseId:claim.leaseId,receipt});
 if(receipt.state!=='completed')return {status:receipt.state,receipt};
 return {status:'completed',receipt,text:result.text};
}
function readSession(browser){
 let closed=false;
 return {async read({url,origins,timeoutMs,maxBytes}){
  if(closed)throw fail('BROWSER_CLOSED');
  const c=await browser.newContext({serviceWorkers:'block',acceptDownloads:false});
  try{
   await c.route('**/*',r=>{const q=r.request();return validUrl(q.url(),origins)&&['GET','HEAD'].includes(q.method())?r.continue():r.abort()});
   if(typeof c.routeWebSocket!=='function')throw fail('BROWSER_HOST_WEBSOCKET_GUARD_REQUIRED');
   await c.routeWebSocket('**/*',ws=>ws.close());
   const p=await c.newPage();
   const response=await p.goto(url,{waitUntil:'domcontentloaded',timeout:timeoutMs});
   if(!response?.ok()||!validUrl(p.url(),origins))throw fail('BROWSER_RESULT_DENIED');
   const text=await p.locator('body').innerText({timeout:timeoutMs});
   const bytes=new TextEncoder().encode(text).byteLength;
   if(bytes>maxBytes)throw fail('BROWSER_RESULT_DENIED');
   return {text,bytes,status:response.status(),origin:new URL(p.url()).origin};
  }finally{await c.close()}
 },async close(){if(!closed){await browser.close();closed=true}}};
}
// Inject official @cloudflare/playwright >=1.3.6 from the already approved
// Worker binding. launch (not connect) owns the session and close ends it.
export function cloudflareBrowserReadHost({binding,playwright}={}){
 if(!binding||typeof playwright?.launch!=='function')throw fail('BROWSER_BINDING_REQUIRED');
 return Object.freeze({kind:'cloudflare-browser-run',async open({origins}){
  const b=await playwright.launch(binding,{keep_alive:60000,guardrails:{allowedDomains:[...new Set(origins.map(o=>new URL(o).hostname))]}});
  return readSession(b);
 }});
}
// Chromium is optional and supplied by an existing isolated Linux/Runway host;
// owner grants must independently attest network policy and isolated execution.
export function isolatedLinuxBrowserReadHost({chromium,assertIsolation}={}){
 if(typeof chromium?.launch!=='function'||typeof assertIsolation!=='function')throw fail('ISOLATED_BROWSER_REQUIRED');
 return Object.freeze({kind:'isolated-linux-playwright',async open({origins,timeoutMs}){
  if(await assertIsolation({origins})!==true)throw fail('ISOLATED_BROWSER_REQUIRED');
  return readSession(await chromium.launch({headless:true,timeout:timeoutMs}));
 }});
}
