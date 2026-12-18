import test from 'node:test';
import assert from 'node:assert/strict';
import {SoundBank} from '../src/sound-bank.ts';
import {bindMenuButtonCue,menuCue,menuSamples} from '../src/menu-audio.ts';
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

test('restart can stop gameplay audio then play UI cues from the same cache',()=>{
 const nodes=[],node=()=>({connect(){return this;},disconnect(){}});
 class MockContext{
  state='running';destination={};onstatechange=null;
  createBuffer(){return {getChannelData:()=>new Float32Array(3)};}
  createGain(){return {...node(),gain:{value:0}};}
  createBufferSource(){const s={...node(),stopped:false,start(){},stop(){this.stopped=true;}};nodes.push(s);return s;}
  resume(){return Promise.resolve();}
 }
 const old=globalThis.window;globalThis.window={AudioContext:MockContext};
 try{
  const pcm=[new Float32Array(3)],bank=new SoundBank({shot:pcm,'ui-new':pcm,'ui-tap':pcm},24000);
  bank.unlock(true);bank.play('shot');bank.mute(true);assert(nodes[0].stopped);
  bank.mute(false);bank.unlock(true);bank.play(menuCue('repair'));
  assert.equal(bank.played,2);assert(!nodes[1].stopped);
  bank.mute(false);bank.play(menuCue('restart-cancel'));bank.play(menuCue('restart-accept'));
  assert.equal(bank.played,4);assert.equal(bank.cached,3);
  bank.mute(true);bank.play(menuCue('repair'));assert.equal(bank.played,4);
 }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
});

test('menu cues are distinct, short, bounded and assigned to every button',()=>{
 const kinds=['ui-tap','ui-hammer','ui-smg','ui-bugs','ui-new'];
 assert.deepEqual(['settings','hammer','smg','bugs','repair'].map(menuCue),kinds);
 for(const id of ['tools','photo','sound','vibration','settings-close','default-screen','restart-cancel'])assert.equal(menuCue(id),'ui-tap');
 assert.equal(menuCue('restart-accept'),'ui-new');
 const pcm=kinds.map(k=>menuSamples(24000,k,()=>.65));
 for(const s of pcm){assert(s.length<=4320);assert(s.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));assert(s.some(v=>Math.abs(v)>.1));assert.equal(s[0],0);assert.equal(s.at(-1),0);}
 assert.notDeepEqual(pcm[0],pcm[1]);assert.notDeepEqual(pcm[2],pcm[3]);
});


import {growthSamples} from '../src/growth-audio.ts';
test('growth cues are short, bounded, distinct and have silent edges',()=>{
 const make=(kind,seed)=>growthSamples(24000,kind,()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;});
 const kinds=['growth-strain','growth-crack','growth-break'];
 for(const kind of kinds){
  const a=make(kind,1),b=make(kind,2);
  assert(a.length<=4560&&a.length>=2040);assert.equal(a[0],0);assert.equal(a.at(-1),0);
  assert(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
  assert(a.some(v=>Math.abs(v)>.05));assert.notDeepEqual(a,b);
 }
 assert(make('growth-strain',1).length<make('growth-crack',1).length);
 assert(make('growth-crack',1).length<make('growth-break',1).length);
});
test('tagged growth voices cancel independently and never replay on unlock',()=>{
 const nodes=[];const node=()=>({connect(){return this;},disconnect(){}});
 class MockContext{
  state='running';destination={};onstatechange=null;
  createBuffer(){return {getChannelData:()=>new Float32Array(3)};}
  createGain(){return {...node(),gain:{value:0}};}
  createBufferSource(){const s={...node(),stopped:false,start(){},stop(){this.stopped=true;}};nodes.push(s);return s;}
  resume(){return Promise.resolve();}
 }
 const old=globalThis.window;globalThis.window={AudioContext:MockContext};
 try{
  const bank=new SoundBank({'growth-strain':[new Float32Array(3)],'growth-crack':[new Float32Array(3)],shot:[new Float32Array(3)]},24000);
  const a={},b={};
  bank.play('growth-strain',.2,a);bank.unlock(true);assert.equal(nodes.length,0);
  bank.play('growth-strain',.2,a);bank.play('growth-crack',.4,b);bank.play('shot');
  bank.stopTagged(a);assert.deepEqual(nodes.map(n=>n.stopped),[true,false,false]);
  bank.stopTagged();assert.deepEqual(nodes.map(n=>n.stopped),[true,true,false]);
 }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
});

test('independent menu dialogs cue enabled nested buttons once before action, including dynamic store offers',()=>{
 const previous=globalThis.Element;
 class MockElement{constructor(button){this.button=button;}closest(selector){assert.equal(selector,'button');return this.button;}}
 globalThis.Element=MockElement;
 try{
  let listener;const inside=new Set(),played=[];
  const root={contains:b=>inside.has(b),addEventListener(type,fn,options){assert.equal(type,'click');assert.equal(options.capture,true);assert.equal(listener,undefined);listener=fn;}};
  bindMenuButtonCue(root,id=>played.push(menuCue(id)));
  for(const action of ['close','buy','buyRuby','ad','shop','coins','rubies','retry','ok','cancel','sku-coins-200','sku-rubies-1200','play-again']){
   const button={id:action==='play-again'?action:'',disabled:false,dataset:{action}};
   inside.add(button);listener({target:new MockElement(button)});
   button.disabled=true;listener({target:new MockElement(button)});
  }
  listener({target:new MockElement(null)});
  listener({target:new MockElement({id:'hammer',disabled:false})});
  assert.deepEqual(played,Array(13).fill('ui-tap'));
 }finally{if(previous===undefined)delete globalThis.Element;else globalThis.Element=previous;}
});

test('native startup and background recovery rebuild even a falsely running context, without stale sounds',()=>{
 const contexts=[],nodes=[],node=()=>({connect(){return this;},disconnect(){}});
 class MockContext{
  state='running';destination={};onstatechange=null;closed=false;suspended=false;
  constructor(){contexts.push(this);}
  createBuffer(){return {getChannelData:()=>new Float32Array(3)};}
  createGain(){return {...node(),gain:{value:0}};}
  createBufferSource(){const s={...node(),stopped:false,start(){},stop(){this.stopped=true;}};nodes.push(s);return s;}
  resume(){this.state='running';return Promise.resolve();}
  suspend(){this.suspended=true;return Promise.resolve();} // WebKit may still report running.
  close(){this.closed=true;this.state='closed';return Promise.resolve();}
 }
 const old=globalThis.window;globalThis.window={AudioContext:MockContext};
 try{
  const bank=new SoundBank({coin:[new Float32Array(3)]},24000);
  bank.foreground();assert.equal(contexts.length,1);assert.equal(bank.state,'running');
  bank.play('coin');bank.background();bank.background();
  assert.equal(bank.state,'background');assert(contexts[0].suspended);assert(nodes[0].stopped);
  bank.play('coin');bank.unlock(true);assert.equal(bank.played,1);
  bank.foreground();bank.foreground();assert(contexts[0].closed);assert.equal(contexts.length,2);assert.equal(bank.played,1);
  bank.play('coin');assert.equal(bank.played,2);
  bank.mute(true);bank.background();bank.foreground();assert(contexts[1].closed);assert.equal(contexts.length,2);
  bank.play('coin');assert.equal(bank.played,2);
  bank.mute(false);bank.foreground();assert.equal(contexts.length,3);bank.play('coin');assert.equal(bank.played,3);
 }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
});
test('foreground retry replaces a stuck context once and respects mute and background',()=>{
 const contexts=[],node=()=>({connect(){return this;},disconnect(){}});
 class MockContext{
  state='suspended';destination={};onstatechange=null;
  constructor(){contexts.push(this);}
  createBuffer(){return {getChannelData:()=>new Float32Array(3)};}
  createGain(){return {...node(),gain:{value:0}};}
  resume(){return Promise.resolve();}
  suspend(){return Promise.resolve();}
  close(){this.state='closed';return Promise.resolve();}
 }
 const old=globalThis.window;globalThis.window={AudioContext:MockContext};
 try{
  const bank=new SoundBank({coin:[new Float32Array(3)]},24000);
  bank.foreground();assert.equal(contexts.length,1);assert.equal(bank.state,'suspended');
  bank.retryForeground();assert.equal(contexts.length,2);assert.equal(contexts[0].state,'closed');
  bank.background();bank.retryForeground();assert.equal(contexts.length,2);
  bank.mute(true);bank.foreground();bank.retryForeground();assert.equal(contexts.length,2);
 }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
});

test('independent compressed assets preload once, play cached variants, and recover without replay',async()=>{
 const oldWindow=globalThis.window,oldFetch=globalThis.fetch,oldRandom=Math.random;
 const nodes=[],contexts=[],requests=[],decodes=[];
 const node=()=>({connect(){return this;},disconnect(){}});
 class MockContext{
  state='running';destination={};onstatechange=null;
  constructor(){contexts.push(this);}
  createBuffer(){return {getChannelData:()=>new Float32Array(3)};}
  createGain(){return {...node(),gain:{value:0}};}
  createBufferSource(){const s={...node(),stopped:false,start(){},stop(){this.stopped=true;}};nodes.push(s);return s;}
  async decodeAudioData(bytes){const id=new Uint8Array(bytes)[0];decodes.push(id);return {id};}
  resume(){return Promise.resolve();}
  suspend(){this.state='suspended';return Promise.resolve();}
  close(){this.state='closed';return Promise.resolve();}
 }
 const urls=['one.mp3','two.mp3','three.mp3','four.mp3'];
 globalThis.window={AudioContext:MockContext};
 globalThis.fetch=async url=>{requests.push(url);return {ok:true,arrayBuffer:async()=>new Uint8Array([urls.indexOf(url)+1]).buffer};};
 try{
  const bank=new SoundBank({shot:[new Float32Array(3)]},24000,()=>{}, {'smg-case':urls}),group={};
  await bank.preloadAssets();assert.deepEqual(requests,urls);assert.equal(contexts.length,0);
  bank.unlock(true);bank.play('smg-case',.2,group);assert.equal(bank.played,0);
  await new Promise(resolve=>setImmediate(resolve));assert.equal(bank.cached,5);assert.deepEqual(decodes,[1,2,3,4]);
  for(let i=0;i<4;i++){Math.random=()=>i/4;bank.play('smg-case',.2,group);}
  assert.deepEqual(nodes.map(s=>s.buffer.id),[1,2,3,4]);assert.equal(bank.played,4);
  bank.stopTagged(group);assert(nodes.every(s=>s.stopped));
  bank.mute(true);bank.play('smg-case',.2,group);assert.equal(bank.played,4);bank.mute(false);
  bank.background();bank.play('smg-case',.2,group);bank.foreground();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(contexts.length,2);assert.equal(bank.cached,5);assert.deepEqual(requests,urls);
  assert.deepEqual(decodes,[1,2,3,4,1,2,3,4]);assert.equal(bank.played,4);
  Math.random=()=>.5;bank.play('smg-case',.2,group);assert.equal(nodes.at(-1).buffer.id,3);
  assert.equal(bank.played,5);assert.deepEqual(requests,urls);
 }finally{Math.random=oldRandom;globalThis.fetch=oldFetch;if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;}
});

import {AudioRecovery} from '../src/audio-recovery.ts';
import {fixture} from './audio-fixture.mjs';

function audioHarness(t,mode='normal'){
 const old=globalThis.window,contexts=[],states=[],timers=new Map();
 t.after(()=>{if(old===undefined)delete globalThis.window;else globalThis.window=old;});
 fixture();
 let seq=0,allowed=true;
 window.setTimeout=(cb,ms)=>{timers.set(++seq,{cb,ms});return seq;};
 window.clearTimeout=id=>timers.delete(id);
 window.AudioContext=class extends window.AudioContext{
  resumes=0;
  constructor(){super();contexts.push(this);}
  async suspend(){
   if(mode==='hung')return new Promise(()=>{});
   this.state='suspended';this.onstatechange?.();
  }
  async resume(){this.resumes++;this.state='running';this.onstatechange?.();}
 };
 const bank=new SoundBank({coin:[new Float32Array(3)]},24000);
 const recovery=new AudioRecovery(bank,()=>allowed,s=>states.push(s));
 function tick(ms){
  assert.equal(timers.size,1);
  const [id,{cb,ms:delay}]=[...timers][0];
  assert.equal(delay,ms);timers.delete(id);cb();
 }
 return {contexts,states,timers,bank,recovery,tick,block:()=>{allowed=false;}};
}
test('running but frozen after foreground restarts, then verifies actual clock movement',async t=>{
 const {contexts,recovery,tick,timers,states,bank}=audioHarness(t);
 recovery.foreground();recovery.background();recovery.foreground();recovery.foreground();
 assert.equal(contexts.length,2);
 bank.play('coin');tick(240);await Promise.resolve();
 assert.equal(contexts[1].resumes,1);assert.equal(bank.snapshot().active,0);
 contexts[1].currentTime+=.3;tick(500);
 assert.equal(states.at(-1),'advancing');assert.equal(timers.size,0);
 assert.equal(contexts.length,2);
});
test('hung suspend cannot block bounded rebuild, repeated gestures do not pile up timers',t=>{
 const {contexts,recovery,tick,timers,states}=audioHarness(t,'hung');
 recovery.foreground();tick(240);tick(500);
 assert.equal(contexts.length,2);assert.equal(contexts[0].state,'closed');
 tick(900);assert.equal(states.at(-1),'awaiting-gesture');
 for(let i=0;i<30;i++)recovery.gesture(true);
 assert.equal(contexts.length,2);assert.equal(timers.size,0);
});
test('late check, mute, pause and interrupted state cannot resurrect stale sounds',t=>{
 const {contexts,recovery,tick,timers,bank,block}=audioHarness(t);
 recovery.foreground();const late=[...timers.values()][0].cb;
 recovery.background();late();assert.equal(bank.state,'background');
 recovery.foreground();contexts[1].currentTime+=.2;tick(240);
 contexts[1].state='interrupted';contexts[1].onstatechange();
 bank.mute(true);tick(900);assert.equal(timers.size,0);
 bank.mute(false);recovery.foreground();block();tick(240);
 assert.equal(timers.size,0);assert.equal(contexts.length,2);
});
test('first later gesture probes again and can recover a context that froze after activation',t=>{
 const {contexts,recovery,tick,timers,states}=audioHarness(t,'hung');
 recovery.foreground();contexts[0].currentTime+=.2;tick(240);
 recovery.gesture(true);tick(240);tick(500);
 contexts[1].currentTime+=.2;tick(900);
 assert.equal(states.at(-1),'advancing');assert.equal(timers.size,0);
});
