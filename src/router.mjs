import {performance} from 'node:perf_hooks';
import {mission} from './mission.mjs';
import {run} from './index.mjs';
// Explicit HTTP->browser fallback for read-only tasks only. Not a monetary optimizer.
export async function autoRun(input,{allowedOrigins,timeoutMs=15000,...options}={}){
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000)throw Error('invalid route deadline');
 const m=mission({...input,mode:'http',timeoutMs});
 if(!Array.isArray(allowedOrigins)||!m.origins.every(o=>allowedOrigins.includes(o)))throw Error('operator origin authorization required');
 const start=performance.now(),receipts=[];
 for(const mode of ['http','browser']){
  const remaining=Math.floor(timeoutMs-(performance.now()-start));if(remaining<1)break;
  // Adapter timeouts are cooperative; launch/cleanup overhead can exceed this target.
  const r=await run({...input,mode,timeoutMs:remaining},options);receipts.push(r);
  if(r.verified)return {verified:true,route:mode,receipts,elapsedMs:Math.round(performance.now()-start),costUsd:null};
 }
 return {verified:false,route:null,receipts,elapsedMs:Math.round(performance.now()-start),costUsd:null};
}
