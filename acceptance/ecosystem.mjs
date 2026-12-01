import {createServer} from 'node:http';import {execFile,spawn} from 'node:child_process';import {promisify} from 'node:util';import {mkdtemp,rm,writeFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import assert from 'node:assert/strict';import {chromium} from 'playwright';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
const exec=promisify(execFile),dir=await mkdtemp(join(tmpdir(),'uwee-ecosystem-')),config=join(dir,'config.json'),session='uwee-mcp-'+process.pid;
await writeFile(config,'{}');const s=createServer((q,r)=>{r.setHeader('content-type','text/html');r.end('<!doctype html><title>UWEE MCP</title><button onclick="document.querySelector(\'#s\').textContent=\'MCP verified\'">Save</button><p id="s">Ready</p>');});await new Promise(r=>s.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+s.address().port;
const env={...process.env,AGENT_BROWSER_SESSION:session,AGENT_BROWSER_EXECUTABLE_PATH:chromium.executablePath(),AGENT_BROWSER_ALLOWED_DOMAINS:'127.0.0.1'};
const cli=async(...a)=>(await exec(process.execPath,['bin/uwee.mjs','native','--config',config,'--session',session,...a],{env,timeout:60000})).stdout;
const client=new Client({name:'uwee-independent-acceptance',version:'1.0.0'});let transport,browser,chrome;
try{
 await cli('--executable-path',chromium.executablePath(),'open',url);
 transport=new StdioClientTransport({command:process.execPath,args:[resolve('bin/uwee.mjs'),'mcp','--config',config,'--tools','core'],env:Object.fromEntries(Object.entries(env).filter(([,v])=>typeof v==='string'))});
 await client.connect(transport);
 const tools=await client.listTools();assert.ok(tools.tools.some(t=>t.name==='agent_browser_snapshot'));
 const snap=await client.callTool({name:'agent_browser_snapshot',arguments:{session}});assert.notEqual(snap.isError,true);assert.match(JSON.stringify(snap),/Save/);
 // Use the real MCP tool and native selector, not an invented agent response.
 const click=await client.callTool({name:'agent_browser_click',arguments:{session,selector:'button'}});assert.notEqual(click.isError,true);
 assert.match(await cli('get','text','body'),/MCP verified/);
 await client.close();await cli('close');
 // Attach to an independently launched disposable Chrome, rather than launching a second managed browser.
 chrome=spawn(chromium.executablePath(),['--headless','--no-sandbox','--remote-debugging-port=9222','--user-data-dir='+join(dir,'chrome-profile'),'about:blank'],{stdio:'ignore'});for(let n=0;n<100;n++){try{const r=await fetch('http://127.0.0.1:9222/json/version');if(r.ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}browser=await chromium.connectOverCDP('http://127.0.0.1:9222');const page=browser.contexts()[0].pages()[0];await page.goto(url);
 const attached=await cli('--cdp','9222','snapshot');assert.match(attached,/Save/);
 await cli('close');assert.equal(await page.title(),'UWEE MCP');
 console.log(JSON.stringify({officialMcpSdk:true,listTools:true,mcpSnapshot:true,mcpClick:true,mcpOutcome:true,existingChromeAttach:true,detachPreservesChrome:true}));
}finally{await client.close().catch(()=>{});await cli('close').catch(()=>{});await browser?.close().catch(()=>{});chrome?.kill();await new Promise(r=>s.close(r));await rm(dir,{recursive:true,force:true});}
