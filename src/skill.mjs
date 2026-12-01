import {mission} from './mission.mjs';
import {run} from './index.mjs';
export function compileSkill(input){
 const m=mission(input);
 return {version:1,kind:'read-only-expect',input:{url:m.url,expect:m.expect,origins:[...m.origins],mode:m.mode,timeoutMs:m.timeoutMs,maxBytes:m.maxBytes}};
}
export async function replay(skill,options){
 if(skill?.version!==1||skill.kind!=='read-only-expect')throw new Error('unsupported skill');
 return run(skill.input,options);
}
