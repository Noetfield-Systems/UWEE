import { randomUUID } from 'node:crypto';
export function mission(input) {
  if (!input || typeof input.url !== 'string' || typeof input.expect !== 'string' || !input.expect.trim()) throw new Error('url and nonempty expect required');
  const u = new URL(input.url);
  if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) throw new Error('only HTTP(S) URLs without credentials');
  if (u.search || u.hash) throw new Error('query and fragment unsupported in v0.1 (avoid sensitive URL material)');
  const origins = input.origins ?? [u.origin];
  if (!Array.isArray(origins) || !origins.includes(u.origin) || origins.some(x => typeof x !== 'string' || new URL(x).origin !== x || !['https:','http:'].includes(new URL(x).protocol))) throw new Error('explicit valid origin allowlist required');
  const timeoutMs = input.timeoutMs ?? 10000, maxBytes = input.maxBytes ?? 262144;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000 || !Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > 2097152) throw new Error('invalid limits');
  const mode = input.mode ?? 'http';
  if (!['http','browser'].includes(mode)) throw new Error('invalid mode');
  return Object.freeze({version:1,id:randomUUID(),url:u.href,origins:Object.freeze([...origins]),expect:input.expect,mode,timeoutMs,maxBytes});
}
