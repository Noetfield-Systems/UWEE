import test from 'node:test';import assert from 'node:assert/strict';import {checkReferenceBrief} from '../src/index.mjs';
const brief={schema:'noetfield.reference-brief.v1',sourceDigest:'a'.repeat(64),target:'https://example.com/',widths:[390,1440]};
test('same reference checked through existing adapter',async()=>{const r=await checkReferenceBrief({brief,expectedText:'Example Domain',origins:['https://example.com']},{adapters:[{id:'fixture',supports:()=>true,execute:async()=>({text:'Example Domain',status:200,bytes:14})}]});assert.equal(r.observation.verified,true);});
test('reject unauthorized origin',async()=>{await assert.rejects(checkReferenceBrief({brief,expectedText:'x',origins:['https://wrong.example']}),/REFERENCE_SCOPE/);});
