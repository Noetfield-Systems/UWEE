import {randomUUID} from 'node:crypto';
const httpUrl=value=>{const u=new URL(value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('HTTP(S) URL without credentials required');return u;};
const bounded=(x,n=4000)=>String(x??'').slice(0,n);
export async function createHarness({url,origins=[],engine='chromium',timeoutMs=10000}){
 if(!['chromium','firefox','webkit'].includes(engine))throw Error('unsupported browser engine');
 if(!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>60000)throw Error('invalid timeout');
 const first=httpUrl(url),scope=new Set([first.origin,...origins.map(x=>{const u=httpUrl(x);if(u.origin!==x)throw Error('origin required');return x;})]);
 const allowed=value=>{try{return scope.has(httpUrl(value).origin);}catch{return false;}};
 const pw=await import('playwright'), browser=await pw[engine].launch({headless:true,timeout:timeoutMs});
 let context,page,closed=false,generation=0,refs=new Map();
 const clear=async()=>{const handles=[...refs.values()];refs.clear();await Promise.allSettled(handles.map(h=>h.dispose()));};
 const assertPage=()=>{if(!allowed(page.url()))throw Error('page outside authorized scope');};
 const target=ref=>{if(!refs.has(ref))throw Error('unknown/stale element reference; snapshot again');return refs.get(ref);};
 try{
 context=await browser.newContext({serviceWorkers:'block',acceptDownloads:false});
 context.setDefaultTimeout(timeoutMs);context.setDefaultNavigationTimeout(timeoutMs);
 await context.route('**/*',r=>allowed(r.request().url())?r.continue():r.abort());
 await context.routeWebSocket('**/*',ws=>ws.close());
 page=await context.newPage();
 context.on('page',p=>{if(p!==page)void p.close().catch(()=>{});});
 page.on('framenavigated',f=>{if(f===page.mainFrame())void clear();});
 await page.goto(first.href,{waitUntil:'domcontentloaded'});assertPage();
 }catch(e){await browser.close();throw e;}
 async function snapshot(){
  await clear();generation++;
  const locator=page.locator('a[href],button,input:not([type=hidden]),textarea,select,[role=button],[role=link],[role=textbox],[role=checkbox],[contenteditable=true]');
  const elements=[];const handles=await locator.elementHandles();
  for(const h of handles){
   if(elements.length>=120){await h.dispose();continue;}
   try{
    if(!await h.isVisible()){await h.dispose();continue;}
    const data=await h.evaluate(e=>({tag:e.tagName.toLowerCase(),role:e.getAttribute('role'),name:(e.getAttribute('aria-label')||e.labels?.[0]?.textContent||e.getAttribute('placeholder')||e.textContent||e.getAttribute('title')||e.getAttribute('name')||'').trim().slice(0,200),type:e.getAttribute('type'),disabled:!!e.disabled}));
    const ref='@'+generation+'e'+(elements.length+1);refs.set(ref,h);elements.push({ref,...data});
   }catch{await h.dispose().catch(()=>{});}
  }
  return {url:page.url(),title:bounded(await page.title(),300),text:bounded(await page.locator('body').innerText(),10000),elements,truncated:handles.length>120};
 }
 async function command(action,args=[]){
  if(closed)throw Error('session closed');
  if(!Array.isArray(args)||args.length>3||args.some(x=>typeof x!=='string'||x.length>20000))throw Error('invalid command arguments');
  if(action==='open'){if(!allowed(args[0]))throw Error('destination outside scope');await clear();await page.goto(httpUrl(args[0]).href,{waitUntil:'domcontentloaded'});assertPage();return {url:page.url()};}
  assertPage();
  if(action==='snapshot')return snapshot();
  if(action==='text')return {text:bounded(args[0]?await target(args[0]).innerText():await page.locator('body').innerText(),10000)};
  if(action==='screenshot'){if(!args[0])throw Error('output file required');await page.screenshot({path:args[0],timeout:timeoutMs});return {path:args[0]};}
  if(action==='wait'){await page.getByText(args[0],{exact:false}).first().waitFor({state:'visible'});return {visible:true};}
  if(action==='verify'){const text=await page.locator('body').innerText();return {verified:typeof args[0]==='string'&&args[0].length>0&&text.includes(args[0]),url:page.url()};}
  if(action==='back'||action==='reload'){await clear();if(action==='back')await page.goBack({waitUntil:'domcontentloaded'});else await page.reload({waitUntil:'domcontentloaded'});assertPage();return {url:page.url()};}
  if(['click','fill','press','select','check','uncheck'].includes(action)){
   const h=target(args[0]);
   try{
    if(action==='click')await h.click();
    else if(action==='fill')await h.fill(args[1]??'');
    else if(action==='press')await h.press(args[1]??'Enter');
    else if(action==='select')await h.selectOption(args[1]);
    else if(action==='check')await h.check();
    else await h.uncheck();
   }finally{await clear();}
   assertPage();return {url:page.url(),snapshotRequired:true};
  }
  throw Error('unsupported action');
 }
 return {id:randomUUID(),engine,command,async close(){if(!closed){closed=true;await clear();await browser.close();}}};
}
