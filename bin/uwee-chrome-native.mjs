#!/usr/bin/env node
import {handleNativeMessage,readSingleFrame,encodeFrame} from '../src/chrome-native.mjs';
// Chrome launches the configured executable. Set this variable in an
// owner-controlled signed/native launcher, not in JavaScript or a page.
try{
 const frame=await readSingleFrame(process.stdin);
 process.stdout.write(await handleNativeMessage({origin:process.argv[2],extensionId:process.env.UWEE_CHROME_EXTENSION_ID,frame}));
}catch{process.stdout.write(encodeFrame({accepted:false,error:'HANDOFF_DENIED'}));}
