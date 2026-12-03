import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,rm,writeFile,mkdir,readFile} from 'node:fs/promises';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
const exec=promisify(execFile);
const dir=await mkdtemp(join(tmpdir(),'uwee-external-')),prefix=join(dir,'install');
const receipt={version:1,platform:process.platform,arch:process.arch,node:process.version,commit:process.env.GITHUB_SHA??null,checks:{},verified:false};
const output=process.env.UWEE_RECEIPT_DIR??'receipts';
const session='uwee-qa-'+randomUUID(),liveSession='uwee-live-'+randomUUID();
const nonce=randomUUID();let child,cli,origin;
const record=join(dir,'qa-workspace.json');
const getState=()=>JSON.parse(readFileSync(record,'utf8'));
function setState(value,writes){writeFileSync(record+'.tmp',JSON.stringify({value,writes}),{mode:0o600});renameSync(record+'.tmp',record);}
setState('Ready',0);
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('AGENT_BROWSER_')));
const s=createServer((q,r)=>{
  if(q.url==='/state'&&q.method==='GET'){r.setHeader('content-type','application/json');return r.end(JSON.stringify(getState()));}
  if(q.url==='/unavailable'){r.statusCode=404;return r.end('No API');}
  if(q.url==='/denied'){r.statusCode=403;return r.end('Denied');}
  if(q.url==='/save'&&q.method==='POST'){setState(nonce,getState().writes+1);r.writeHead(303,{location:'/'});return r.end();}
  if(q.url==='/reset'&&q.method==='POST'){setState('Ready',getState().writes+1);r.writeHead(303,{location:'/'});return r.end();}
  if(q.url==='/'&&q.method==='GET'){r.setHeader('content-type','text/html');return r.end('<!doctype html><title>UWEE QA</title><p id="status">'+getState().value+'</p><form method="post" action="/save"><button id="save">Save QA value</button></form><form method="post" action="/reset"><button id="reset">Reset QA value</button></form>');}
  r.statusCode=404;r.end();
});
const run=async(cmd,args,timeout=120000)=>(await exec(cmd,args,{env,timeout,maxBuffer:2*1024*1024})).stdout.trim();
const native=(name,...args)=>run(cli,['native','--session',name,...args]);
const call=(...args)=>run(cli,args);
const readback=async()=>{const r=await fetch(origin+'/state',{signal:AbortSignal.timeout(3000)});assert.equal(r.status,200);return r.json();};
// A click can return before the form navigation commits. Observe only; never resubmit.
async function waitState(expected){const until=Date.now()+10000;let actual;do{actual=await readback();if(actual.value===expected.value&&actual.writes===expected.writes)return actual;if(actual.writes>expected.writes)break;await delay(150);}while(Date.now()<until);assert.deepEqual(actual,expected);}
let seq=0;const pending=new Map();
function startClient(){
 child=spawn(cli,['mcp'],{env,stdio:['pipe','pipe','inherit']});
 child.on('error',e=>{for(const p of pending.values())p.reject(e);pending.clear();});
 child.on('exit',(code)=>{for(const p of pending.values())p.reject(Error('MCP exit '+code));pending.clear();});
 createInterface({input:child.stdout,crlfDelay:Infinity}).on('line',line=>{
  let m;try{m=JSON.parse(line);}catch{return;}
  const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);
 });
}
function request(method,params={}){
 const id=++seq;return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{pending.delete(id);reject(Error('MCP timeout: '+method));},150000);
  pending.set(id,{resolve,reject,timer});child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
 });
}
const tool=async(name,args={},allowError=false)=>{
 const result=await request('tools/call',{name:'agent_browser_'+name,arguments:{session,...args}});
 if(!allowError)assert.notEqual(result.isError,true,JSON.stringify(result));
 return result;
};
try{
 const [pack]=JSON.parse(await run('npm',['pack','--json','--pack-destination',dir]));
 await run('npm',['install','--global','--prefix',prefix,'--include=optional',join(dir,pack.filename)],240000);
 cli=join(prefix,'bin','uwee');
 const upstream=await call('native','--version');assert.match(upstream,/0\.45\.0/);
 receipt.checks.install={pack:pack.filename,upstream,globalPrefix:true};
 await run(cli,['setup'],300000);
 receipt.checks.doctor={output:await call('doctor')};
 await new Promise(r=>s.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+s.address().port;
 const input={name:'qa-route',expected:'Ready',routes:[{engine:'http',url:origin+'/state',jsonKey:'value'},{engine:'native',url:origin+'/plain'}]};
 // The browser exact-value fallback uses a separate, read-only document.
 const readServer=createServer((q,r)=>{if(q.url==='/page'){r.setHeader('content-type','text/html');r.end('<main>Ready</main>');}else if(q.url==='/api'){r.setHeader('content-type','application/json');r.end('{"value":"Ready"}');}else{r.statusCode=q.url==='/denied'?403:404;r.end('unavailable');}});
 await new Promise(r=>readServer.listen(0,'127.0.0.1',r));
 try{
  const o='http://127.0.0.1:'+readServer.address().port;
  const task=join(dir,'task.json'),sealed=join(dir,'sealed.json');
  async function route(path){await writeFile(task,JSON.stringify({...input,routes:[{engine:'http',url:o+path,jsonKey:'value'},{engine:'native',url:o+'/page'}]}));await writeFile(sealed,await call('capsule-seal','--file',task));try{return JSON.parse(await call('capsule-run','--file',sealed,'--origin',o));}catch(e){if(e.code===1)return JSON.parse(e.stdout);throw e;}}
  const api=await route('/api'),fallback=await route('/missing'),denied=await route('/denied');
  assert.equal(api.route,'http');assert.equal(api.verified,true);
  assert.equal(fallback.route,'native');assert.equal(fallback.verified,true);assert.equal(fallback.attempts[0].httpStatus,404);
  assert.equal(denied.verified,false);assert.equal(denied.attempts.length,1);assert.equal(denied.attempts[0].error,'authorization_denied');
  receipt.checks.routing={api,fallback,denied};
 }finally{await new Promise(r=>readServer.close(r));}
 startClient();
 const init=await request('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'uwee-independent-acceptance-client',version:'1.0.0'}});
 assert.equal(init.protocolVersion,'2025-11-25');child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
 let names=[],cursor;do{const page=await request('tools/list',cursor?{cursor}:{});names.push(...page.tools.map(t=>t.name));cursor=page.nextCursor;}while(cursor);
 for(const name of ['open','snapshot','click','get_text','close'])assert.ok(names.includes('agent_browser_'+name),name);
 receipt.checks.mcp={server:init.serverInfo,protocol:init.protocolVersion,tools:names.length,client:'independent stdio test process'};
 await tool('open',{url:origin});const snap=await tool('snapshot',{interactive:false});
 assert.match(JSON.stringify(snap),/Save QA value/);
 assert.deepEqual(await readback(),{value:'Ready',writes:0});
 const failure=await tool('click',{selector:'#does-not-exist',timeoutMs:1500},true);
 assert.equal(failure.isError,true,JSON.stringify(failure));
 assert.deepEqual(await readback(),{value:'Ready',writes:0});
 receipt.checks.failure={isError:true,result:failure};
 await tool('click',{selector:'#save'});
 await waitState({value:nonce,writes:1});
 await native(session,'wait','--text',nonce);
 const observed=await native(session,'get','text','#status');assert.equal(observed,nonce);
 await native(session,'reload');assert.equal(await native(session,'get','text','#status'),nonce);
 assert.deepEqual(JSON.parse(await readFile(record,'utf8')),{value:nonce,writes:1});
 receipt.checks.write={before:'Ready',after:nonce,independentHttpReadback:true,independentDiskReadback:true,cliSessionContinuity:true,reloadVerified:true,workspace:'isolated file-backed loopback QA'};
 await tool('close'); // Explicitly end the browser session, then recover from persisted state.
 await tool('open',{url:origin});
 await native(session,'wait','--text',nonce);
 assert.equal(await native(session,'get','text','#status'),nonce);
 assert.deepEqual(await readback(),{value:nonce,writes:1});
 await tool('click',{selector:'#reset'});await waitState({value:'Ready',writes:2});
 assert.deepEqual(JSON.parse(await readFile(record,'utf8')),{value:'Ready',writes:2});
 receipt.checks.recovery={browserSessionReopened:true,rollbackVerified:true,independentDiskReadback:true,finalValue:'Ready',writes:2};
 await tool('close');
 // Live read was separately accepted by the Founder; optional smoke test retains strict validation.
 receipt.checks.live={verified:false,status:'separately_accepted_by_founder',executedInThisRun:false};
 if(process.env.UWEE_CHECK_LIVE==='1'){
 // Read-only navigation may time out after dispatch. Check browser state before any retry.
 const targets=[
  {url:'https://sourcea.app/',hosts:['sourcea.app','www.sourcea.app'],expect:/the next generation of apps starts here[\s\S]*sourcea forge/i},
  {url:'https://buildworkflow.ca/',hosts:['buildworkflow.ca','www.buildworkflow.ca'],expect:/buildworkflow|change order/i},
  {url:'https://earnloop-web-production.up.railway.app/',hosts:['earnloop-web-production.up.railway.app'],expect:/earnloop/i}
 ];
 const liveAttempts=[];receipt.checks.live={verified:false,attempts:liveAttempts};
 for(const target of targets){
  const name=liveSession+'-'+liveAttempts.length;
  const attempt={requestedUrl:target.url,verified:false};liveAttempts.push(attempt);
  try{
   try{await native(name,'open',target.url);}catch(e){attempt.navigationError={message:String(e.stderr||e.message).slice(0,800),code:e.code??null};}
   // Inspect the existing session even if the navigation acknowledgement was lost.
   const until=Date.now()+20000;
   do{
    try{
     const actual=await native(name,'get','url'),title=await native(name,'get','title'),body=await native(name,'get','text','body');
     if(target.hosts.includes(new URL(actual).hostname)&&target.expect.test(body)&&!/\b(?:[45]\d\d\s*[:\-]?\s*(?:bad gateway|service unavailable|gateway timeout|not found|forbidden|internal server error)|cloudflare ray id|application failed to respond|error establishing a database connection)\b/i.test(title+' '+body)){
      const response=await fetch(actual,{redirect:'manual',signal:AbortSignal.timeout(10000)});attempt.httpStatus=response.status;await response.body?.cancel();
      if(!response.ok){attempt.lastObservation={url:actual,title,httpStatus:response.status};break;}
      Object.assign(attempt,{url:actual,title,verified:true,expectedContent:true,readOnly:true});break;
     }
     attempt.lastObservation={url:actual,title};
     if(/\b(?:502|503|504):?\s*(?:bad gateway|service unavailable|gateway timeout)/i.test(title))break;
    }catch(e){attempt.readError={message:String(e.stderr||e.message).slice(0,800),code:e.code??null};}
    await delay(500);
   }while(Date.now()<until);
  }finally{await native(name,'close').catch(()=>{});}
  if(attempt.verified){receipt.checks.live={...attempt,attempts:liveAttempts};break;}
 }
 assert.equal(receipt.checks.live.verified,true,JSON.stringify(liveAttempts));
 }
 receipt.verified=true;
}catch(e){receipt.error={message:String(e.message).slice(0,1000),code:e.code??null};throw e;}
finally{
 if(cli){await native(session,'close').catch(()=>{});await native(liveSession,'close').catch(()=>{});}
 child?.stdin.end();child?.kill();for(const p of pending.values())clearTimeout(p.timer);
 if(s.listening)await new Promise(r=>s.close(r));
 await mkdir(output,{recursive:true});
 if(receipt.verified){const {copyFile}=await import('node:fs/promises');await copyFile(join(dir,receipt.checks.install.pack),join(output,receipt.checks.install.pack));}
 await rm(dir,{recursive:true,force:true});await writeFile(join(output,'external-'+process.platform+'-'+process.arch+'.json'),JSON.stringify(receipt,null,2)+'\n');
 console.log(JSON.stringify(receipt));
}
