import {createServer} from 'node:http';
export async function fixture(){
 const s=createServer((q,r)=>{
 if(q.url==='/redirect'){r.writeHead(302,{location:'/'});return r.end();}
 r.setHeader('content-type','text/html; charset=utf-8');
 if(q.url==='/large')return r.end('x'.repeat(4096));
 r.end('<html><body>UWEE verified fixture</body></html>');
 });
 await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));
 return {url:'http://127.0.0.1:'+s.address().port,close:()=>new Promise(resolve=>{s.close(resolve);s.closeAllConnections();})};
}
