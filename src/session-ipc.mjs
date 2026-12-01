import {mkdir,lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createConnection} from 'node:net';
export async function socketPath(name){
 if(process.platform==='win32'||typeof process.getuid!=='function')throw Error('named sessions currently require Linux or macOS');
 if(!/^[a-zA-Z0-9_-]{1,32}$/.test(name))throw Error('invalid session name');
 const dir=join(tmpdir(),'uwee-'+process.getuid());
 await mkdir(dir,{mode:0o700,recursive:true});const st=await lstat(dir);
 if(!st.isDirectory()||st.uid!==process.getuid()||(st.mode&0o077)!==0)throw Error('unsafe session directory');
 return join(dir,name+'.sock');
}
export function request(path,command,args=[]){
 return new Promise((resolve,reject)=>{
  const s=createConnection(path);let buf='',done=false;
  const finish=(err,value)=>{if(done)return;done=true;s.destroy();err?reject(err):resolve(value);};
  s.setTimeout(90000,()=>finish(Error('session request timeout')));
  s.on('connect',()=>s.end(JSON.stringify({command,args})+'\n'));
  s.setEncoding('utf8');s.on('data',c=>{buf+=c;if(buf.length>2000000)finish(Error('response too large'));});
  s.on('error',e=>finish(e));s.on('end',()=>{try{const r=JSON.parse(buf);r.ok?finish(null,r.result):finish(Error(r.error));}catch(e){finish(e);}});
 });
}
