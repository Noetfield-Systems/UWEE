import {run} from './index.mjs';
const pin='5eb87e3054d17131b8433beebda273595a3c7a78';
// Independent browser/HTTP observation of a user-authorized visible reference.
// No dependency on the private execution engine; only the portable data contract.
export async function checkReferenceBrief({brief,expectedText,origins,mode='http'},options={}){
 if(brief?.schema!=='noetfield.reference-brief.v1'||!(/^[a-f0-9]{64}$/).test(brief.sourceDigest??'')||typeof expectedText!=='string'||!expectedText.trim()||!Array.isArray(origins)||!origins.includes(new URL(brief.target).origin))throw Error('REFERENCE_SCOPE');
 if(!Array.isArray(brief.widths)||brief.widths.length<1||brief.widths.length>4||brief.widths.some(w=>!Number.isInteger(w)||w<320||w>3840))throw Error('REFERENCE_WIDTHS');
 if(brief.upstream!==undefined&&brief.upstream!==pin)throw Error('REFERENCE_PIN');
 const result=await run({url:brief.target,expect:expectedText,origins,mode},options);
 return {schema:'uwee.reference-check.v1',sourceDigest:brief.sourceDigest,referenceUrl:brief.target,observation:result,scope:'independent visible text check only; not pixel or behavior parity'};
}
