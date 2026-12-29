// Private desktop host adapter contract: a profile vault/real browser runtime
// must exist and attest all properties before the session can be opened.
// The model never receives a profile directory or an OAuth token.
//
// Read approval contract (owner authority is the sole issuer):
// - The authority must be durable and consume atomically: it declares
//   durableAtomicReadApproval === true, a stable authorityId, and provides
//   consumeReadApproval + checkConsumedReadApproval. An authority that only
//   validates (e.g. a repeatable boolean validateReadApproval) is rejected:
//   absent durable authority fails closed, and a truthy boolean is never
//   accepted as consumed proof.
// - consumeReadApproval atomically marks one opaque approval consumed and
//   returns a proof object bound to identity, profileHandle, sessionId,
//   sessionEpoch, exact origin and one selected visible-text request
//   (requestId + maxChars), with issuedAt/consumedAt/expiresAt spanning at
//   most READ_APPROVAL_MAX_TTL_MS. Replay, including concurrent replay
//   through another adapter instance sharing the authority, must be denied
//   by the authority's atomic consume, not by per-instance memory.
// - sessionEpoch includes a fresh cryptographic adapter-instance nonce and changes
//   before and after every per-origin transition, so an
//   approval issued before sign-in/MFA, disconnect or reconnect cannot be
//   consumed after it. Approvals are issued against status(origin).sessionEpoch.
// - After every await (authority consume, runtime read, revocation check)
//   the adapter rechecks session generation, epoch, connected state and
//   expiry before returning text; revocation or a sign-in/MFA transition
//   during an in-flight read prevents the text from being returned.
import {createSession,transitionSession,sessionAccess} from './agent-session.mjs';
export const READ_APPROVAL_MAX_TTL_MS=300000;
export const READ_MAX_CHARS=4000;
const keys=['ownerId','tenantId','workspaceId','subjectId'];
const key=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}$/.test(x);
const same=(a,b)=>a&&b&&keys.every(k=>key(a[k])&&a[k]===b[k]);
const disallowedProof=x=>x?.automationAttached!==false||x?.credentialCapture!==false||x?.exportedSession!==false;
const durableAuthority=a=>a&&key(a.authorityId)&&a.durableAtomicReadApproval===true&&typeof a.resolveVault==='function'&&typeof a.consumeReadApproval==='function'&&typeof a.checkConsumedReadApproval==='function';
export async function openDedicatedProfile({identity,sessionId,origins,expiresAt,profileHandle},{authority,runtime,now=Date.now}={}){
 if(!durableAuthority(authority)||!runtime||typeof runtime.openExternalUserHandoff!=='function'||typeof runtime.verifyOrigin!=='function'||typeof runtime.readApprovedVisibleText!=='function'||typeof runtime.revoke!=='function'||!same(identity,authority.identity)||!key(profileHandle))throw Error('AUTHORIZED_VAULT_REQUIRED');
 let session=createSession({id:sessionId,identity,origins,expiresAt},{now:now()});
 const vault=await authority.resolveVault(profileHandle);
 if(!vault||vault.handle!==profileHandle||!same(vault.identity,identity)||vault.isolated!==true||vault.osProtected!==true||vault.encryptedAtRest!==true||vault.defaultChromeProfile!==false||vault.cookieExport!==false||vault.revoked!==false)throw Error('DEDICATED_PROFILE_REQUIRED');
 // generation changes on any session transition/revoke/disconnect, so an
 // in-flight operation can detect that the world moved during its awaits.
 // epochs are per origin and bind read approvals to one connected period.
 let generation=0,closed=false;
 const instanceNonce=crypto.randomUUID();
 const epochs=Object.fromEntries(session.origins.map(o=>[o,0]));
 const epochOf=origin=>Object.hasOwn(epochs,origin)?instanceNonce+':'+epochs[origin]:null;
 // Block as soon as a transition is requested, not when a potentially slow
 // external runtime finally returns its proof. A failed transition remains
 // blocked until a subsequent independently verified handoff or verify.
 let transitionInProgress=false;
 const blockedOrigins=new Set();
 const requireLive=()=>{if(closed||session.revoked||session.expiresAt<=now())throw Error('SESSION_REVOKED_OR_EXPIRED')};
 const requireConnected=(origin,generationAtStart,epochAtStart)=>{
  requireLive();
  if(transitionInProgress||blockedOrigins.has(origin)||generation!==generationAtStart||epochOf(origin)!==epochAtStart||sessionAccess(session,{identity,origin},{now:now()}).kind!=='agent-browser-read')throw Error('READ_DENIED');
 };
 const applyTransition=(origin,state,proofRef)=>{
  const next=transitionSession(session,{identity,state,origin,actor:'verified_browser_runtime',proofRef},{now:now()});
  session=next.session;generation++;if(origin in epochs)epochs[origin]++;blockedOrigins.delete(origin);
  return next.receipt;
 };
 const terminate=async(kind)=>{
  if(closed)return;
  closed=true;generation++;
  for(const o of session.origins)epochs[o]++;
  if(!session.revoked)session={...session,revoked:true,originStates:Object.fromEntries(session.origins.map(o=>[o,'revoked']))};
  // Revocation/disconnect fails closed even if the runtime cleanup fails:
  // local state is already terminal before cleanup is attempted.
  if(kind==='disconnect'&&typeof runtime.disconnect==='function')await runtime.disconnect({profileHandle,sessionId});
  else await runtime.revoke({profileHandle,sessionId});
 };
 return Object.freeze({
  status(origin){
   const access=sessionAccess(session,{identity,origin},{now:now()});
   return closed?{kind:'blocked',reason:'SESSION_DISCONNECTED'}:transitionInProgress||blockedOrigins.has(origin)?{kind:'blocked',reason:'SESSION_TRANSITION_UNVERIFIED',sessionEpoch:epochOf(origin)}:{...access,sessionEpoch:epochOf(origin)};
  },
  // Actual user interaction takes place in an official external browser
  // with automation isolated/disconnected; no agent receives login prompts.
  // Also reachable from connected when the runtime reports the origin fell
  // back to sign-in/MFA, so reconnect requires a fresh external handoff and
  // invalidates approvals issued for the previous connected period.
  async handoff(origin){
   requireLive();
   const access=sessionAccess(session,{identity,origin},{now:now()});
   if(transitionInProgress||!['secure-user-handoff','agent-browser-read'].includes(access.kind))throw Error('HANDOFF_DENIED');
   transitionInProgress=true;blockedOrigins.add(origin);generation++;epochs[origin]++;
   const generationAtStart=generation;
   try{
    const proof=await runtime.openExternalUserHandoff({profileHandle,origin,sessionId});
    requireLive();
    if(generation!==generationAtStart)throw Error('HANDOFF_DENIED');
    if(!proof||proof.origin!==origin||proof.profileHandle!==profileHandle||proof.sessionId!==sessionId||!key(proof.proofRef)||disallowedProof(proof)||!['needs_signin','needs_user_mfa'].includes(proof.state))throw Error('HANDOFF_PROOF_REQUIRED');
    return applyTransition(origin,proof.state,proof.proofRef);
   }finally{transitionInProgress=false}
  },
  async verify(origin){
   requireLive();
   if(transitionInProgress||!session.origins.includes(origin))throw Error('ORIGIN_DENIED');
   transitionInProgress=true;blockedOrigins.add(origin);generation++;epochs[origin]++;
   const generationAtStart=generation;
   try{
    const proof=await runtime.verifyOrigin({profileHandle,origin,sessionId});
    requireLive();
    if(generation!==generationAtStart)throw Error('ORIGIN_VERIFICATION_REQUIRED');
    if(!proof||proof.origin!==origin||proof.profileHandle!==profileHandle||proof.sessionId!==sessionId||!key(proof.proofRef)||proof.authenticated!==true||proof.credentialCapture!==false||proof.exportedSession!==false)throw Error('ORIGIN_VERIFICATION_REQUIRED');
    return applyTransition(origin,'connected',proof.proofRef);
   }finally{transitionInProgress=false}
  },
  // request selects the single visible-text read this approval authorizes:
  // {requestId, maxChars?}. The approval is consumed exactly once by the
  // owner authority before the runtime is touched.
  async read(origin,approvalHandle,request){
   requireLive();
   const maxChars=request?.maxChars??READ_MAX_CHARS;
   if(transitionInProgress||blockedOrigins.has(origin)||sessionAccess(session,{identity,origin},{now:now()}).kind!=='agent-browser-read'||!key(approvalHandle)||!key(request?.requestId)||!Number.isInteger(maxChars)||maxChars<1||maxChars>READ_MAX_CHARS)throw Error('READ_DENIED');
   const generationAtStart=generation,epochAtStart=epochOf(origin);
   const selected=Object.freeze({requestId:request.requestId,kind:'visible-text',maxChars});
   let proof;try{proof=await authority.consumeReadApproval({identity,sessionId,sessionEpoch:epochAtStart,profileHandle,origin,approvalHandle,request:selected});}catch{throw Error('READ_DENIED')}
   // A truthy boolean (or any non-object) is not consumed proof. The proof
   // must be issued by this exact authority and bound to this identity,
   // profile, session, epoch, origin and selected request, unexpired and
   // short-lived.
   const at=now();
   if(!proof||typeof proof!=='object'||proof.consumed!==true||proof.revoked!==false||proof.authorityId!==authority.authorityId||!same(proof.identity,identity)||proof.sessionId!==sessionId||proof.sessionEpoch!==epochAtStart||proof.profileHandle!==profileHandle||proof.origin!==origin||proof.approvalHandle!==approvalHandle||proof.requestId!==selected.requestId||proof.kind!=='visible-text'||proof.maxChars!==maxChars||!key(proof.receiptRef)||!Number.isFinite(proof.issuedAt)||!Number.isFinite(proof.consumedAt)||!Number.isFinite(proof.expiresAt)||proof.issuedAt>proof.consumedAt||proof.consumedAt>at+5000||proof.expiresAt<=at||proof.expiresAt-proof.issuedAt>READ_APPROVAL_MAX_TTL_MS||proof.expiresAt<=proof.issuedAt)throw Error('READ_DENIED');
   requireConnected(origin,generationAtStart,epochAtStart);
   const result=await runtime.readApprovedVisibleText({profileHandle,origin,sessionId,approvalHandle,receiptRef:proof.receiptRef,request:selected,maxChars});
   // Session may have been revoked, disconnected or dropped to sign-in/MFA
   // while the runtime read was in flight; never return text then.
   requireConnected(origin,generationAtStart,epochAtStart);
   if(now()>=proof.expiresAt||result?.origin!==origin||result?.profileHandle!==profileHandle||result?.sessionId!==sessionId||result?.requestId!==selected.requestId||result?.state!=='connected'||result?.authenticated!==true||!key(result?.proofRef)||typeof result.text!=='string'||result.text.length>maxChars||result.credentialCapture!==false||result.exportedSession!==false)throw Error('READ_DENIED');
   let status;try{status=await authority.checkConsumedReadApproval({identity,sessionId,sessionEpoch:epochAtStart,profileHandle,origin,approvalHandle,receiptRef:proof.receiptRef,request:selected});}catch{throw Error('READ_DENIED')}
   requireConnected(origin,generationAtStart,epochAtStart);
   if(now()>=proof.expiresAt||!status||typeof status!=='object'||status.revoked!==false||status.authorityId!==authority.authorityId||status.receiptRef!==proof.receiptRef||status.approvalHandle!==approvalHandle||status.expiresAt!==proof.expiresAt||!same(status.identity,identity)||status.sessionId!==sessionId||status.sessionEpoch!==epochAtStart||status.profileHandle!==profileHandle||status.origin!==origin||status.requestId!==selected.requestId)throw Error('READ_DENIED');
   return {origin,text:result.text};
  },
  // Terminal for this adapter instance: in-flight reads are denied, no
  // approval can be reused through it, and reconnecting means opening a
  // new session whose approvals must be freshly issued for that session.
  async disconnect(){await terminate('disconnect')},
  async revoke(){await terminate('revoke')}
 });
}
