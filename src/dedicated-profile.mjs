// Private desktop host adapter contract: a profile vault/real browser runtime
// must exist and attest all properties before the session can be opened.
// The model never receives a profile directory or an OAuth token.
import {createSession,transitionSession,sessionAccess} from './agent-session.mjs';
const keys=['ownerId','tenantId','workspaceId','subjectId'];
const key=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}$/.test(x);
const same=(a,b)=>a&&b&&keys.every(k=>key(a[k])&&a[k]===b[k]);
const disallowedProof=x=>x?.automationAttached!==false||x?.credentialCapture!==false||x?.exportedSession!==false;
export async function openDedicatedProfile({identity,sessionId,origins,expiresAt,profileHandle},{authority,runtime,now=Date.now}={}){
 if(!authority||typeof authority.resolveVault!=='function'||!runtime||typeof runtime.openExternalUserHandoff!=='function'||typeof runtime.verifyOrigin!=='function'||typeof runtime.readApprovedVisibleText!=='function'||typeof runtime.revoke!=='function'||!same(identity,authority.identity)||!key(profileHandle))throw Error('AUTHORIZED_VAULT_REQUIRED');
 let session=createSession({id:sessionId,identity,origins,expiresAt},{now:now()});
 const vault=await authority.resolveVault(profileHandle);
 if(!vault||vault.handle!==profileHandle||!same(vault.identity,identity)||vault.isolated!==true||vault.osProtected!==true||vault.encryptedAtRest!==true||vault.defaultChromeProfile!==false||vault.cookieExport!==false||vault.revoked!==false)throw Error('DEDICATED_PROFILE_REQUIRED');
 const requireLive=()=>{if(session.revoked||session.expiresAt<=now())throw Error('SESSION_REVOKED_OR_EXPIRED')};
 return Object.freeze({
  status(origin){return sessionAccess(session,{identity,origin},{now:now()})},
  // Actual user interaction takes place in an official external browser
  // with automation isolated/disconnected; no agent receives login prompts.
  async handoff(origin){
   requireLive();
   const read=sessionAccess(session,{identity,origin},{now:now()});
   if(read.kind!=='secure-user-handoff')throw Error('HANDOFF_DENIED');
   const proof=await runtime.openExternalUserHandoff({profileHandle,origin,sessionId});
   requireLive();
   if(!proof||proof.origin!==origin||proof.profileHandle!==profileHandle||!key(proof.proofRef)||disallowedProof(proof)||!['needs_signin','needs_user_mfa'].includes(proof.state))throw Error('HANDOFF_PROOF_REQUIRED');
   const next=transitionSession(session,{identity,state:proof.state,origin,actor:'verified_browser_runtime',proofRef:proof.proofRef},{now:now()});
   session=next.session;return next.receipt;
  },
  async verify(origin){
   requireLive();
   if(!session.origins.includes(origin))throw Error('ORIGIN_DENIED');
   const proof=await runtime.verifyOrigin({profileHandle,origin,sessionId});
   requireLive();
   if(!proof||proof.origin!==origin||proof.profileHandle!==profileHandle||!key(proof.proofRef)||proof.authenticated!==true||proof.credentialCapture!==false||proof.exportedSession!==false)throw Error('ORIGIN_VERIFICATION_REQUIRED');
   const next=transitionSession(session,{identity,state:'connected',origin,actor:'verified_browser_runtime',proofRef:proof.proofRef},{now:now()});session=next.session;return next.receipt;
  },
  async read(origin,approvalHandle){
   requireLive();
   if(sessionAccess(session,{identity,origin},{now:now()}).kind!=='agent-browser-read'||!key(approvalHandle)||typeof authority.validateReadApproval!=='function')throw Error('READ_DENIED');
   const approved=await authority.validateReadApproval({identity,sessionId,profileHandle,origin,approvalHandle});
   if(approved!==true)throw Error('READ_DENIED');
   requireLive();
   const result=await runtime.readApprovedVisibleText({profileHandle,origin,sessionId,approvalHandle,maxChars:4000});
   requireLive();
   if(result?.origin!==origin||typeof result.text!=='string'||result.text.length>4000||result.credentialCapture!==false||result.exportedSession!==false)throw Error('READ_DENIED');
   return {origin,text:result.text};
  },
  async revoke(){
   if(session.revoked)return;
   session={...session,revoked:true,originStates:Object.fromEntries(session.origins.map(o=>[o,'revoked']))};
   // Revocation fails closed even if the runtime cleanup fails.
   await runtime.revoke({profileHandle,sessionId});
  }
 });
}
