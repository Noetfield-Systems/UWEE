#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {run} from '../src/index.mjs';
try{
 const {values,positionals}=parseArgs({allowPositionals:true,options:{url:{type:'string'},expect:{type:'string'},browser:{type:'boolean'},help:{type:'boolean'}}});
 if(values.help||positionals[0]!=='run'){console.log('Usage: node bin/uwee.mjs run --url URL --expect TEXT [--browser]');process.exitCode=values.help?0:2;}
 else {const receipt=await run({url:values.url,expect:values.expect,mode:values.browser?'browser':'http'});console.log(JSON.stringify(receipt,null,2));process.exitCode=receipt.verified?0:1;}
}catch(e){console.error('Invalid mission or options');process.exitCode=2;}
