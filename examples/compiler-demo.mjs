import {fixture} from './fixture.mjs';
import {compile,executeSkill} from '../src/compiler.mjs';
import {profile,normalizeReceipt} from '../src/profiler.mjs';
const f=await fixture();
try{
 const step={url:f.url,expect:'UWEE verified fixture'};
 const c=await compile('demo',[step,step]);
 const records=[];
 for(let n=0;n<50;n++){const r=await executeSkill(c.artifact,{allowedOrigins:[f.url]});if(!r.verified)throw Error('replay failed');records.push(...r.receipts.map(x=>normalizeReceipt(x,'uwee-replay')));}
 console.log(JSON.stringify({skillDigest:c.artifact.digest,compileSteps:c.receipts.length,profile:profile(records),scope:'local fixture; no agent baseline or monetary measurement'},null,2));
}finally{await f.close();}
