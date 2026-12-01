#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {fork} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {socketPath,request} from '../src/session-ipc.mjs';
const help='uwee browser open URL --session NAME [--engine chromium|firefox|webkit] [--origin ORIGIN] | snapshot | click REF | fill REF TEXT | press REF KEY | select REF VALUE | check REF | uncheck REF | text [REF] | wait TEXT | verify TEXT | screenshot FILE | back | reload | close (all with --session NAME)';
async function launch(config){
 const child=fork(fileURLToPath(new URL('./uwee-session.mjs',import.meta.url)),[JSON.stringify(config)],{detached:true,stdio:['ignore','ignore','ignore','ipc']});
 await new Promise((resolve,reject)=>{
  const t=setTimeout(()=>{child.kill();reject(Error('startup timeout'));},90000);
  child.once('error',e=>{clearTimeout(t);reject(e);});child.once('exit',()=>{clearTimeout(t);reject(Error('startup failed'));});
  child.once('message',m=>{clearTimeout(t);if(m.ready){child.disconnect();child.unref();resolve();}else reject(Error(m.error));});
 });
}
export async function main(argv){
 const {values:v,positionals:p}=parseArgs({args:argv,allowPositionals:true,options:{session:{type:'string'},engine:{type:'string'},origin:{type:'string',multiple:true},help:{type:'boolean'}}});
 if(v.help||!p.length){console.log(help);return;}
 const [command,...args]=p;if(!v.session)throw Error('--session required');
 const path=await socketPath(v.session);
 if(command==='open'){
  try{await request(path,'status');}catch(e){
   if(e.code!=='ENOENT'&&e.code!=='ECONNREFUSED')throw e;
   if(e.code==='ECONNREFUSED')throw Error('stale session socket: remove only after confirming its process has stopped');
   await launch({session:v.session,url:args[0],origins:v.origin??[],engine:v.engine??'chromium'});
   console.log(JSON.stringify({opened:args[0],session:v.session,engine:v.engine??'chromium'}));return;
  }
  if(v.origin||v.engine)throw Error('scope and engine fixed when session starts; close or use a new name');
 }
 if(command==='screenshot'&&args[0])args[0]=resolve(args[0]);
 const result=await request(path,command,args);console.log(JSON.stringify(result,null,2));
 if(result.verified===false)process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{await main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=2;}}
