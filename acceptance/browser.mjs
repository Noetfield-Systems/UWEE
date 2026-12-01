import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {run} from '../src/index.mjs';
const s=createServer((q,r)=>{r.setHeader('content-type','text/html');r.end('<!doctype html><body><div id="result"></div><script>document.querySelector("#result").textContent=["dynamic","result"].join(" ");</script></body>');});
await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));
try{
 const url='http://127.0.0.1:'+s.address().port;
 const input={url,expect:'dynamic result',timeoutMs:15000};
 const http=await run(input);assert.equal(http.verified,false);
 const browser=await run({...input,mode:'browser'});assert.equal(browser.verified,true);assert.equal(browser.attempts[0].adapter,'chromium');
 const negative=await run({...input,mode:'browser',expect:'not present'});assert.equal(negative.verified,false);
 console.log(JSON.stringify({http,browser,negative},null,2));
}finally{await new Promise(resolve=>{s.close(resolve);s.closeAllConnections();});}
