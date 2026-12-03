import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {sealCapsule,executeCapsule} from '../src/capsule.mjs';
test('explicit HTTP authorization denial is not retried via browser',async()=>{
 const s=createServer((q,r)=>{r.statusCode=403;r.end('Denied');});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));const o='http://127.0.0.1:'+s.address().port;
 try{const c=sealCapsule({name:'denial',expected:'ready',routes:[{engine:'http',url:o+'/api'},{engine:'native',url:o+'/page'}]});
 const r=await executeCapsule(c,{allowedOrigins:[o]});assert.equal(r.verified,false);assert.equal(r.attempts.length,1);assert.equal(r.attempts[0].error,'authorization_denied');assert.equal(r.attempts[0].httpStatus,403);
 }finally{await new Promise(r=>s.close(r));}
});
