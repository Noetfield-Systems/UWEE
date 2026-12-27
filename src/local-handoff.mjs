import {createServer} from 'node:http';
import {randomBytes,createCipheriv,createDecipheriv,createHmac} from 'node:crypto';
import {exactHttpsOrigin} from './access-route.mjs';
const b64=x=>Buffer.from(x).toString('base64url'),id=()=>b64(randomBytes(24));
const MAX=24000,TTL=300000;
const validID=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}$/.test(x);
const receiptID=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{32}$/.test(x);
const keyFields=['ownerId','tenantId','workspaceId','subjectId'];
const validIdentity=x=>x&&keyFields.every(k=>validID(x[k]));
const same=(a,b)=>validIdentity(a)&&validIdentity(b)&&keyFields.every(k=>a[k]===b[k]);
const fixedKeys=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys.sort().join(',');
const validText=x=>typeof x==='string'&&x.trim().length>0&&x.length<=4000&&!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(x);
const derive=(key,direction)=>createHmac('sha256',key).update('uwee-browser-handoff-v1:'+direction).digest();
function seal(value,key,direction){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',derive(key,direction),iv);
 cipher.setAAD(Buffer.from('uwee-browser-handoff-v1:'+direction));
 const data=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
 return {iv:b64(iv),data:b64(data),tag:b64(cipher.getAuthTag())};
}
function open(box,key,direction){
 if(!fixedKeys(box,['iv','data','tag'])||![box.iv,box.data,box.tag].every(s=>typeof s==='string'&&/^[A-Za-z0-9_-]+$/.test(s))||box.data.length>MAX)throw Error('INVALID_ENVELOPE');
 const iv=Buffer.from(box.iv,'base64url'),tag=Buffer.from(box.tag,'base64url');
 if(iv.length!==12||tag.length!==16)throw Error('INVALID_ENVELOPE');
 const cipher=createDecipheriv('aes-256-gcm',derive(key,direction),iv);
 cipher.setAAD(Buffer.from('uwee-browser-handoff-v1:'+direction));cipher.setAuthTag(tag);
 return JSON.parse(Buffer.concat([cipher.update(Buffer.from(box.data,'base64url')),cipher.final()]).toString('utf8'));
}
export function parseInvitation(value){
 if(typeof value!=='string'||value.length>150)throw Error('INVALID_INVITATION');
 const m=/^uwee1\.([1-9][0-9]{0,4})\.([A-Za-z0-9_-]{32})\.([A-Za-z0-9_-]{43})$/.exec(value);
 if(!m||+m[1]<1024||+m[1]>65535)throw Error('INVALID_INVITATION');
 return {port:+m[1],pairId:m[2],key:Buffer.from(m[3],'base64url')};
}
const envelope=(message,key)=>seal(message,key,'request');
const safeOrigin=v=>exactHttpsOrigin(v)&&!['https://accounts.google.com','https://login.microsoftonline.com','https://id.apple.com'].includes(v);
export async function createLocalHandoffBridge({identity,origin,tabId,kind='text',now=Date.now}){
 if(!validIdentity(identity)||!safeOrigin(origin)||!Number.isInteger(tabId)||tabId<1||!['text','metadata'].includes(kind)||typeof now!=='function')throw Error('INVALID_OWNER_GRANT');
 const owner=Object.fromEntries(keyFields.map(k=>[k,identity[k]]));
 const pairId=id(),key=randomBytes(32),expiresAt=now()+TTL;
 let used=false,revoked=false,receipt=null,closed=false;
 const audit=[];
 const record=(event,receiptId=null)=>{audit.push(Object.freeze({event,origin,tabId,kind,receiptId,at:now()}));};
 const available=()=>!closed&&!revoked&&now()<expiresAt;
 const guard=who=>{if(!same(owner,who))throw Error('OWNER_SCOPE_DENIED')};
 record('pairing_created');
 const server=createServer(async(req,res)=>{
  const finish=(code,body)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body));};
  try{
   if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.host!=='127.0.0.1:'+server.address().port||req.headers.origin!==undefined||req.method!=='POST'||req.url!=='/handoff'||req.headers['content-type']!=='application/json'||!available()||used){req.resume();finish(403,{error:'DENIED'});return}
   let bytes=0,chunks=[];
   for await(const chunk of req){bytes+=chunk.length;if(bytes>MAX){finish(413,{error:'DENIED'});return;}chunks.push(chunk)}
   const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(!fixedKeys(body,['pairId','box'])||body.pairId!==pairId)throw Error('DENIED');
   const payload=open(body.box,key,'request');
   if(!fixedKeys(payload,['action','origin','tabId','kind','nonce',...(kind==='text'?['text']:[])])||payload.action!=='approved_handoff'||payload.origin!==origin||payload.tabId!==tabId||payload.kind!==kind||(kind==='text'&&!validText(payload.text))||typeof payload.nonce!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(payload.nonce)||!available()||used)throw Error('DENIED');
   // In-memory check and consume are atomic within this process. No retry can
   // duplicate a receipt; no agent can create a new pairing via MCP.
   used=true;
   receipt={id:id(),origin,tabId,kind,...(kind==='text'?{text:payload.text}:{}),expiresAt,consumed:false};
   record('selection_received',receipt.id);
   finish(200,{box:seal({nonce:payload.nonce,receiptId:receipt.id,origin,tabId,kind,accepted:true},key,'response')});
  }catch{if(!res.headersSent)finish(403,{error:'DENIED'});}
 });
 server.requestTimeout=10000;server.headersTimeout=5000;
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 const timer=setTimeout(()=>{revoked=true;receipt=null;key.fill(0);record('expired');server.close();},TTL);timer.unref();
 const clear=()=>{receipt=null;key.fill(0);clearTimeout(timer);server.close();};
 const list=who=>{guard(who);if(!available()||!receipt||receipt.consumed)return [];const {id,origin,tabId,kind,expiresAt}=receipt;return [{receiptId:id,origin,tabId,kind,expiresAt}]};
 const consume=(who,receiptId)=>{guard(who);if(!available()||!receipt||receipt.consumed||receipt.id!==receiptId||receipt.kind!=='text')throw Error('RECEIPT_DENIED');const {id,origin,tabId,text}=receipt;receipt.consumed=true;receipt.text='';record('selection_consumed',id);return {receiptId:id,origin,tabId,text}};
 return Object.freeze({
  // Only owner-controlled local UI receives this, never a callable MCP tool.
  invitation:()=>{if(!available()||used)throw Error('PAIRING_UNAVAILABLE');return 'uwee1.'+server.address().port+'.'+pairId+'.'+b64(key)},
  list,consume,
  history:who=>{guard(who);return [...audit]},
  revoke:who=>{guard(who);if(!revoked&&!closed){revoked=true;record('revoked');clear()}},
  close:()=>{if(!closed){closed=true;record('closed');clear()}},
 });
}
export async function sendNativeHandoff(message,{fetchImpl=fetch}={}){
 const kind=message?.kind;
 if(!['text','metadata'].includes(kind)||!fixedKeys(message,['invitation','origin','tabId','kind',...(kind==='text'?['text']:[])])||!safeOrigin(message.origin)||!Number.isInteger(message.tabId)||message.tabId<1||(kind==='text'&&!validText(message.text)))throw Error('HANDOFF_DENIED');
 const {port,pairId,key}=parseInvitation(message.invitation),nonce=id();
 try{
  const r=await fetchImpl('http://127.0.0.1:'+port+'/handoff',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({pairId,box:envelope({action:'approved_handoff',origin:message.origin,tabId:message.tabId,kind,...(kind==='text'?{text:message.text}:{}),nonce},key)}),signal:AbortSignal.timeout(6000)});
  if(!r.ok)throw Error('HANDOFF_DENIED');
  const body=await r.json(),answer=open(body.box,key,'response');
  if(!fixedKeys(answer,['nonce','receiptId','origin','tabId','kind','accepted'])||answer.nonce!==nonce||answer.accepted!==true||answer.origin!==message.origin||answer.tabId!==message.tabId||answer.kind!==kind||!receiptID(answer.receiptId))throw Error('HANDOFF_DENIED');
  return {accepted:true,receiptId:answer.receiptId};
 }finally{key.fill(0)}
}
export function handoffMcpTools(bridge,identity){
 if(!validIdentity(identity))throw Error('OWNER_SCOPE_DENIED');
 const call=(name,args={})=>{
  if(name==='uwee_approved_tabs'&&fixedKeys(args,[]))return bridge.list(identity);
  if(name==='uwee_read_approved_selection'&&fixedKeys(args,['receiptId'])&&receiptID(args.receiptId))return bridge.consume(identity,args.receiptId);
  throw Error('TOOL_ARGUMENT_DENIED');
 };
 return {descriptors:[
  {name:'uwee_approved_tabs',description:'List only currently approved and delivered Chrome handoff receipts',inputSchema:{type:'object',properties:{},additionalProperties:false}},
  {name:'uwee_read_approved_selection',description:'Read one exact, user-approved selection once; no browsing or cookie access',inputSchema:{type:'object',properties:{receiptId:{type:'string'}},required:['receiptId'],additionalProperties:false}}
 ],call};
}
