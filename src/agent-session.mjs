// Tenant-bound session metadata state machine. Browser profile remains in the
// dedicated runtime's vault; this module never handles native cookies or credentials.
import {exactHttpsOrigin} from './access-route.mjs';
const key=/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}$/;
const keys=['ownerId','tenantId','workspaceId','subjectId'];
const identity=x=>x&&keys.every(k=>typeof x[k]==='string'&&key.test(x[k]));
const same=(a,b)=>identity(a)&&identity(b)&&keys.every(k=>a[k]===b[k]);
const sessionKey=x=>typeof x==='string'&&key.test(x);
const transitions=Object.freeze({
 needs_signin:['needs_signin','needs_user_mfa','connected','revoked'],
 needs_user_mfa:['needs_user_mfa','needs_signin','connected','revoked'],
 connected:['connected','needs_signin','needs_user_mfa','revoked'],
 revoked:[]
});
export function createSession({id,identity:who,origins,expiresAt},{now=Date.now()}={}){
 if(!sessionKey(id)||!identity(who)||!Array.isArray(origins)||!origins.length||origins.length>10||!origins.every(exactHttpsOrigin)||!Number.isFinite(now)||!Number.isFinite(expiresAt)||expiresAt<=now||expiresAt-now>86400000)throw Error('INVALID_SESSION_REQUEST');
 return {id,identity:Object.fromEntries(keys.map(k=>[k,who[k]])),origins:[...new Set(origins)],expiresAt,originStates:Object.fromEntries([...new Set(origins)].map(origin=>[origin,'needs_signin'])),revoked:false};
}
export function transitionSession(session,{identity:who,state,origin,actor,proofRef},{now=Date.now()}={}){
 if(!session||!same(who,session.identity)||session.revoked||!Number.isFinite(now)||session.expiresAt<=now||!Object.hasOwn(transitions,state))throw Error('SESSION_TRANSITION_DENIED');
 // Only authenticated runtime observations can report sign-in/MFA; only the
 // owner can revoke. A browser login state is never asserted by an agent.
 if(state==='revoked'){
  if(actor!=='owner')throw Error('SESSION_TRANSITION_DENIED');
 }else if(actor!=='verified_browser_runtime'||!session.origins.includes(origin)||!transitions[session.originStates?.[origin]]?.includes(state)||!sessionKey(proofRef))throw Error('VERIFIED_RUNTIME_PROOF_REQUIRED');
 const next={...session,originStates:state==='revoked'?Object.fromEntries(session.origins.map(o=>[o,'revoked'])):{...session.originStates,[origin]:state},revoked:state==='revoked'};
 // Persist opaque receipt references only, never URLs, tokens, passwords, or OTP.
 return {session:next,receipt:{sessionId:session.id,state,origin:state==='revoked'?null:origin,proofRef:state==='revoked'?null:proofRef,recordedAt:now}};
}
export function sessionAccess(session,{identity:who,origin},{now=Date.now()}={}){
 if(!session||!same(who,session.identity)||!session.origins?.includes(origin)||!Number.isFinite(now))return {kind:'blocked',reason:'SESSION_SCOPE_DENIED'};
 if(session.revoked||session.originStates?.[origin]==='revoked'||session.expiresAt<=now)return {kind:'blocked',reason:'SESSION_REVOKED_OR_EXPIRED'};
 const state=session.originStates?.[origin];
 if(state==='needs_signin'||state==='needs_user_mfa')return {kind:'secure-user-handoff',sessionId:session.id,state,origin};
 if(state==='connected')return {kind:'agent-browser-read',sessionId:session.id,origin};
 return {kind:'blocked',reason:'SESSION_UNKNOWN_STATE'};
}
