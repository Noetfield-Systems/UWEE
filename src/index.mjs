import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {mission} from './mission.mjs';
import {httpAdapter} from './http.mjs';
import {browserAdapter} from './browser.mjs';
export {mission};
export function verify(m,result){
 return typeof result?.text==='string' && Number.isInteger(result.status) && result.status>=200 && result.status<300 && result.bytes===Buffer.byteLength(result.text) && result.bytes<=m.maxBytes && result.text.includes(m.expect);
}
export async function run(input,{adapters=[httpAdapter,browserAdapter],verifier=verify}={}){
 const m=mission(input), started=performance.now(), attempts=[];
 for(const a of adapters.filter(a=>a.supports(m))){
   const t=performance.now();
   try {
     const r=await a.execute(m);
     const ok=await verifier(m,r);
     attempts.push({adapter:a.id,ok:ok===true,ms:Math.round(performance.now()-t),bytes:r.bytes});
     if(ok===true)return {version:1,id:m.id,verified:true,attempts,sha256:createHash('sha256').update(r.text).digest('hex'),elapsedMs:Math.round(performance.now()-started),costUsd:null};
   }catch(e){attempts.push({adapter:a.id,ok:false,ms:Math.round(performance.now()-t),error:'execution_failed'});}
 }
 return {version:1,id:m.id,verified:false,attempts,elapsedMs:Math.round(performance.now()-started),costUsd:null};
}

export {checkReferenceBrief} from './reference-brief.mjs';
