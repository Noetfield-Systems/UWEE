import test from 'node:test';import assert from 'node:assert/strict';
import {openDedicatedProfile,READ_APPROVAL_MAX_TTL_MS} from '../src/dedicated-profile.mjs';
const identity={ownerId:'owner',tenantId:'tenant',workspaceId:'workspace',subjectId:'subject'};
const origin='https://github.com',other='https://supabase.com',profileHandle='private-profile';
const vault={handle:profileHandle,identity,isolated:true,osProtected:true,encryptedAtRest:true,defaultChromeProfile:false,cookieExport:false,revoked:false};

// Fixture owner authority: the sole issuer in these tests. Its store is
// shared across adapter instances (standing in for durable storage), and
// consume checks-and-marks synchronously with no await in between, which is
// the atomicity a real durable authority must provide. Binding mismatches
// are denied without burning the genuine approval.
function fixtureAuthority(now,{authorityId='owner-authority'}={}){
 const approvals=new Map();let issued=0,consumeCalls=0;
 const authority={
  identity,authorityId,durableAtomicReadApproval:true,
  resolveVault:async()=>vault,
  issue({identity:who=identity,sessionId='browser-session',sessionEpoch,origin:boundOrigin=origin,requestId='req-1',maxChars=4000,ttl=60000,profileHandle:boundProfile=profileHandle}={}){
   const approvalHandle='approval-'+(++issued);
   approvals.set(approvalHandle,{identity:who,sessionId,sessionEpoch,profileHandle:boundProfile,origin:boundOrigin,requestId,maxChars,issuedAt:now(),expiresAt:now()+ttl,consumed:false,revoked:false,receiptRef:null});
   return approvalHandle;
  },
  revokeApproval(approvalHandle){const r=approvals.get(approvalHandle);if(r)r.revoked=true;},
  consumeCalls:()=>consumeCalls,
  async consumeReadApproval({identity:who,sessionId,sessionEpoch,profileHandle:boundProfile,origin:boundOrigin,approvalHandle,request}){
   consumeCalls++;
   const r=approvals.get(approvalHandle);
   const bound=r&&!r.consumed&&!r.revoked&&now()<r.expiresAt
    &&Object.keys(identity).every(k=>r.identity[k]===who?.[k])
    &&r.sessionId===sessionId&&r.sessionEpoch===sessionEpoch&&r.profileHandle===boundProfile
    &&r.origin===boundOrigin&&r.requestId===request?.requestId&&request?.kind==='visible-text'&&r.maxChars===request?.maxChars;
   if(!bound)throw Error('READ_DENIED');
   r.consumed=true;r.receiptRef='receipt-'+approvalHandle;
   return {consumed:true,revoked:false,authorityId,identity:r.identity,sessionId,sessionEpoch,profileHandle:boundProfile,origin:boundOrigin,approvalHandle,requestId:r.requestId,kind:'visible-text',maxChars:r.maxChars,issuedAt:r.issuedAt,consumedAt:now(),expiresAt:r.expiresAt,receiptRef:r.receiptRef};
  },
  async checkConsumedReadApproval({approvalHandle,receiptRef}){
   const r=approvals.get(approvalHandle);
   if(!r||!r.consumed||r.receiptRef!==receiptRef)throw Error('READ_DENIED');
   return {revoked:r.revoked,authorityId,identity:r.identity,sessionId:r.sessionId,sessionEpoch:r.sessionEpoch,profileHandle:r.profileHandle,origin:r.origin,requestId:r.requestId,approvalHandle,receiptRef,expiresAt:r.expiresAt};
  },
 };
 return authority;
}
function fixtureRuntime(hooks={}){
 const runtime={reads:0,
  openExternalUserHandoff:async({origin:o,sessionId})=>({profileHandle,sessionId,origin:o,proofRef:'proof',state:'needs_user_mfa',automationAttached:false,credentialCapture:false,exportedSession:false}),
  verifyOrigin:async({origin:o,sessionId})=>({profileHandle,sessionId,origin:o,proofRef:'proof',authenticated:true,credentialCapture:false,exportedSession:false}),
  readApprovedVisibleText:async({origin:o,sessionId,request,maxChars})=>{
   runtime.reads++;
   if(hooks.onRead)await hooks.onRead();
   return {origin:o,profileHandle,sessionId,requestId:request.requestId,state:'connected',authenticated:true,proofRef:'proof',text:hooks.text??'Approved text',credentialCapture:hooks.credentialCapture??false,exportedSession:false};
  },
  revoke:async()=>{},disconnect:async()=>{},
 };
 return runtime;
}
async function connected(authority,runtime,now,sessionId='browser-session'){
 const p=await openDedicatedProfile({identity,sessionId,origins:[origin,other],expiresAt:now()+3600000,profileHandle},{authority,runtime,now});
 assert.equal(p.status(origin).state,'needs_signin');
 assert.equal((await p.handoff(origin)).state,'needs_user_mfa');
 assert.equal((await p.verify(origin)).state,'connected');
 return p;
}
const approve=(authority,p,{sessionId='browser-session',origin:o=origin,...rest}={})=>
 authority.issue({sessionId,sessionEpoch:p.status(o).sessionEpoch,origin:o,...rest});
const readReq={requestId:'req-1'};

test('dedicated profile denies default Chrome, unprotected vault and cross-tenant handle',async()=>{
 const now=()=>100000,authority=fixtureAuthority(now),runtime=fixtureRuntime();
 const request={identity,sessionId:'browser-session',origins:[origin,other],expiresAt:now()+3600000,profileHandle};
 for(const v of [{...vault,defaultChromeProfile:true},{...vault,encryptedAtRest:false},{...vault,osProtected:false},{...vault,identity:{...identity,tenantId:'other'}}])
  await assert.rejects(()=>openDedicatedProfile(request,{authority:{...authority,resolveVault:async()=>v},runtime,now}));
});

test('absent durable authority and boolean validation fail closed',async()=>{
 const now=()=>100000,runtime=fixtureRuntime();
 const request={identity,sessionId:'browser-session',origins:[origin],expiresAt:now()+3600000,profileHandle};
 // Legacy repeatable boolean validator only: no atomic consume, no open.
 await assert.rejects(()=>openDedicatedProfile(request,{authority:{identity,resolveVault:async()=>vault,validateReadApproval:async()=>true},runtime,now}));
 // Non-durable consume declaration is not enough.
 const authority=fixtureAuthority(now);
 await assert.rejects(()=>openDedicatedProfile(request,{authority:{...authority,durableAtomicReadApproval:false},runtime,now}));
 // A truthy boolean returned from consume is not consumed proof.
 const booleanAuthority=fixtureAuthority(now);booleanAuthority.consumeReadApproval=async()=>true;
 const p=await connected(booleanAuthority,runtime,now);
 await assert.rejects(()=>p.read(origin,'approval-1',readReq));
 assert.equal(runtime.reads,0);
 // Proof issued by a different authority than the configured sole issuer.
 const foreign=fixtureAuthority(now);const genuine=foreign.consumeReadApproval.bind(foreign);
 foreign.consumeReadApproval=async args=>({...await genuine(args),authorityId:'foreign-authority'});
 const p2=await connected(foreign,runtime,now);
 await assert.rejects(()=>p2.read(origin,approve(foreign,p2),readReq));
 assert.equal(runtime.reads,0);
});

test('genuine owner approval reads once; replay and wrong selected request denied',async()=>{
 const now=()=>100000,authority=fixtureAuthority(now),runtime=fixtureRuntime();
 const p=await connected(authority,runtime,now);
 const approval=approve(authority,p);
 // Approval is bound to one selected request; a different request is
 // denied without burning the genuine approval.
 await assert.rejects(()=>p.read(origin,approval,{requestId:'req-2'}));
 assert.equal(runtime.reads,0);
 assert.deepEqual(await p.read(origin,approval,readReq),{origin,text:'Approved text'});
 assert.equal(runtime.reads,1);
 await assert.rejects(()=>p.read(origin,approval,readReq));
 assert.equal(runtime.reads,1);
 // No approval / no selected request never reaches the runtime.
 await assert.rejects(()=>p.read(origin,approve(authority,p),undefined));
 assert.equal(runtime.reads,1);
 await p.revoke();assert.equal(p.status(origin).kind,'blocked');
 await assert.rejects(()=>p.read(origin,approve(authority,p),readReq));
});

test('concurrent same approval across two adapter instances succeeds exactly once',async()=>{
 const now=()=>100000,authority=fixtureAuthority(now),runtime=fixtureRuntime();
 const p1=await connected(authority,runtime,now);
 const p2=await connected(authority,runtime,now);
 const approval=approve(authority,p1);
 const results=await Promise.allSettled([p1.read(origin,approval,readReq),p2.read(origin,approval,readReq)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(results.filter(r=>r.status==='rejected').length,1);
 assert.equal(runtime.reads,1);
 // Sequential replay through the other instance is also denied.
 await assert.rejects(()=>p2.read(origin,approval,readReq));
 assert.equal(runtime.reads,1);
});

test('foreign tenant, origin, session and epoch approvals are denied',async()=>{
 const now=()=>100000,authority=fixtureAuthority(now),runtime=fixtureRuntime();
 const p=await connected(authority,runtime,now);
 await p.verify(other);
 const approval=approve(authority,p);
 // Foreign session instance cannot spend it, and does not burn it.
 const foreignSession=await connected(authority,runtime,now,'other-session');
 await assert.rejects(()=>foreignSession.read(origin,approval,readReq));
 // Exact-origin binding: the github approval cannot read supabase.
 await assert.rejects(()=>p.read(other,approval,readReq));
 // Foreign tenant approval cannot be spent by this identity.
 const foreignTenant=authority.issue({identity:{...identity,tenantId:'other'},sessionEpoch:p.status(origin).sessionEpoch});
 await assert.rejects(()=>p.read(origin,foreignTenant,readReq));
 // Stale epoch (issued for a previous connected period) is denied.
 const staleEpoch=authority.issue({sessionEpoch:p.status(origin).sessionEpoch+'-obsolete'});
 await assert.rejects(()=>p.read(origin,staleEpoch,readReq));
 assert.equal(runtime.reads,0);
 assert.deepEqual(await p.read(origin,approval,readReq),{origin,text:'Approved text'});
 assert.equal(runtime.reads,1);
});

test('stale expiry, over-long expiry and expiry during in-flight read are denied',async()=>{
 let clock=100000;const now=()=>clock;
 const authority=fixtureAuthority(now),runtime=fixtureRuntime();
 const p=await connected(authority,runtime,now);
 const stale=approve(authority,p,{ttl:60000});
 clock+=60001;
 await assert.rejects(()=>p.read(origin,stale,readReq));
 const longLived=approve(authority,p,{ttl:READ_APPROVAL_MAX_TTL_MS+1});
 await assert.rejects(()=>p.read(origin,longLived,readReq));
 assert.equal(runtime.reads,0);
 // Approval expires while the runtime read is in flight: no text returns.
 const slowRuntime=fixtureRuntime({onRead:async()=>{clock+=60001;}});
 const p2=await connected(authority,slowRuntime,now,'second-session');
 const expiring2=approve(authority,p2,{sessionId:'second-session',ttl:60000});
 await assert.rejects(()=>p2.read(origin,expiring2,readReq));
 assert.equal(slowRuntime.reads,1);
});

test('MFA transition during in-flight read prevents return and invalidates prior approvals',async()=>{
 const now=()=>100000,authority=fixtureAuthority(now);
 let p,raced=false;const runtime=fixtureRuntime({onRead:async()=>{if(!raced){raced=true;await p.handoff(origin);}}});
 p=await connected(authority,runtime,now);
 const preMfaApproval=approve(authority,p,{requestId:'req-2'});
 await assert.rejects(()=>p.read(origin,approve(authority,p),readReq));
 assert.equal(p.status(origin).state,'needs_user_mfa');
 // No read while MFA is pending, even with an unconsumed approval.
 await assert.rejects(()=>p.read(origin,preMfaApproval,{requestId:'req-2'}));
 assert.equal((await p.verify(origin)).state,'connected');
 // Reconnect starts a new epoch: the pre-MFA approval is dead, a fresh
 // approval for the new connected period succeeds exactly once.
 await assert.rejects(()=>p.read(origin,preMfaApproval,{requestId:'req-2'}));
 const fresh=approve(authority,p);
 assert.deepEqual(await p.read(origin,fresh,readReq),{origin,text:'Approved text'});
 await assert.rejects(()=>p.read(origin,fresh,readReq));
});

test('session change during authority consume prevents the runtime read',async()=>{
 const now=()=>100000,authority=fixtureAuthority(now),runtime=fixtureRuntime();
 const p=await connected(authority,runtime,now);
 const genuine=authority.consumeReadApproval.bind(authority);
 authority.consumeReadApproval=async args=>{const proof=await genuine(args);await p.handoff(origin);return proof;};
 await assert.rejects(()=>p.read(origin,approve(authority,p),readReq));
 assert.equal(runtime.reads,0);
 assert.equal(p.status(origin).state,'needs_user_mfa');
});

test('revocation, approval revocation and disconnect during in-flight read prevent return',async()=>{
 const now=()=>100000;
 { // session revoke during runtime
  const authority=fixtureAuthority(now);let p;
  const runtime=fixtureRuntime({onRead:async()=>{await p.revoke();}});
  p=await connected(authority,runtime,now);
  await assert.rejects(()=>p.read(origin,approve(authority,p),readReq));
  assert.equal(p.status(origin).kind,'blocked');
 }
 { // approval revoked at the authority during runtime
  const authority=fixtureAuthority(now);let approval;
  const runtime=fixtureRuntime({onRead:async()=>{authority.revokeApproval(approval);}});
  const p=await connected(authority,runtime,now);
  approval=approve(authority,p);
  await assert.rejects(()=>p.read(origin,approval,readReq));
 }
 { // disconnect during runtime
  const authority=fixtureAuthority(now);let p;
  const runtime=fixtureRuntime({onRead:async()=>{await p.disconnect();}});
  p=await connected(authority,runtime,now);
  await assert.rejects(()=>p.read(origin,approve(authority,p),readReq));
  assert.equal(p.status(origin).reason,'SESSION_DISCONNECTED');
 }
});

test('disconnect and restart: old approvals never reusable, fresh session approval works once',async()=>{
 const now=()=>100000,authority=fixtureAuthority(now),runtime=fixtureRuntime();
 const p1=await connected(authority,runtime,now);
 const unconsumed=approve(authority,p1,{requestId:'req-2'});
 const consumed=approve(authority,p1);
 assert.deepEqual(await p1.read(origin,consumed,readReq),{origin,text:'Approved text'});
 await p1.disconnect();await p1.disconnect();
 await assert.rejects(()=>p1.read(origin,unconsumed,{requestId:'req-2'}));
 await assert.rejects(()=>p1.verify(origin));
 await assert.rejects(()=>p1.handoff(origin));
 // Restart/reconnect is a new session sharing the durable authority:
 // neither the consumed nor the unconsumed old-session approval works.
 const p2=await connected(authority,runtime,now,'restarted-session');
 await assert.rejects(()=>p2.read(origin,consumed,readReq));
 await assert.rejects(()=>p2.read(origin,unconsumed,{requestId:'req-2'}));
 const fresh=approve(authority,p2,{sessionId:'restarted-session'});
 assert.deepEqual(await p2.read(origin,fresh,readReq),{origin,text:'Approved text'});
 await assert.rejects(()=>p2.read(origin,fresh,readReq));
 assert.equal(runtime.reads,2);
});

test('bounded selected text and runtime proof are enforced',async()=>{
 const now=()=>100000,authority=fixtureAuthority(now);
 const longRuntime=fixtureRuntime({text:'x'.repeat(50)});
 const p=await connected(authority,longRuntime,now);
 await assert.rejects(()=>p.read(origin,approve(authority,p,{maxChars:10}),{requestId:'req-1',maxChars:10}));
 const captureRuntime=fixtureRuntime({credentialCapture:true});
 const p2=await connected(authority,captureRuntime,now,'capture-session');
 await assert.rejects(()=>p2.read(origin,approve(authority,p2,{sessionId:'capture-session'}),readReq));
 // Selected request above the hard cap is denied before consume.
 const before=authority.consumeCalls();
 await assert.rejects(()=>p.read(origin,approve(authority,p,{maxChars:4000}),{requestId:'req-1',maxChars:4001}));
 assert.equal(authority.consumeCalls(),before);
});

test('rejects automation-attached sign-in and wrong-origin or exported proof',async()=>{
 const now=()=>100000,authority=fixtureAuthority(now),runtime=fixtureRuntime();
 const base={profileHandle,sessionId:'browser-session',proofRef:'proof',state:'needs_user_mfa',automationAttached:false,credentialCapture:false,exportedSession:false};
 for(const proof of [{...base,origin,automationAttached:true},{...base,origin:other},{...base,origin,exportedSession:true}]){
  const p=await openDedicatedProfile({identity,sessionId:'browser-session',origins:[origin,other],expiresAt:now()+3600000,profileHandle},
   {authority,runtime:{...runtime,openExternalUserHandoff:async()=>proof},now});
  await assert.rejects(()=>p.handoff(origin));
 }
});

test('same logical session ID reopened with fresh instance epoch rejects unconsumed old approval',async()=>{
 const now=()=>100000,authority=fixtureAuthority(now),runtime=fixtureRuntime();
 const first=await connected(authority,runtime,now);
 const old=approve(authority,first);
 const epoch=first.status(origin).sessionEpoch;
 await first.disconnect();
 const restarted=await connected(authority,runtime,now);
 assert.notEqual(restarted.status(origin).sessionEpoch,epoch);
 await assert.rejects(()=>restarted.read(origin,old,readReq));
 assert.equal(runtime.reads,0);
 const fresh=approve(authority,restarted);
 const replay=await Promise.allSettled([restarted.read(origin,fresh,readReq),restarted.read(origin,fresh,readReq)]);
 assert.equal(replay.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(runtime.reads,1);
});
test('external handoff pending immediately blocks reads and invalidates previous epoch',async()=>{
 const now=()=>100000,authority=fixtureAuthority(now),runtime=fixtureRuntime();
 const p=await connected(authority,runtime,now);
 const old=approve(authority,p);
 const original=runtime.openExternalUserHandoff;
 let release,entered;
 const enteredPromise=new Promise(r=>entered=r);
 const held=new Promise(r=>release=r);
 runtime.openExternalUserHandoff=async args=>{entered();await held;return original(args)};
 const pending=p.handoff(origin);
 await enteredPromise;
 assert.equal(p.status(origin).kind,'blocked');
 await assert.rejects(()=>p.read(origin,old,readReq));
 assert.equal(runtime.reads,0);
 await assert.rejects(()=>p.verify(origin));
 release();await pending;
 await p.verify(origin);
 await assert.rejects(()=>p.read(origin,old,readReq));
 assert.deepEqual(await p.read(origin,approve(authority,p),readReq),{origin,text:'Approved text'});
});
test('failed handoff does not restore old connected permission',async()=>{
 const now=()=>100000,authority=fixtureAuthority(now),runtime=fixtureRuntime();
 const p=await connected(authority,runtime,now),old=approve(authority,p);
 runtime.openExternalUserHandoff=async()=>{throw Error('external failed')};
 await assert.rejects(()=>p.handoff(origin));
 assert.equal(p.status(origin).kind,'blocked');
 await assert.rejects(()=>p.read(origin,old,readReq));
 assert.equal(runtime.reads,0);
 await p.verify(origin);
 await assert.rejects(()=>p.read(origin,old,readReq));
 assert.deepEqual(await p.read(origin,approve(authority,p),readReq),{origin,text:'Approved text'});
});
