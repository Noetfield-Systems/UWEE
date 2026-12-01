import {inspect,executeSkill} from './compiler.mjs';
// Generate a tool interface from a verified-at-compile declarative artifact.
// Caller must supply trusted skill and explicit origins; no arbitrary URLs via tool input.
export function toolForSkill(artifact,allowedOrigins,options={}){
 const d=inspect(artifact);
 if(!Array.isArray(allowedOrigins)||!d.steps.every(s=>s.origins.every(o=>allowedOrigins.includes(o))))throw Error('operator origin authorization required');
 return {descriptor:{name:d.name,description:'Execute configured read-only web skill and return verification receipt',inputSchema:{type:'object',properties:{},additionalProperties:false}},async invoke(args={}){
  if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length)throw Error('no arguments accepted');
  return executeSkill(d,{...options,allowedOrigins});
 }};
}
