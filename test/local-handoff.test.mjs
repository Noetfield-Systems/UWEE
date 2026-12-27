import test from 'node:test';import assert from 'node:assert/strict';
import {Readable,Writable} from 'node:stream';
import {createLocalHandoffBridge,sendNativeHandoff,handoffMcpTools,parseInvitation} from '../src/local-handoff.mjs';
import {allowedExtension,encodeFrame,decodeFrame,handleNativeMessage} from '../src/chrome-native.mjs';
import {serveHandoffMcp} from '../src/handoff-mcp.mjs';
const identity={ownerId:'owner',tenantId:'tenant',workspaceId:'workspace',subjectId:'subject'};
const scope={identity,origin:'https://github.com',tabId:123};
const extensionId='abcdefghijklmnopabcdefghijklmnop',extensionOrigin='chrome-extension://'+extensionId+'/';
const text='Reviewed non-sensitive selection';
const fixture=(invitation,changes={})=>({invitation,origin:scope.origin,tabId:scope.tabId,kind:'text',text,...changes});
test('native frame, extension identity, scoped encrypted receipt and one-time read',async()=>{
 const bridge=await createLocalHandoffBridge(scope);
 try{
  const input=fixture(bridge.invitation()),frame=encodeFrame(input);
  assert.deepEqual(decodeFrame(frame),input);
  const wrong=decodeFrame(await handleNativeMessage({origin:'chrome-extension://'+('a'.repeat(32))+'/',extensionId,frame}));
  assert.equal(wrong.accepted,false);assert.deepEqual(bridge.list(identity),[]);
  const answer=decodeFrame(await handleNativeMessage({origin:extensionOrigin,extensionId,frame}));
  assert.equal(answer.accepted,true);
  assert.equal(bridge.list(identity)[0].receiptId,answer.receiptId);
  assert.ok(!JSON.stringify(bridge.list(identity)).includes(text));
  assert.throws(()=>bridge.list({...identity,tenantId:'other'}));
  const tools=handoffMcpTools(bridge,identity);
  assert.equal(tools.descriptors.length,2);
  assert.throws(()=>tools.call('uwee_read_approved_selection',{receiptId:answer.receiptId,arbitrary:'x'}));
  assert.equal(tools.call('uwee_read_approved_selection',{receiptId:answer.receiptId}).text,text);
  assert.throws(()=>tools.call('uwee_read_approved_selection',{receiptId:answer.receiptId}));
  await assert.rejects(()=>sendNativeHandoff(input));
  assert.ok(!JSON.stringify(bridge.history(identity)).includes(text));
 }finally{bridge.close();}
});
test('denies wrong tab, origin, secret, HTTP origin and invalid framing',async()=>{
 const bridge=await createLocalHandoffBridge(scope);
 try{const invite=bridge.invitation();
 for(const changes of [{tabId:124},{origin:'https://example.com'},{origin:'https://accounts.google.com'}])await assert.rejects(()=>sendNativeHandoff(fixture(invite,changes)));
 const bad=invite.slice(0,-3)+'zzz';await assert.rejects(()=>sendNativeHandoff(fixture(bad)));
 const {port}=parseInvitation(invite),r=await fetch('http://127.0.0.1:'+port+'/handoff',{method:'POST',headers:{Origin:'https://attacker.test','Content-Type':'application/json'},body:'{}'});assert.equal(r.status,403);
 assert.deepEqual(bridge.list(identity),[]);
 assert.throws(()=>decodeFrame(Buffer.alloc(4)));
 assert.equal(allowedExtension(extensionOrigin,extensionId),true);
 assert.equal(allowedExtension(extensionOrigin,'*'),false);
 }finally{bridge.close()}
});
test('revocation and expiry deny further local disclosure',async()=>{
 let now=5000;
 const bridge=await createLocalHandoffBridge({...scope,now:()=>now});
 const invite=bridge.invitation();try{now+=300000;await assert.rejects(()=>sendNativeHandoff(fixture(invite)));assert.deepEqual(bridge.list(identity),[]);assert.throws(()=>bridge.invitation());}finally{bridge.close()}
 const next=await createLocalHandoffBridge(scope);try{const response=await sendNativeHandoff(fixture(next.invitation()));next.revoke(identity);assert.throws(()=>next.consume(identity,response.receiptId));assert.deepEqual(next.list(identity),[]);}finally{next.close()}
});
test('stdio MCP exposes only approved receipt list and one-time read',async()=>{
 const bridge=await createLocalHandoffBridge(scope);
 try{const receipt=await sendNativeHandoff(fixture(bridge.invitation())),requests=[
 {jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18'}},
 {jsonrpc:'2.0',method:'notifications/initialized'},
 {jsonrpc:'2.0',id:2,method:'tools/list'},
 {jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'uwee_approved_tabs',arguments:{}}},
 {jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'uwee_read_approved_selection',arguments:{receiptId:receipt.receiptId}}},
 {jsonrpc:'2.0',id:5,method:'tools/call',params:{name:'uwee_read_approved_selection',arguments:{receiptId:receipt.receiptId}}},
 {jsonrpc:'2.0',id:6,method:'tools/call',params:{name:'create_pairing',arguments:{}}}];
 let output='';const input=Readable.from(requests.map(x=>JSON.stringify(x)+'\n')),out=new Writable({write(c,e,cb){output+=c.toString();cb()}});
 await serveHandoffMcp({bridge,identity,input,output:out});
 const result=Object.fromEntries(output.trim().split('\n').map(x=>{const q=JSON.parse(x);return [q.id,q.result]}));
 assert.deepEqual(result[2].tools.map(t=>t.name),['uwee_approved_tabs','uwee_read_approved_selection']);
 assert.ok(!JSON.stringify(result[3]).includes(text));assert.ok(JSON.stringify(result[4]).includes(text));assert.equal(result[5].isError,true);assert.equal(result[6].isError,true);
 }finally{bridge.close()}
});

test('metadata-only owner grant cannot elevate to content; list only explicitly delivered tab',async()=>{
 const bridge=await createLocalHandoffBridge({...scope,kind:'metadata'});
 try{const invitation=bridge.invitation();await assert.rejects(()=>sendNativeHandoff(fixture(invitation)));
 const receipt=await sendNativeHandoff({invitation,origin:scope.origin,tabId:scope.tabId,kind:'metadata'});
 assert.equal(bridge.list(identity)[0].kind,'metadata');assert.throws(()=>bridge.consume(identity,receipt.receiptId));
 }finally{bridge.close()}
});

test('base64url receipt IDs with leading dash/underscore are valid, without broadening owner IDs',()=>{
 const mock={list:()=>[],consume:(_,receiptId)=>({receiptId})};
 const mcp=handoffMcpTools(mock,identity);
 for(const first of ['-','_','A','9']){
  const receiptId=first+'a'.repeat(31);
  assert.deepEqual(mcp.call('uwee_read_approved_selection',{receiptId}),{receiptId});
 }
 assert.throws(()=>mcp.call('uwee_read_approved_selection',{receiptId:'a'.repeat(31)}));
 assert.throws(()=>handoffMcpTools(mock,{...identity,ownerId:'-invalid'}));
});
