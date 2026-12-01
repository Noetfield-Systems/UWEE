import {fixture} from './fixture.mjs';
import {run} from '../src/index.mjs';
const f=await fixture();
try {
 const receipts=[];
 for(let i=0;i<100;i++)receipts.push(await run({url:f.url,expect:'UWEE verified fixture'}));
 const times=receipts.map(r=>r.elapsedMs).sort((a,b)=>a-b);
 console.log(JSON.stringify({fixture:'local-http',runs:receipts.length,verified:receipts.filter(r=>r.verified).length,p50Ms:times[49],p95Ms:times[94],costUsd:null,node:process.version,platform:process.platform},null,2));
 if(receipts.some(r=>!r.verified))process.exitCode=1;
}finally{await f.close();}
