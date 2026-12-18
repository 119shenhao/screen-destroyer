import test from 'node:test';
import assert from 'node:assert/strict';
import {BugDraw,makeSquash,spawnBug} from '../src/bugs.ts';
import {MaterialField,patch} from '../src/material-surface.ts';
import {ThroughCoverage} from '../src/through-coverage.ts';
import {NativeScene} from '../src/engine-native/scene.ts';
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
 list.fill(10,10,box,color);list.flushFills();
 list.line(box,1,color);list.flushLines();
 list.add(10,10,1,0,3,2,color,1);
 list.fill(10,10,box,color);list.flushFills();
 list.add(300,300,1,0,2,2,color,1);
 batch.begin(390,844,.3);batch.enqueue(list);
 assert.deepEqual(batch.passes.flat().map(c=>c.kind),[0,1,2,2,0]);
 assert.deepEqual(batch.passes[2].map(d=>d.x),[10,300]);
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
  run([marks]);assert.equal(draw.cachedMarks,198);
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
