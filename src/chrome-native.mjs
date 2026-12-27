#!/usr/bin/env node
import {endianness} from 'node:os';
import {sendNativeHandoff} from './local-handoff.mjs';
export function allowedExtension(origin,expected){
 return typeof expected==='string'&&/^[a-p]{32}$/.test(expected)&&origin==='chrome-extension://'+expected+'/';
}
const little=endianness()==='LE';
export function encodeFrame(value){
 const body=Buffer.from(JSON.stringify(value),'utf8');if(body.length>24000)throw Error('FRAME_DENIED');
 const size=Buffer.alloc(4);little?size.writeUInt32LE(body.length):size.writeUInt32BE(body.length);return Buffer.concat([size,body]);
}
export function decodeFrame(buffer){
 if(!Buffer.isBuffer(buffer)||buffer.length<4)throw Error('FRAME_DENIED');
 const n=little?buffer.readUInt32LE():buffer.readUInt32BE();
 if(n<1||n>24000||buffer.length!==n+4)throw Error('FRAME_DENIED');
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(4)));
}
export async function handleNativeMessage({origin,extensionId,frame,send=sendNativeHandoff}){
 try{
  if(!allowedExtension(origin,extensionId))throw Error('UNAUTHORIZED_EXTENSION');
  const result=await send(decodeFrame(frame));
  if(result?.accepted!==true||typeof result.receiptId!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(result.receiptId))throw Error('HANDOFF_DENIED');
  return encodeFrame({accepted:true,receiptId:result.receiptId});
 }catch{return encodeFrame({accepted:false,error:'HANDOFF_DENIED'})}
}
export async function readSingleFrame(input){
 let size=0,parts=[];
 for await(const chunk of input){size+=chunk.length;if(size>24004)throw Error('FRAME_DENIED');parts.push(chunk);
  if(size>=4){const b=Buffer.concat(parts),len=little?b.readUInt32LE():b.readUInt32BE();if(len<1||len>24000||size>len+4)throw Error('FRAME_DENIED');if(size===len+4)return b;}
 }throw Error('FRAME_DENIED');
}
