import test from 'node:test';
import assert from 'node:assert/strict';
import {SoundBank} from '../src/sound-bank.ts';
test('audio cache is allocated once, rapid shots reuse buffers, and mute prevents playback',()=>{
 let buffers=0,sources=0;const gains=[];
 const node=()=>({connect(){return this;},disconnect(){}});
 class MockContext{
  state='running';destination={};onstatechange=null;
  createBuffer(ch,length,rate){buffers++;const data=new Float32Array(length);return {getChannelData:()=>data};}
  createGain(){const n={...node(),gain:{value:0}};gains.push(n);return n;}
  createBufferSource(){sources++;return {...node(),start(){},stop(){},buffer:null,onended:null};}
  resume(){return Promise.resolve();}
 }
 const old=globalThis.window;globalThis.window={AudioContext:MockContext};
 try{
  const options=Array.from({length:3},()=>new Float32Array([0,.1,0]));
  const bank=new SoundBank({'shot':options,'shot-glass':options,'squash':options,'hammer':options,'hammer-glass':options},24000);
  bank.unlock(true);assert.equal(buffers,15);assert.equal(bank.cached,15);
  for(let j=0;j<50;j++)bank.play('shot-glass',.42);
  assert.equal(sources,50);assert.equal(buffers,15);assert.equal(bank.played,50);
  bank.unlock(true);assert.equal(buffers,15);bank.mute(true);bank.play('shot');assert.equal(sources,50);
  bank.mute(false);bank.play('shot');assert.equal(sources,51);assert.equal(buffers,15);
 }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
});
