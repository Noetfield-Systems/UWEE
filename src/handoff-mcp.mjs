import {createInterface} from 'node:readline';
import {handoffMcpTools} from './local-handoff.mjs';
// Existing UWEE local host embeds this stdio adapter with identity acquired
// from a trusted owner session. MCP clients can neither grant nor renew access.
export async function serveHandoffMcp({bridge,identity,input,output}){
 const {descriptors,call}=handoffMcpTools(bridge,identity);
 const send=x=>output.write(JSON.stringify(x)+'\n');
 let initialized=false,negotiated=false;
 const lines=createInterface({input,crlfDelay:Infinity});
 for await(const line of lines){
  if(line.length>12000)continue;
  let q;try{q=JSON.parse(line)}catch{send({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}});continue}
  if(!q||q.jsonrpc!=='2.0'||typeof q.method!=='string')continue;
  if(!Object.hasOwn(q,'id')){if(q.method==='notifications/initialized'&&negotiated)initialized=true;continue}
  const reply=result=>send({jsonrpc:'2.0',id:q.id,result});
  const error=(code,message)=>send({jsonrpc:'2.0',id:q.id,error:{code,message}});
  if(q.method==='initialize'){negotiated=true;reply({protocolVersion:['2025-06-18','2025-03-26','2024-11-05'].includes(q.params?.protocolVersion)?q.params.protocolVersion:'2025-06-18',serverInfo:{name:'uwee-authorized-handoff',version:'0.1.0'},capabilities:{tools:{}}});continue;}
  if(q.method==='ping'){reply({});continue;}
  if(!initialized){error(-32002,'Not initialized');continue}
  if(q.method==='tools/list'){reply({tools:descriptors});continue}
  if(q.method==='tools/call'){
   try{const result=call(q.params?.name,q.params?.arguments??{});reply({content:[{type:'text',text:JSON.stringify(result)}],isError:false});}
   catch{reply({content:[{type:'text',text:'Not authorized, expired, or already consumed.'}],isError:true});}
   continue;
  }
  error(-32601,'Method not found');
 }
}
