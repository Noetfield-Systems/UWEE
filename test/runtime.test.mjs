import {test} from 'node:test';
import assert from 'node:assert/strict';
import {run,mission,verify} from '../src/index.mjs';
import {compileSkill,replay} from '../src/skill.mjs';
import {fixture} from '../examples/fixture.mjs';
test('reject malformed and credential-bearing missions',()=>{for(const url of ['file:///etc/passwd','https://u:p@example.com','https://example.com/?token=x'])assert.throws(()=>mission({url,expect:'x'}));});
test('reject invalid origin and limits',()=>{assert.throws(()=>mission({url:'https://example.com',expect:'x',origins:['https://other.com']}));assert.throws(()=>mission({url:'https://example.com',expect:'x',maxBytes:0}));});
test('positive, negative, redirect, limit and replay',async()=>{const f=await fixture();try{
 const x={url:f.url,expect:'UWEE verified fixture'};
 const a=await run(x);assert.equal(a.verified,true);assert.match(a.sha256,/^[a-f0-9]{64}$/);assert.equal(a.costUsd,null);
 assert.equal((await run({...x,expect:'absent'})).verified,false);
 assert.equal((await run({...x,url:f.url+'/redirect'})).verified,false);
 assert.equal((await run({...x,url:f.url+'/large',maxBytes:100})).verified,false);
 const b=await replay(compileSkill(x));assert.equal(b.verified,true);assert.equal(b.sha256,a.sha256);
 }finally{await f.close();}});
test('verifier rejects bad bytes and non-2xx',()=>{const m=mission({url:'https://example.com',expect:'x'});assert.equal(verify(m,{text:'x',bytes:2,status:200}),false);assert.equal(verify(m,{text:'x',bytes:1,status:500}),false);});
test('only capable adapters selected; failed adapter falls back',async()=>{const calls=[];const r=await run({url:'https://example.com',expect:'yes'},{adapters:[{id:'skip',supports:()=>false,execute:()=>{throw Error('unexpected');}},{id:'fail',supports:()=>true,execute:()=>{calls.push('fail');throw Error('fail');}},{id:'ok',supports:()=>true,execute:()=>{calls.push('ok');return {text:'yes',bytes:3,status:200};}}]});assert.deepEqual(calls,['fail','ok']);assert.equal(r.verified,true);assert.equal(r.attempts.length,2);});
test('failed verification never emits success digest',async()=>{const r=await run({url:'https://example.com',expect:'yes'},{adapters:[]});assert.equal(r.verified,false);assert.equal(r.sha256,undefined);});
