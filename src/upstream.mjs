import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
// Explicit local passthrough. Upstream owns its browser, policy and session behavior.
const require=createRequire(import.meta.url);
export function upstreamEntry(){
 let manifest;
 try{manifest=require.resolve('agent-browser/package.json');}catch{throw Error('Install the pinned upstream runtime: npm install --include=optional');}
 const p=JSON.parse(readFileSync(manifest,'utf8'));
 if(p.version!=='0.45.0')throw Error('Expected agent-browser 0.45.0; reinstall dependencies');
 return resolve(dirname(manifest),p.bin['agent-browser']);
}
export async function native(args){
 const entry=upstreamEntry();
 return new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[entry,...args],{stdio:'inherit',shell:false});
  child.once('error',reject);child.once('exit',(code,signal)=>resolve(code??(signal==='SIGINT'?130:1)));
 });
}

// On Linux, the normal setup must provision Chrome's system libraries too.
// The raw native install command remains available for operator-managed images.
export function setupArgs(args=[],platform=process.platform){
 return ['install',...(platform==='linux'&&!args.includes('--with-deps')&&!args.some(a=>a==='--help'||a==='-h')?['--with-deps']:[]),...args];
}
