import test from 'node:test';import assert from 'node:assert/strict';
import {liquidBounds} from '../src/engine-native/viscous-liquid.ts';
import {AcidVisualBatch} from '../src/engine-native/acid-visual.ts';
test('density region is local, clipped and padded without removing liquid',()=>{assert.deepEqual(liquidBounds(new Float32Array([10,20,4,6,1]),1,390,844),{x:4,y:12,w:12,h:16});assert.deepEqual(liquidBounds(new Float32Array([0,0,4,6,1]),1,390,844),{x:0,y:0,w:6,h:8});assert.equal(liquidBounds(new Float32Array([100,20,4,6,0]),1,390,844),undefined);assert.throws(()=>liquidBounds(new Float32Array([0,0,1,1,NaN]),1,390,844),/invalid/);});
test('visual batch observes real pools without mutating damage inputs, keeps tail bounded, clears on NEW',()=>{const a=new AcidVisualBatch(26),p={x:100,y:100,vx:0,vy:40,life:3.5,expires:3.5,born:0,ox:100,oy:100,seed:5};let before={...p};assert.ok(a.update([p],0)>0);assert.deepEqual(p,before);for(let i=1;i<=80;i++){p.y=100+i*4;before={...p};assert.ok(a.update([p],i/60)<=7);assert.deepEqual(p,before);}assert.equal(a.update([],2),0);a.reset();assert.equal(a.count,0);p.life=0;assert.equal(a.update([p],4),0);});

import {LiquidRuns} from '../src/engine-native/viscous-liquid.ts';
test('sparse liquid conserves filtered supports without overlaps or stale runs',()=>{
 const runs=new LiquidRuns();
 for(const input of [
  [0,0,5,5,1,375,815,11,21,1,184,416,10,17,1,200,415,12,19,1],
  [50,35,8,9,1,55,36,6,7,1,800,9,5,9,1],
  [75.5,101.4,6.8,9.4,1,-66,145,15,1,1,260.1,165.8,11,12,1]
 ]){
  const d=new Float32Array(input),n=d.length/5,b=liquidBounds(d,n,390,844);
  runs.build(d,n,b);
  const seen=new Uint8Array(b.w*b.h);
  for(let i=0;i<runs.count*4;i+=4){
   const [x,y,w,h]=runs.data.subarray(i,i+4);
   assert.ok(x>=0&&y>=0&&x+w<=b.w&&y+h<=b.h);
   for(let j=y;j<y+h;j++)for(let k=x;k<x+w;k++)assert.equal(seen[j*b.w+k]++,0);
  }
  for(let i=0;i<d.length;i+=5){
   const [x,y,w,h]=d.subarray(i,i+4);
   for(let j=Math.max(b.y,Math.floor(y-h-2));j<Math.min(b.y+b.h,y+h+2);j++)
    for(let k=Math.max(b.x,Math.floor(x-w-2));k<Math.min(b.x+b.w,x+w+2);k++)
     assert.equal(seen[(j-b.y)*b.w+k-b.x],1);
  }
  if(n===4)assert.ok(runs.pixels<b.w*b.h*.15);
 }
});

import {liquidCapacity} from '../src/engine-native/viscous-liquid.ts';
test('one allocation covers a spray strip and a taller plume grows without shrinking each frame',()=>{
 let w=0,h=0,reallocations=0;
 for(let i=1;i<=390;i++){
  const W=liquidCapacity(w,i,390,390),H=liquidCapacity(h,Math.ceil(i/2),844,256);
  if(W!==w||H!==h)reallocations++;
  w=W;h=H;
  assert.ok(w>=i&&h>=i/2);
 }
 assert.equal(reallocations,1);assert.equal(w*h,99840);
 h=liquidCapacity(h,270,844,256);assert.equal(h,512);
 assert.equal(liquidCapacity(h,49,844,256),512);
 assert.equal(liquidCapacity(h,755,844,256),844);
 assert.equal(liquidCapacity(h,48,320,256),320);
});
