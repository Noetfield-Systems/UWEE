import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {performance} from 'node:perf_hooks';
import {upstreamEntry} from './upstream.mjs';
import {httpAdapter} from './http.mjs';
import {mission} from './mission.mjs';
const exec=promisify(execFile),hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(x);
export function sealFlow(input){
 if(!id(input?.name)||!id(input.flow)||typeof input.expected!=='string'||!input.expected.trim()||input.expected.length>4000)throw Error('invalid flow capsule');
 const m=mission({url:input.oracleUrl,expect:input.expected,timeoutMs:input.timeoutMs??15000});
 if(input.jsonKey!==undefined&&!id(input.jsonKey))throw Error('invalid oracle key');
 const d={version:1,kind:'upstream-flow-outcome',name:input.name,flow:input.flow,origin:new URL(m.url).origin,oracleUrl:m.url,expected:input.expected.trim(),...(input.jsonKey!==undefined?{jsonKey:input.jsonKey}:{}),timeoutMs:m.timeoutMs};
 return {...d,digest:hash(d)};
}
export function inspectFlow(c){const d=sealFlow(c);if(c?.kind!==d.kind||c.version!==d.version||c.origin!==d.origin||c.digest!==d.digest)throw Error('flow capsule integrity mismatch');return d;}
export async function executeFlow(c,{allowedOrigins,session,config,allowExecution=false}={}){
 const d=inspectFlow(c);
 if(!allowExecution||!id(session)||typeof config!=='string'||!config||!allowedOrigins?.includes(d.origin))throw Error('explicit flow execution, named session, trusted config and origin required');
 const started=performance.now(),entry=upstreamEntry(),args=['--config',config,'--session',session,'--allowed-domains',new URL(d.origin).hostname];
 const run=async(...a)=>(await exec(process.execPath,[entry,...args,...a],{timeout:d.timeoutMs,maxBuffer:524288,env:process.env})).stdout.trim();
 let invoked=false,upstreamOk=false,verified=false,reason='not_executed';
 try{
  const actual=await run('get','url');if(new URL(actual).origin!==d.origin)throw Error('session origin mismatch');
  // One invocation only. No automatic replay, write permission flag or fallback after an uncertain effect.
  invoked=true;const output=JSON.parse(await run('flow','run',d.flow,'--json'));
  upstreamOk=output.success===true&&output.data?.verified!==false&&output.data?.drift===undefined;
  reason=upstreamOk?'oracle_mismatch':'upstream_not_verified';
  if(upstreamOk){
   const r=await httpAdapter.execute(mission({url:d.oracleUrl,expect:d.expected,timeoutMs:d.timeoutMs}));
   const value=d.jsonKey===undefined?r.text:JSON.parse(r.text)[d.jsonKey];
   verified=typeof value==='string'&&value.trim()===d.expected;
   if(verified)reason='verified';
  }
 }catch{reason=invoked?'outcome_unknown':'not_executed';}
 return {version:1,digest:d.digest,invoked,upstreamOk,verified,reason,elapsedMs:Math.round(performance.now()-started),costUsd:null,modelCalls:0,automaticRetries:0};
}
