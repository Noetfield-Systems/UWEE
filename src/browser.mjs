// Optional local browser. NOT a sandbox or a bounded-network remote service.
export const browserAdapter={
 id:'chromium', supports:m=>m.mode==='browser',
 async execute(m){
   const {chromium}=await import('playwright');
   const b=await chromium.launch({headless:true,timeout:m.timeoutMs});
   let timer;
   try {
     const work=async()=>{
       const c=await b.newContext({serviceWorkers:'block',acceptDownloads:false});
       await c.route('**/*',route=>{
         const q=route.request(), u=new URL(q.url());
         return m.origins.includes(u.origin)&&['http:','https:'].includes(u.protocol)&&['GET','HEAD'].includes(q.method())&&!u.username&&!u.password ? route.continue():route.abort();
       });
       const p=await c.newPage();
       const r=await p.goto(m.url,{waitUntil:'domcontentloaded',timeout:m.timeoutMs});
       if(!r?.ok()||!m.origins.includes(new URL(p.url()).origin))throw new Error('navigation failed');
       const value=await p.locator('body').innerText({timeout:m.timeoutMs});
       const bytes=Buffer.byteLength(value);
       if(bytes>m.maxBytes)throw new Error('extracted text byte limit');
       return {text:value,bytes,status:r.status()};
     };
     return await Promise.race([work(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('browser deadline')),m.timeoutMs);})]);
   } finally {clearTimeout(timer);await b.close();}
 }
};
