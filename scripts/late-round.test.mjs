import test from 'node:test';
import assert from 'node:assert/strict';
import {BugDraw,makeSquash,spawnBug} from '../src/bugs.ts';
import {MaterialField,patch} from '../src/material-surface.ts';
import {ThroughCoverage} from '../src/through-coverage.ts';
import {NativeScene} from '../src/engine-native/scene.ts';
import {NativeShapes} from '../src/engine-native/shapes.ts';
import {NativeLines} from '../src/engine-native/lines.ts';
import {DropBatch} from '../src/engine-native/drops.ts';
import {RemainsBatch,RemainsList} from '../src/engine-native/remains.ts';

const fake=()=>{
 const totals={calls:0,bytes:0,disposed:0};
 const gl=new Proxy({
  drawArrays(){totals.calls++;},drawArraysInstanced(){totals.calls++;},
  bufferSubData(t,off,a,start,n){totals.bytes+=(n??a.length)*a.BYTES_PER_ELEMENT;},
  deleteBuffer(){totals.disposed++;},
 },{get:(o,k)=>o[k]??(typeof k==='string'&&k.toUpperCase()===k?k:()=>({}))});
 const host=new NativeScene({width:1284,height:2778,dataset:{},getContext:()=>gl});
 return {host,totals};
};
test('overlapping translucent passes keep painter order, disjoint drops join the first batch',()=>{
 const batch=new RemainsBatch(),list=new RemainsList(),color=[1,0,0,.7];
 const box=[[8,8],[12,8],[12,12],[8,12]];
 const {host}=fake(),shapes=new NativeShapes(host.gl),lines=new NativeLines(host.gl),drops=new DropBatch(host.gl);
 const fill=()=>{shapes.polygon(10,10,box,color);list.boundary(0,shapes.packedCount);list.capture(0,shapes);};
 const drop=x=>{drops.add(x,x,1,0,3,2,color,1);list.capture(2,drops);};
 list.begin();
 fill();
 lines.path(box,1,color);list.boundary(1,lines.packedCount);list.capture(1,lines);
 drop(10);fill();drop(300);
 list.end();
 batch.begin(390,844,.3);batch.enqueue(list);
 assert.deepEqual(batch.passes.flat().map(c=>c.kind),[0,1,2,2,0]);
 assert.deepEqual(batch.passes[2].map(d=>d.data[0]),[10,300]);
});
test('200 remains retain all visible geometry, reuse settled poses, invalidate on impact, fade, resize and NEW',()=>{
 const {host,totals}=fake(),draw=new BugDraw(host),saved=Math.random;
 let seed=42;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 try{
  const marks=Array.from({length:200},(_,i)=>{
   const b=spawnBug(428,926,i%5,i%5,{x:110+(i%15)*14,y:130+Math.floor(i/15)*49});
   const m=makeSquash(b,i%2?'collapse':'stain',1,undefined,2);m.age=3.2;return m;
  });
  const run=(list,w=428)=>{
   totals.calls=totals.bytes=0;
   for(const marks of list)draw.draw({marks,bugs:[],electricSmoke:{puffs:[]}},w,2000);
   return {calls:totals.calls,bytes:totals.bytes};
  };
  const single=run(marks.map(m=>[m])),combined=run([marks]);
  console.log('REMAINS_SUBMISSION',JSON.stringify({single,combined}));
  assert(combined.calls<single.calls*.5);
  assert.equal(combined.bytes,single.bytes);
  assert.deepEqual(run([marks]),{calls:combined.calls,bytes:0});
  assert.equal(draw.cachedMarks,200);
  marks[1].age=0;marks[1].body='stain';marks[1].death=undefined;
  marks[3].age=4.2;
  run([marks]);assert.equal(draw.cachedMarks,199);
  marks[1].age=3.2;run([marks]);
  const beforeFade=run([marks]);assert.equal(beforeFade.bytes,0);
  marks[3].age=4.5;
  assert(run([marks]).bytes>0);
  assert.equal(draw.cachedMarks,200);
  run([marks],390);assert.equal(draw.cachedMarks,0);
  assert.deepEqual(run([[]]),{calls:0,bytes:0});assert.equal(draw.cachedMarks,0);
 }finally{Math.random=saved;}
});
test('fully open tiles discard meshes and uploads, then recover on replacement and reset',()=>{
 const {host,totals}=fake(),field=new MaterialField(),coverage=new ThroughCoverage(field);
 host.w=390;host.h=844;host.setMaterial(field);
 host.fullyOpen=(...args)=>coverage.fullyOpen(...args);
 const block=(x)=>patch('black',5,[[x,0],[129,0],[129,129],[x,129]]);
 const paint=()=>{coverage.sync(844);host.updateMaterial();};
 const key='1:1';
 field.replace('cut',[block(65)]);paint();assert(host.materialTiles.has(key));
 field.replace('cut',[block(0)]);paint();
 assert(host.voidTiles.has(key)&&!host.materialTiles.has(key));assert(totals.disposed>0);
 const lower=Array.from({length:1000},(_,i)=>patch('under'+i,2,[[78,78],[90,78],[90,90],[78,90]]));
 totals.bytes=0;field.replace('lower',lower);paint();
 assert.equal(totals.bytes,0);assert.equal(field.count,1001);
 assert(host.openPixels(65,65,125,125,1));
 field.replace('cut',[block(64.000001)]);paint();
 assert(host.materialTiles.has(key)&&!host.voidTiles.has(key));assert(totals.bytes>0);
 field.reset();paint();assert.equal(host.voidTiles.size+host.materialTiles.size,0);
});
test('packed fade affects only alpha, never mutates the saved run or its neighbors',()=>{
 const {host}=fake();
 for(const [stream,stride,alpha] of [[new NativeShapes(host.gl),7,5],[new NativeLines(host.gl),9,7],[new DropBatch(host.gl),10,9]]){
  const data=Float32Array.from({length:stride*2},(_,i)=>(i+1)/32),copy=data.slice();
  stream.appendPacked(data,1);
  stream.appendPacked(data,.25);
  stream.appendPacked(data,1);
  const packed=stream.takePacked();
  assert.deepEqual(data,copy);
  assert.deepEqual(packed.slice(0,stride*2),copy);
  assert.deepEqual(packed.slice(stride*2,stride*4),copy.map((v,i)=>i%stride===alpha?v*.25:v));
  assert.deepEqual(packed.slice(stride*4),copy);
  assert.equal(stream.packedCount,0);
 }
});
