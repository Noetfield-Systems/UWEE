// Policy-only contract: inputs must come from trusted owner-authenticated authority,
// not model/user request fields. Never accepts or returns OAuth tokens/cookies.
const ID=/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}$/;
const CAPABILITY=new Set(['read','write']);
const DENIED_ORIGINS=new Set(['https://accounts.google.com','https://login.microsoftonline.com','https://id.apple.com']);
const validID=x=>typeof x==='string'&&ID.test(x);
export function exactHttpsOrigin(value){
 if(typeof value!=='string')return null;
 try{const u=new URL(value);return u.protocol==='https:'&&u.origin===value&&!u.username&&!u.password?u.origin:null}catch{return null}
}
const scopes=x=>Array.isArray(x)&&x.length>0&&x.length<=50&&x.every(s=>typeof s==='string'&&s.length>0&&s.length<=256&&!/\s/.test(s));
const validIdentity=x=>x&&['ownerId','tenantId','workspaceId','subjectId'].every(k=>validID(x[k]));
const sameIdentity=(a,b)=>validIdentity(a)&&validIdentity(b)&&['ownerId','tenantId','workspaceId','subjectId'].every(k=>a[k]===b[k]);
const fresh=(x,now)=>x&&x.revoked===false&&Number.isFinite(x.expiresAt)&&x.expiresAt>now;
const allowedOrigin=o=>exactHttpsOrigin(o)&&!DENIED_ORIGINS.has(o);
const deny=reason=>Object.freeze({kind:'blocked',reason});
const decision=(kind,fields={})=>Object.freeze({kind,...fields});
export function routeBrowserAccess(request,authority,{now=Date.now()}={}){
 const {identity,providerId,origin,capability,requiredScopes}=request||{};
 if(!Number.isFinite(now)||!validIdentity(identity)||!sameIdentity(identity,authority?.identity))return deny('IDENTITY_REQUIRED');
 if(!validID(providerId)||!allowedOrigin(origin)||!CAPABILITY.has(capability))return deny('INVALID_TARGET');
 if(!Array.isArray(authority.providers))return deny('CONNECTOR_POLICY_REQUIRED');
 const adapter=authority.providers.find(p=>p?.id===providerId);
 if(adapter){
  if(adapter.origin!==origin||adapter.enabled!==true||!Array.isArray(adapter.capabilities)||!adapter.capabilities.includes(capability)||!scopes(requiredScopes)||!scopes(adapter.allowedScopes)||!requiredScopes.every(s=>adapter.allowedScopes.includes(s)))return deny('CONNECTOR_NOT_AUTHORIZED');
  const grant=authority.oauthGrant;
  if(!grant)return decision('oauth-connect',{providerId});
  if(!sameIdentity(identity,grant.identity)||grant.providerId!==providerId||grant.origin!==origin)return deny('GRANT_BINDING_MISMATCH');
  if(!fresh(grant,now)||!scopes(grant.scopes)||!requiredScopes.every(s=>grant.scopes.includes(s)))return decision('oauth-reauthorize',{providerId});
  if(!validID(grant.id))return deny('GRANT_BINDING_MISMATCH');
  return decision('oauth-invoke',{providerId,grantId:grant.id,capability});
 }
 // Never use a browser fallback when an API provider is supported but denied.
 if(capability!=='read')return deny('LOCAL_CHROME_READ_ONLY');
 const peer=authority.localChrome;
 if(!peer)return decision('local-chrome-consent',{origin,capability:'read'});
 if(!sameIdentity(identity,peer.identity)||peer.origin!==origin||peer.capability!=='read'||!fresh(peer,now)||!validID(peer.id)||peer.userApproved!==true)return deny('LOCAL_CONSENT_REQUIRED');
 return decision('local-chrome-read',{consentId:peer.id,origin});
}
