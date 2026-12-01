import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const exec=promisify(execFile), session='uwee-upstream-'+process.pid;
const server=createServer((q,r)=>{r.setHeader('content-type','text/html');r.end('<!doctype html><title>Upstream fixture</title><button onclick="document.querySelector(\'#status\').textContent=\'Saved via upstream\'">Save</button><p id="status">Ready</p>');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const call=async(...args)=>(await exec(process.execPath,['bin/uwee.mjs','native','--session',session,...args],{timeout:60000})).stdout;
try{
 const version=(await exec(process.execPath,['bin/uwee.mjs','native','--version'])).stdout;assert.match(version,/0\.45\.0/);
 await call('--executable-path',chromium.executablePath(),'open','http://127.0.0.1:'+server.address().port);
 const snap=await call('snapshot');assert.match(snap,/Save/);
 const line=snap.split('\n').find(l=>/Save/.test(l)&&/e\d+/.test(l));assert.ok(line,snap);
 const ref=line.match(/(?:ref=|@)(e\d+)/)?.[1];assert.ok(ref,snap);
 await call('click','@'+ref);assert.match(await call('snapshot'),/Saved via upstream/);
 console.log(JSON.stringify({upstreamVersion:version.trim(),nativeOpen:true,nativeSnapshot:true,nativeClick:true,verifiedOutcome:true}));
}finally{await call('close').catch(()=>{});await new Promise(r=>server.close(r));}
