import test from 'node:test';import assert from 'node:assert/strict';
import {routeBrowserAccess as route} from '../src/access-route.mjs';
import {createSession,transitionSession,sessionAccess} from '../src/agent-session.mjs';
import {currentPage,samePage,approvedTabs,verifyOpenApprovedTabs,captureVisibleText} from '../chrome-handoff/local-read.mjs';
import {readFileSync} from 'node:fs';
const identity={ownerId:'owner',tenantId:'tenant',workspaceId:'work',subjectId:'subject'};
const origin='https://api.github.com',now=100;
const request={identity,providerId:'github',origin,capability:'read',requiredScopes:['read:user']};
const provider={id:'github',origin,enabled:true,capabilities:['read'],allowedScopes:['read:user']};
const grant={id:'grant',providerId:'github',origin,identity,scopes:['read:user'],revoked:false,expiresAt:200};
const evalRoute=(req=request,authority={identity,providers:[provider],oauthGrant:grant})=>route(req,authority,{now});
test('connector first; output contains opaque ID and no credentials',()=>{
 assert.deepEqual(evalRoute(),{kind:'oauth-invoke',providerId:'github',capability:'read',grantId:'grant'});
 assert.deepEqual(evalRoute(request,{identity,providers:[provider]}),{kind:'oauth-connect',providerId:'github'});
});
test('expired or narrowed OAuth grant requires reauthorization, not browser fallback',()=>{
 for(const oauthGrant of [{...grant,expiresAt:100},{...grant,revoked:true},{...grant,scopes:['openid']}])assert.equal(evalRoute(request,{identity,providers:[provider],oauthGrant}).kind,'oauth-reauthorize');
});
test('cross-tenant and cross-provider grants denied',()=>{
 for(const oauthGrant of [{...grant,identity:{...identity,tenantId:'other'}},{...grant,providerId:'google'}])assert.equal(evalRoute(request,{identity,providers:[provider],oauthGrant}).kind,'blocked');
});
test('provider capability, origin and scope denied; no arbitrary browser fallback',()=>{
 for(const req of [{...request,capability:'write'},{...request,origin:'https://api.github.com.evil.test'},{...request,requiredScopes:['repo']}])assert.equal(evalRoute(req).kind,'blocked');
 assert.equal(evalRoute(request,{identity}).kind,'blocked');
});
test('local Chrome requires explicit matching, fresh read consent',()=>{
 const req={...request,providerId:'site',origin:'https://example.com'};
 const peer={id:'consent',identity,origin:req.origin,revoked:false,expiresAt:200,capability:'read',userApproved:true};
 assert.equal(evalRoute(req,{identity,providers:[]}).kind,'local-chrome-consent');
 assert.equal(evalRoute(req,{identity,providers:[],localChrome:peer}).kind,'local-chrome-read');
 for(const localChrome of [{...peer,origin:'https://other.com'},{...peer,userApproved:false},{...peer,expiresAt:100},{...peer,revoked:true},{...peer,identity:{...identity,ownerId:'other'}}])assert.equal(evalRoute(req,{identity,providers:[],localChrome}).kind,'blocked');
 assert.equal(evalRoute({...req,capability:'write'},{identity,providers:[],localChrome:peer}).kind,'blocked');
 assert.equal(evalRoute({...req,origin:'https://accounts.google.com'},{identity,providers:[]}).kind,'blocked');
});
test('dedicated session handoff, MFA, connected, revocation and expiry',()=>{
 const origins=['https://github.com','https://supabase.com'];
 let s=createSession({id:'session',identity,origins,expiresAt:300},{now});
 assert.equal(sessionAccess(s,{identity,origin:origins[0]},{now}).state,'needs_signin');
 assert.throws(()=>transitionSession(s,{identity,state:'connected',origin:origins[0],actor:'agent',proofRef:'fake'},{now}));
 const transition=(state,origin,actor='verified_browser_runtime')=>transitionSession(s,{identity,state,origin,actor,proofRef:'evidence'},{now});
 s=transition('needs_user_mfa',origins[0]).session;
 assert.equal(sessionAccess(s,{identity,origin:origins[0]},{now}).state,'needs_user_mfa');
 s=transition('connected',origins[0]).session;
 assert.equal(sessionAccess(s,{identity,origin:origins[0]},{now}).kind,'agent-browser-read');
 assert.equal(sessionAccess(s,{identity,origin:origins[1]},{now}).kind,'secure-user-handoff');
 assert.equal(sessionAccess(s,{identity:{...identity,tenantId:'other'},origin:origins[0]},{now}).kind,'blocked');
 assert.equal(sessionAccess(s,{identity,origin:'https://evil.test'},{now}).kind,'blocked');
 assert.equal(sessionAccess(s,{identity,origin:origins[0]},{now:300}).kind,'blocked');
 s=transition('revoked',null,'owner').session;
 assert.equal(sessionAccess(s,{identity,origin:origins[0]},{now}).kind,'blocked');
 assert.throws(()=>transition('connected',origins[0]));
});
test('extension allowlist limits selected tab and approved histories',async()=>{
 assert.deepEqual(currentPage({id:2,url:'https://example.com/private?q=abc'}),{tabId:2,origin:'https://example.com'});
 for(const url of ['http://example.com','https://accounts.google.com','https://github.com/login','https://x:y@example.com','chrome://settings'])assert.equal(currentPage({id:2,url}),null);
 assert.equal(samePage({tabId:2,origin:'https://example.com'},{id:3,url:'https://example.com'}),false);
 assert.equal(samePage({tabId:2,origin:'https://example.com'},{id:2,url:'https://evil.test'}),false);
 assert.equal(approvedTabs([{tabId:2,origin:'https://example.com',expiresAt:99},{tabId:3,origin:'https://example.com',expiresAt:200}],now).length,1);
 assert.deepEqual(await verifyOpenApprovedTabs([{tabId:2,origin:'https://example.com',expiresAt:200},{tabId:3,origin:'https://example.com',expiresAt:200},{tabId:4,origin:'https://example.com',expiresAt:200}],async id=>{if(id===4)throw Error('closed');return {id,url:id===2?'https://example.com':'https://changed.test'}},now),[{tabId:2,origin:'https://example.com',expiresAt:200}]);
 const m=JSON.parse(readFileSync(new URL('../chrome-handoff/manifest.json',import.meta.url)));
 assert.deepEqual(m.permissions,['activeTab','scripting','storage','nativeMessaging']);assert.equal(m.host_permissions,undefined);assert.equal(m.externally_connectable,undefined);
});

test('bounded visible extraction skips hidden, editable and credential-like text in mock DOM',()=>{
 const mock=(nodeValue,{excluded=false,visible=true}={})=>({nodeValue,parentElement:{closest:()=>excluded,getClientRects:()=>visible?[{}]:[],visible}});
 const nodes=[mock('Approved visible project description.'),mock('Invisible content',{visible:false}),mock('Form value',{excluded:true}),mock('API key: sensitive value'),mock('a'.repeat(60)),mock('Another useful line.')];
 let index=0;const old={document:globalThis.document,NodeFilter:globalThis.NodeFilter,getComputedStyle:globalThis.getComputedStyle};
 try{
  globalThis.document={body:{},createTreeWalker:()=>({nextNode:()=>nodes[index++]??null})};
  globalThis.NodeFilter={SHOW_TEXT:4};globalThis.getComputedStyle=e=>({visibility:e.visible?'visible':'hidden',display:'block'});
  assert.equal(captureVisibleText().text,'Approved visible project description.\nAnother useful line.');
 }finally{for(const [name,value] of Object.entries(old)){if(value===undefined)delete globalThis[name];else globalThis[name]=value}}
});
