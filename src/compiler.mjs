import {createHash} from 'node:crypto';
import {mission} from './mission.mjs';
import {run} from './index.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const nameRx=/^[a-z][a-z0-9-]{0,62}$/;
function cleanInput(input){
 const m=mission(input);
 return {url:m.url,expect:m.expect,origins:[...m.origins],mode:m.mode,timeoutMs:m.timeoutMs,maxBytes:m.maxBytes};
}
function definition(name,steps){
 if(typeof name!=='string'||!nameRx.test(name)||!Array.isArray(steps)||steps.length<1||steps.length>20)throw Error('invalid skill definition');
 return {version:2,kind:'read-only-sequence',name,steps:steps.map(cleanInput)};
}
export async function compile(name,steps,options={}){
 const d=definition(name,steps);
 const receipts=[];
 for(const input of d.steps){const r=await run(input,options);receipts.push(r);if(!r.verified)throw Error('compilation oracle failed');}
 const artifact={...d,digest:hash(d)};
 return {artifact,receipts};
}
export function inspect(artifact){
 if(artifact?.version!==2||artifact.kind!=='read-only-sequence')throw Error('unsupported skill');
 const d=definition(artifact.name,artifact.steps);
 if(hash(d)!==artifact.digest)throw Error('skill integrity mismatch');
 return {...d,digest:artifact.digest};
}
export async function executeSkill(artifact,{allowedOrigins,...options}={}){
 const d=inspect(artifact);
 if(!Array.isArray(allowedOrigins)||!d.steps.every(s=>s.origins.every(o=>allowedOrigins.includes(o))))throw Error('operator origin authorization required');
 const receipts=[];
 for(const step of d.steps){const r=await run(step,options);receipts.push(r);if(!r.verified)break;}
 return {version:2,skill:d.name,digest:d.digest,verified:receipts.length===d.steps.length&&receipts.every(r=>r.verified),receipts,costUsd:null};
}
