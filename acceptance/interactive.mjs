import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const exec=promisify(execFile),server=createServer((q,r)=>{r.setHeader('content-type','text/html');r.end('<!doctype html><title>Interactive fixture</title><h1>Order form</h1><label>Company <input id="company"></label><button onclick="document.querySelector(\'#status\').textContent=\'Saved: \'+document.querySelector(\'#company\').value">Save</button><div id="status"></div>');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port,dir=await mkdtemp(join(tmpdir(),'uwee-interactive-')),a='ci-a-'+process.pid,b='ci-b-'+process.pid;
const call=async(session,...args)=>JSON.parse((await exec(process.execPath,['bin/uwee.mjs','browser',...args,'--session',session],{timeout:100000})).stdout);
try{
 await call(a,'open',url);await call(b,'open',url);
 let s=await call(a,'snapshot');const input=s.elements.find(e=>e.tag==='input');assert.ok(input);await call(a,'fill',input.ref,'UWEE');
 await assert.rejects(call(a,'click',input.ref));
 s=await call(a,'snapshot');const btn=s.elements.find(e=>e.name==='Save');assert.ok(btn);await call(a,'click',btn.ref);
 assert.equal((await call(a,'verify','Saved: UWEE')).verified,true);
 assert.doesNotMatch((await call(b,'text')).text,/Saved: UWEE/);
 const file=join(dir,'page.png');await call(a,'screenshot',file);assert.ok((await stat(file)).size>100);
 await assert.rejects(call(a,'open','https://example.com'));await assert.rejects(call(a,'verify','missing marker'));
 await call(a,'close');await call(b,'close');
 console.log(JSON.stringify({interactive:true,persistentAcrossCommands:true,isolatedSessions:true,staleRefRejected:true,scopeRejected:true,negativeOracleRejected:true,screenshot:true}));
}finally{await Promise.allSettled([call(a,'close'),call(b,'close')]);await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
