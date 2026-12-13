import test from 'node:test';
import assert from 'node:assert/strict';
import {HapticEngine,backend,duration} from '../src/haptics/engine.ts';
const pulse={at:0,ms:20,power:.8,sharp:.5};
test('bounded timeline',()=>{
 for(const segment of [{ms:601},{at:-1},{sharp:NaN},{power:Infinity},{ms:0},{ms:2.4}]) assert.equal(duration([{...pulse,...segment}]),0);
 assert.equal(duration([pulse,pulse]),0);
 assert.equal(duration(Array.from({length:17},(_,i)=>({...pulse,at:i*20}))),0);
 assert.equal(duration([pulse,{...pulse,at:50}]),70);
});
test('one bridge, priority, update, cancellation, stale tokens and lease',()=>{
 let time=0;const calls=[];
 const host={sdHaptics:{capabilities:()=>JSON.stringify({v:1,available:true}),send:s=>calls.push(JSON.parse(s))},jsbridge_ios:{vibrate:assert.fail}};
 const e=new HapticEngine(backend(host),()=>time),g=e.generation;
 const motor=()=>e.play([{...pulse,ms:300}],1,g,'motor');
 for(;time<300;time++)motor();
 assert.deepEqual(calls.map(p=>p.op),['start','update']);
 e.play([{...pulse,ms:90}],3);time+=50;assert.equal(motor(),false);
 e.stop('motor');assert.equal(e.channel,'impact');
 e.setEnabled(false);assert.equal(calls.at(-1).op,'stopAll');
 e.setEnabled(true);assert.equal(motor(),false);
 e.play([pulse],1);time+=100;assert.equal(e.channel,undefined);
 delete host.sdHaptics;e.play([pulse],1);assert.equal(e.stats.errors,1);
});
test('legacy thresholds, web pattern and blocked API',()=>{
 const calls=[];const w={navigator:{vibrate:p=>{calls.push(p);return false}}};
 const old=backend({...w,jsbridge_ios:{vibrate:n=>calls.push(n)}});
 for(const power of [.2,.4,.9])old.send({pattern:[{...pulse,power}]});
 old.send({pattern:[]});
 const e=new HapticEngine(backend(w));e.play([pulse,{...pulse,at:30}],1);
 assert.deepEqual(calls,[7,15,35,[20,10,20]]);
 assert.equal(e.device.kind,'noop');assert.equal(backend({}).kind,'noop');
});
import {profiles,feedback,resolve} from '../src/haptics/profiles.ts';
test('eleven distinct tools across six depths, insects and ice',()=>{
 const tools=Object.keys(profiles);
 assert.equal(tools.length,11);
 assert.equal(new Set(tools.map(tool=>JSON.stringify(resolve(tool,{before:0})))).size,11);
 for(const tool of tools){
  for(let before=0;before<=5;before++){
   for(const bug of [0,.6,1])assert.ok(duration(resolve(tool,{before,bug,after:5})));
  }
  const peak=c=>resolve(tool,c)[0].power;
  assert.ok(peak({before:5})<peak({before:4}));
  assert.notEqual(peak({before:1,bug:.8}),peak({before:1}));
 }
 assert.equal(resolve('hammer',{before:1,ice:true}).length,4);
 assert.ok(resolve('saw',{before:2,spin:1})[0].power>resolve('saw',{before:2,spin:.2})[0].power);
});
test('bounded motor renewals and high density hits never queue or resume',()=>{
 let t=0;const calls=[];const e=new HapticEngine({...backend({}),send:p=>calls.push(p)},()=>t);
 for(;t<10000;t++)feedback(e,'laser',{before:2});
 assert.ok(calls.length<=40);e.stop('motor');assert.equal(calls.at(-1).op,'stop');
 const token=e.generation;t+=100;
 for(let i=0;i<1000;i++)feedback(e,'tesla',{before:3});
 assert.equal(calls.filter(p=>p.op==='play').length,1);
 e.stopAll();t+=500;assert.equal(feedback(e,'bomb',{before:1},token),false);
 assert.equal(e.stats.queued,0);
});

test('30 simulated minutes at 60 Hz with periodic resets and mixed bursts',()=>{
 let now=0,lastSeq=0;
 const e=new HapticEngine({...backend({}),send:p=>{
  assert.equal(p.seq,++lastSeq);
  assert.ok(!p.pattern.length||duration(p.pattern));
 }},()=>now);
 for(let i=0;i<108000;i++){
  now=i*1000/60;
  if(i%600===0)e.stopAll();
  feedback(e,i%90?'drill':'tesla',{before:Math.floor(i/60)%6});
 }
 assert.ok(lastSeq<12000&&lastSeq>5000);
 e.stopAll();assert.equal(e.channel,undefined);assert.equal(e.stats.errors,0);
});
test('Android legacy and v1 with no actuator, no cross-output retries',()=>{
 const calls=[];
 const host={jsbridge_android:{vibrate:v=>calls.push(v)},navigator:{vibrate:assert.fail}};
 feedback(new HapticEngine(backend(host)),'bomb',{before:0});
 assert.deepEqual(calls,[53]);
 host.sdHaptics={capabilities:()=>'{"v":1,"available":false}',send:assert.fail};
 assert.equal(backend(host).kind,'noop');
 host.sdHaptics.capabilities=()=>'{"v":2}';
 assert.equal(backend(host).kind,'legacy');
});
