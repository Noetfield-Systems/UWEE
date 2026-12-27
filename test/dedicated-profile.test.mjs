import test from 'node:test';import assert from 'node:assert/strict';
import {openDedicatedProfile} from '../src/dedicated-profile.mjs';
const identity={ownerId:'owner',tenantId:'tenant',workspaceId:'workspace',subjectId:'subject'};
const origin='https://github.com',other='https://supabase.com',profileHandle='private-profile';
const request={identity,sessionId:'browser-session',origins:[origin,other],expiresAt:1000,profileHandle};
const vault={handle:profileHandle,identity,isolated:true,osProtected:true,encryptedAtRest:true,defaultChromeProfile:false,cookieExport:false,revoked:false};
const authority={identity,resolveVault:async()=>vault,validateReadApproval:async({approvalHandle})=>approvalHandle==='approved-once'};
const verified={profileHandle,proofRef:'proof',credentialCapture:false,exportedSession:false};
const runtime={openExternalUserHandoff:async({origin})=>({...verified,origin,state:'needs_user_mfa',automationAttached:false}),verifyOrigin:async({origin})=>({...verified,origin,authenticated:true}),readApprovedVisibleText:async({origin})=>({origin,text:'Approved text',credentialCapture:false,exportedSession:false}),revoke:async()=>{}};
test('dedicated profile denies default Chrome, unprotected vault and cross-tenant handle',async()=>{
 for(const v of [{...vault,defaultChromeProfile:true},{...vault,encryptedAtRest:false},{...vault,osProtected:false},{...vault,identity:{...identity,tenantId:'other'}}])await assert.rejects(()=>openDedicatedProfile(request,{authority:{...authority,resolveVault:async()=>v},runtime,now:()=>100}));
});
test('owner-approved external first-login, per-origin MFA/readback and bounded read',async()=>{
 const p=await openDedicatedProfile(request,{authority,runtime,now:()=>100});
 assert.equal(p.status(origin).state,'needs_signin');await assert.rejects(()=>p.read(origin,'approved-once'));
 assert.equal((await p.handoff(origin)).state,'needs_user_mfa');
 assert.equal((await p.verify(origin)).state,'connected');
 assert.equal(p.status(other).state,'needs_signin');
 await assert.rejects(()=>p.read(origin,'other'));
 assert.deepEqual(await p.read(origin,'approved-once'),{origin,text:'Approved text'});
 await p.revoke();assert.equal(p.status(origin).kind,'blocked');
});
test('rejects automation-attached sign-in and wrong-origin or exported proof',async()=>{
 for(const proof of [{...verified,origin,state:'needs_user_mfa',automationAttached:true},{...verified,origin:other,state:'needs_user_mfa',automationAttached:false},{...verified,origin,state:'needs_user_mfa',automationAttached:false,exportedSession:true}]){
 const p=await openDedicatedProfile(request,{authority,runtime:{...runtime,openExternalUserHandoff:async()=>proof},now:()=>100});await assert.rejects(()=>p.handoff(origin));}
});
