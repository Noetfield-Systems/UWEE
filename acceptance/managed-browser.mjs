// A real local Chromium context with deterministic intercepted HTTPS fixture.
// The wrapper replaces permitted transport only in this test: no public DNS,
// remote provider, local auth profile, or test credential is contacted.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {isolatedLinuxBrowserReadHost,runBrowserRead} from '../src/managed-browser.mjs';
const identity={ownerId:'fixture',tenantId:'test',workspaceId:'a',subjectId:'head'};
const url='https://fixture.example.test/';
let launched=0,closed=0,network=0,blocks=0;
const wrapped={async launch(options){
 launched++;const browser=await chromium.launch(options);
 return {async newContext(opts){const c=await browser.newContext(opts);
  return {async route(glob,fn){await c.route(glob,r=>fn({request:()=>r.request(),
   continue:()=>{network++;return r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><h1>Verified real browser text</h1><img src="https://unapproved.example.test/no.png">'})},
   abort:()=>{blocks++;return r.abort()}}))},
   routeWebSocket:(...x)=>c.routeWebSocket(...x),newPage:()=>c.newPage(),close:()=>c.close()};
 },async close(){await browser.close();closed++}};
}};
const host=isolatedLinuxBrowserReadHost({chromium:wrapped,assertIsolation:async()=>true});
const authority={identity,async resolveBrowserGrant(){return {identity,taskId:'fixture',handle:'grant',host:host.kind,publicReadOnly:true,egressVerified:true,revoked:false,expiresAt:Date.now()+120000,origins:[new URL(url).origin]}}};
let receipt;
const ledger={async claim(x){return {...x,state:'claimed',budgetApproved:true,leaseId:'lease'}},async record(x){receipt=x.receipt;assert.equal(closed,1)}};
const result=await runBrowserRead({identity,taskId:'fixture',stepId:'read',originGrant:'grant',url,timeoutMs:20000},{host,authority,ledger});
assert.equal(result.status,'completed');
assert.match(result.text,/Verified real browser text/);
assert.equal(launched,1);assert.equal(closed,1);assert.equal(network,1);assert.equal(blocks,1);assert.equal(receipt.cleanup,'verified-closed');
console.log('Managed browser acceptance: real local Chromium text, exact origin block, one close and one receipt');
