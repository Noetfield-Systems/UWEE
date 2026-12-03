import {createHash,randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {httpAdapter} from './http.mjs';
import {mission} from './mission.mjs';
import {upstreamEntry} from './upstream.mjs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const exec=promisify(execFile),hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const engines=['http','native'];
function definition(input){
 if(!input||typeof input.name!=='string'||!/^[a-z][a-z0-9-]{0,62}$/.test(input.name)||typeof input.expected!=='string'||!input.expected.trim()||input.expected.length>4000)throw Error('invalid capsule name or expected value');
 if(!Array.isArray(input.routes)||input.routes.length!==2||new Set(input.routes.map(r=>r?.engine)).size!==2||!input.routes.every(r=>engines.includes(r?.engine)))throw Error('one http and one native route required');
 const routes=input.routes.map(r=>{
  const m=mission({url:r.url,expect:input.expected,timeoutMs:input.timeoutMs??15000,maxBytes:262144});
  if(r.engine==='http'&&r.jsonKey!==undefined&&(typeof r.jsonKey!=='string'||!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(r.jsonKey)))throw Error('invalid JSON field');
  return {engine:r.engine,url:m.url,...(r.engine==='http'&&r.jsonKey!==undefined?{jsonKey:r.jsonKey}:{})};
 });
 if(new Set(routes.map(r=>new URL(r.url).origin)).size!==1)throw Error('reference capsule routes must use same origin');
 return {version:1,kind:'read-only-exact-value',name:input.name,expected:input.expected.trim(),timeoutMs:input.timeoutMs??15000,routes};
}
export function sealCapsule(input){const d=definition(input);return {...d,digest:hash(d)};}
export function inspectCapsule(c){if(c?.version!==1||c.kind!=='read-only-exact-value')throw Error('unsupported capsule');const d=sealCapsule(c);if(d.digest!==c.digest)throw Error('capsule digest mismatch');return d;}
async function nativeText(route,timeoutMs,{executablePath}={}){
 const url=new URL(route.url),dir=await mkdtemp(join(tmpdir(),'uwee-capsule-')),config=join(dir,'config.json'),session='uwee-'+randomUUID();
 const entry=upstreamEntry(),env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('AGENT_BROWSER_')));
 const args=['--config',config,'--session',session,'--allowed-domains',url.hostname,...(executablePath?['--executable-path',executablePath]:[])];
 const call=async(...a)=>(await exec(process.execPath,[entry,...args,...a],{env,timeout:timeoutMs,maxBuffer:524288})).stdout.trim();
 try{
  await writeFile(config,'{}',{mode:0o600});
  await call('open',url.href);
  const actual=await call('get','url');if(new URL(actual).origin!==url.origin)throw Error('origin mismatch');
  const value=await call('get','text','body');
  if(new URL(await call('get','url')).origin!==url.origin)throw Error('origin changed');
  return value;
 }finally{await call('close').catch(()=>{});await rm(dir,{recursive:true,force:true});}
}
export async function executeCapsule(c,{allowedOrigins,engine='auto',executablePath}={}){
 const d=inspectCapsule(c),origin=new URL(d.routes[0].url).origin;
 if(!Array.isArray(allowedOrigins)||!allowedOrigins.includes(origin))throw Error('operator origin authorization required');
 if(!['auto',...engines].includes(engine))throw Error('unsupported route');
 const order=engine==='auto'?engines:[engine],started=performance.now(),attempts=[];
 for(const name of order){
  const route=d.routes.find(r=>r.engine===name),start=performance.now();
  try{
   let value;
   if(name==='http'){
    const r=await httpAdapter.execute(mission({url:route.url,expect:d.expected,timeoutMs:d.timeoutMs}));
    if(route.jsonKey!==undefined){const parsed=JSON.parse(r.text);if(!parsed||!Object.hasOwn(parsed,route.jsonKey)||typeof parsed[route.jsonKey]!=='string')throw Error('missing string field');value=parsed[route.jsonKey];}else value=r.text;
   }else value=await nativeText(route,d.timeoutMs,{executablePath});
   const verified=typeof value==='string'&&value.trim()===d.expected;
   attempts.push({engine:name,verified,...(!verified?{error:'verification_mismatch',observedSha256:hash(value.trim())}:{}),elapsedMs:Math.round(performance.now()-start),modelCalls:0,costUsd:null});
   if(verified)return {version:1,digest:d.digest,verified,route:name,outcomeSha256:hash(value.trim()),attempts,elapsedMs:Math.round(performance.now()-started),costUsd:null,modelCalls:0};
  }catch(e){
   const status=/^HTTP (\d{3})$/.exec(e.message??'')?.[1];
   const denied=status==='401'||status==='403';
   attempts.push({engine:name,verified:false,error:denied?'authorization_denied':status?'http_error':e.killed?'execution_timeout':e instanceof SyntaxError?'invalid_json':typeof e.code==='number'?'native_exit':'execution_failed',...(status?{httpStatus:Number(status)}:{}),...(typeof e.code==='number'?{exitCode:e.code}:{}),...(e.signal?{signal:e.signal}:{}),elapsedMs:Math.round(performance.now()-start),modelCalls:0,costUsd:null});
   if(denied)break; // never use browser fallback to bypass explicit API authorization denial
  }
 }
 return {version:1,digest:d.digest,verified:false,route:null,attempts,elapsedMs:Math.round(performance.now()-started),costUsd:null,modelCalls:0};
}
