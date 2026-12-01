#!/usr/bin/env node
import {createServer} from 'node:net';
import {unlink} from 'node:fs/promises';
import {createHarness} from '../src/interactive.mjs';
import {socketPath} from '../src/session-ipc.mjs';
const config=JSON.parse(process.argv[2]),path=await socketPath(config.session);
const server=createServer({allowHalfOpen:true});let harness,chain=Promise.resolve(),timer,stopping=false,owned=false;
const idle=()=>{clearTimeout(timer);timer=setTimeout(()=>{chain=chain.then(shutdown);},300000);};
async function shutdown(){if(stopping)return;stopping=true;clearTimeout(timer);server.close();await harness?.close().catch(()=>{});if(owned)await unlink(path).catch(()=>{});process.exit(0);}
server.on('connection',s=>{
 let data='',valid=true;s.setEncoding('utf8');s.setTimeout(10000,()=>s.destroy());
 s.on('error',()=>{});
 s.on('data',c=>{data+=c;if(data.length>65536){valid=false;s.destroy();}});
 s.on('end',()=>{if(!valid)return;s.setTimeout(0);clearTimeout(timer);
  chain=chain.then(async()=>{
   try{
    if(stopping)throw Error('session closing');
    const q=JSON.parse(data);let result;
    if(q.command==='status')result={engine:harness.engine,id:harness.id};
    else if(q.command==='close'){s.end(JSON.stringify({ok:true,result:{closed:true}})+'\n');await shutdown();return;}
    else result=await harness.command(q.command,q.args);
    s.end(JSON.stringify({ok:true,result})+'\n');
   }catch(e){s.end(JSON.stringify({ok:false,error:'command failed; check scope, arguments, and refresh snapshot'})+'\n');}
   finally{if(!stopping)idle();}
  }).catch(()=>{s.destroy();});
 });
});
try{
 // Bind before launch to avoid concurrent sessions claiming one name; do not remove a foreign socket.
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(path,resolve);});owned=true;
 harness=await createHarness(config);idle();
 process.on('SIGTERM',()=>void shutdown());process.on('SIGINT',()=>void shutdown());
 if(process.send)process.send({ready:true});
}catch(e){if(process.send)process.send({ready:false,error:'browser startup failed; install engine and check URL/session'});await shutdown();}
