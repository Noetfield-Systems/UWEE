export const httpAdapter = {
  id:'http',
  supports:m=>m.mode==='http',
  async execute(m) {
    const r=await fetch(m.url,{redirect:'manual',signal:AbortSignal.timeout(m.timeoutMs),headers:{accept:'text/html, text/plain, application/json'}});
    if (!r.ok) { await r.body?.cancel(); throw new Error('HTTP '+r.status); }
    const type=r.headers.get('content-type')??'';
    if (!/^(text\/|application\/json)/i.test(type)) { await r.body?.cancel(); throw new Error('unsupported content type'); }
    if (!r.body) throw new Error('empty response');
    const reader=r.body.getReader(), chunks=[]; let bytes=0;
    try {
      for (;;) {const {done,value}=await reader.read(); if(done)break; bytes+=value.byteLength; if(bytes>m.maxBytes)throw new Error('byte limit'); chunks.push(Buffer.from(value));}
    } finally {await reader.cancel().catch(()=>{});reader.releaseLock();}
    return {text:Buffer.concat(chunks).toString('utf8'),bytes,status:r.status};
  }
};
