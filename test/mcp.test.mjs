import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {fixture} from '../examples/fixture.mjs';
import {compile} from '../src/compiler.mjs';
test('local MCP process handshake, list, invoke and reject arbitrary args',{timeout:20000},async()=>{
 const f=await fixture(), dir=await mkdtemp(join(tmpdir(),'uwee-'));
 let child;
 try{
  const {artifact}=await compile('fixture',[{url:f.url,expect:'UWEE verified fixture'}]);
  const path=join(dir,'skill.json');await writeFile(path,JSON.stringify(artifact));
  child=spawn(process.execPath,['bin/uwee-mcp.mjs','--file',path,'--origin',f.url],{stdio:['pipe','pipe','pipe']});
  const qs=[{id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'test',version:'1'}}},{method:'notifications/initialized'},{id:2,method:'tools/list'},{id:3,method:'tools/call',params:{name:'fixture',arguments:{}}},{id:4,method:'tools/call',params:{name:'fixture',arguments:{url:'https://other.example'}}}].map(x=>JSON.stringify({jsonrpc:'2.0',...x})).join('\n')+'\n';
  let stdout='',stderr='';child.stdout.setEncoding('utf8').on('data',x=>stdout+=x);child.stderr.setEncoding('utf8').on('data',x=>stderr+=x);
  const done=new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);});child.stdin.end(qs);
  assert.equal(await done,0,stderr);
  const rs=stdout.trim().split('\n').map(JSON.parse);assert.equal(rs.length,4);
  assert.equal(rs[0].result.protocolVersion,'2025-06-18');assert.equal(rs[1].result.tools[0].name,'fixture');
  assert.equal(JSON.parse(rs[2].result.content[0].text).verified,true);assert.equal(rs[3].error.code,-32602);
 }finally{child?.kill();await rm(dir,{recursive:true,force:true});await f.close();}
});
