import test from 'node:test';
import assert from 'node:assert/strict';
import {SoundBank} from '../src/sound-bank.ts';
import {menuCue,menuSamples} from '../src/menu-audio.ts';
import {hammerWindSamples} from '../src/hammer-audio.ts';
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
  const bank=new SoundBank({'shot':options,'shot-glass':options,'squash':options,'hammer':options,'hammer-glass':options,'ui-tap':options,'ui-hammer':options,'ui-smg':options,'ui-bugs':options,'ui-new':options,'ui-drill':options,'drill-motor':options,'drill-glass':options,'drill-board':options,'drill-bug':options},24000);
  bank.unlock(true);assert.equal(buffers,45);assert.equal(bank.cached,45);
  for(let j=0;j<50;j++)bank.play('shot-glass',.42);
  assert.equal(sources,50);assert.equal(buffers,45);assert.equal(bank.played,50);
  bank.unlock(true);assert.equal(buffers,45);bank.mute(true);bank.play('shot');assert.equal(sources,50);
  bank.mute(false);bank.play('shot');assert.equal(sources,51);assert.equal(buffers,45);
 }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
});

test('menu cues are distinct, short, bounded and assigned to every button',()=>{
 const kinds=['ui-tap','ui-hammer','ui-smg','ui-bugs','ui-new'];
 assert.deepEqual(['settings','hammer','smg','bugs','repair'].map(menuCue),kinds);
 for(const id of ['tools','photo','sound','vibration','settings-close','default-screen'])assert.equal(menuCue(id),'ui-tap');
 const pcm=kinds.map(k=>menuSamples(24000,k,()=>.65));
 for(const s of pcm){assert(s.length<=4320);assert(s.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));assert(s.some(v=>Math.abs(v)>.1));assert.equal(s[0],0);assert.equal(s.at(-1),0);}
 assert.notDeepEqual(pcm[0],pcm[1]);assert.notDeepEqual(pcm[2],pcm[3]);
});

test('hammer wind is short bounded turbulent PCM with a soft onset and audible body',()=>{let s=17;const r=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);const a=hammerWindSamples(24000,r);assert(a.length>=1560&&a.length<2400);assert(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));assert.equal(a[0],0);assert.equal(a.at(-1),0);const peak=Math.max(...a.map(Math.abs));assert(peak>.12);assert(a.slice(0,100).every(v=>Math.abs(v)<.1));});
