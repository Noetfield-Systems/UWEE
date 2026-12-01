#!/usr/bin/env node
// Minimal stdio reference, MCP protocol versions explicitly negotiated. Local trusted configuration only.
import {readFile} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {parseArgs} from 'node:util';
import {toolForSkill} from '../src/tools.mjs';
const {values}=parseArgs({options:{file:{type:'string'},origin:{type:'string',multiple:true}}});
const tool=toolForSkill(JSON.parse(await readFile(values.file,'utf8')),values.origin);
let initialized=false;
const send=x=>process.stdout.write(JSON.stringify(x)+'\n');
const supported=['2025-06-18','2025-03-26','2024-11-05'];
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
 let q;try{q=JSON.parse(line);}catch{send({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}});continue;}
 if(!q||q.jsonrpc!=='2.0'||typeof q.method!=='string'){send({jsonrpc:'2.0',id:q?.id??null,error:{code:-32600,message:'Invalid request'}});continue;}
 if(!Object.hasOwn(q,'id')){if(q.method==='notifications/initialized')initialized=true;continue;}
 const respond=result=>send({jsonrpc:'2.0',id:q.id,result});
 const error=(code,message)=>send({jsonrpc:'2.0',id:q.id,error:{code,message}});
 try{
  if(q.method==='initialize'){respond({protocolVersion:supported.includes(q.params?.protocolVersion)?q.params.protocolVersion:supported[0],capabilities:{tools:{}},serverInfo:{name:'uwee-local',version:'0.2.0'}});}
  else if(q.method==='ping')respond({});
  else if(!initialized)error(-32002,'Not initialized');
  else if(q.method==='tools/list')respond({tools:[tool.descriptor]});
  else if(q.method==='tools/call'){
   if(q.params?.name!==tool.descriptor.name){error(-32602,'Unknown tool');continue;}
   const receipt=await tool.invoke(q.params.arguments??{});respond({content:[{type:'text',text:JSON.stringify(receipt)}],isError:!receipt.verified});
  }else error(-32601,'Method not found');
 }catch{error(-32602,'Invalid tool arguments or execution failure');}
}
