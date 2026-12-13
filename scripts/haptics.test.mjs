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
