#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {readFile} from 'node:fs/promises';
import {run} from '../src/index.mjs';
import {compile,executeSkill,inspect} from '../src/compiler.mjs';
import {profile} from '../src/profiler.mjs';
import {autoRun} from '../src/router.mjs';
import {inspectMarkup} from '../src/readiness.mjs';
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const out=x=>console.log(JSON.stringify(x,null,2));
if(['native','setup','doctor','mcp','flow','connect','skills'].includes(process.argv[2])){
 try{const {native}=await import('../src/upstream.mjs');const cmd=process.argv[2];const args=process.argv.slice(3);process.exitCode=await native(cmd==='native'?args:cmd==='setup'?['install',...args]:[cmd,...args]);}catch(e){console.error(e.message);process.exitCode=2;}
}else if(process.argv[2]==='browser'){
 try{const {main}=await import('./uwee-browser.mjs');await main(process.argv.slice(3));}catch(e){console.error(e.message);process.exitCode=2;}
}else{
try{
 const {values:v,positionals:p}=parseArgs({allowPositionals:true,options:{url:{type:'string'},expect:{type:'string'},browser:{type:'boolean'},help:{type:'boolean'},file:{type:'string'},origin:{type:'string',multiple:true},name:{type:'string'},engine:{type:'string'},session:{type:'string'},config:{type:'string'},execute:{type:'boolean'},'executable-path':{type:'string'}}});
 const input={url:v.url,expect:v.expect,mode:v.browser?'browser':'http'};
 let result;
 if(v.help||!p.length){console.log('uwee setup | doctor | mcp | connect | flow | skills | flow-seal --file TASK.json | flow-run --file CAPSULE.json --session NAME --config FILE --origin ORIGIN --execute | native [agent-browser arguments] | capsule-seal --file TASK.json | capsule-run --file CAPSULE.json --origin ORIGIN [--engine http|native|auto] | uwee run --url URL --expect TEXT [--browser] | auto --url URL --expect TEXT --origin ORIGIN | compile --name NAME --file STEPS.json | replay --file SKILL.json --origin ORIGIN | inspect --file SKILL.json | profile --file RECEIPTS.json | readiness --file PAGE.html');}
 else if(p[0]==='flow-seal'){const {sealFlow}=await import('../src/flow-capsule.mjs');out(sealFlow(await json(v.file)));}
 else if(p[0]==='flow-run'){const {executeFlow}=await import('../src/flow-capsule.mjs');result=await executeFlow(await json(v.file),{allowedOrigins:v.origin,session:v.session,config:v.config,allowExecution:v.execute});out(result);}
 else if(p[0]==='capsule-seal'){const {sealCapsule}=await import('../src/capsule.mjs');out(sealCapsule(await json(v.file)));}
 else if(p[0]==='capsule-run'){const {executeCapsule}=await import('../src/capsule.mjs');result=await executeCapsule(await json(v.file),{allowedOrigins:v.origin,engine:v.engine,executablePath:v['executable-path']});out(result);}
 else if(p[0]==='run'){result=await run(input);out(result);}
 else if(p[0]==='auto'){result=await autoRun(input,{allowedOrigins:v.origin});out(result);}
 else if(p[0]==='compile'){const r=await compile(v.name,await json(v.file));out(r.artifact);}
 else if(p[0]==='replay'){result=await executeSkill(await json(v.file),{allowedOrigins:v.origin});out(result);}
 else if(p[0]==='inspect')out(inspect(await json(v.file)));
 else if(p[0]==='profile')out(profile(await json(v.file)));
 else if(p[0]==='readiness')out(inspectMarkup(await readFile(v.file,'utf8')));
 else throw Error('unknown command');
 if(result?.verified===false)process.exitCode=1;
}catch(e){console.error('Invalid input or execution failed');process.exitCode=2;}

}
