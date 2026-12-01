import {fixture} from './fixture.mjs';
import {compileSkill,replay} from '../src/skill.mjs';
const f=await fixture();
try{
 const skill=compileSkill({url:f.url,expect:'UWEE verified fixture'});
 const receipt=await replay(skill);
 console.log(JSON.stringify({skill,receipt},null,2));
 if(!receipt.verified)process.exitCode=1;
}finally{await f.close();}
