import test from 'node:test';import assert from 'node:assert/strict';import {BombState,bombSamples} from '../src/bomb.ts';
test('independent fuses, one explosion per placement and reset',()=>{const s=new BombState(),hits=[];const fire=(x,y)=>hits.push([x,y]);s.place(.2,.3,0);s.place(.8,.4,.3);s.step(1.19,fire);assert.equal(hits.length,0);s.step(1.2,fire);assert.deepEqual(hits,[[.2,.3]]);s.step(1.5,fire);assert.deepEqual(hits,[[.2,.3],[.8,.4]]);assert(s.shake(1.51)>0);s.step(3,fire);assert.equal(s.animating,false);s.place(.1,.1,3);s.reset();s.step(5,fire);assert.equal(hits.length,2);assert.equal(s.count,0);});
test('bounded placement and finite audio',()=>{const s=new BombState();for(let i=0;i<24;i++)assert(s.place(.5,.5,0));assert.equal(s.place(.5,.5,0),false);const pcm=bombSamples(24000);assert.equal(pcm[0],0);assert.equal(pcm.at(-1),0);assert(pcm.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));});

import {writePuffs} from '../src/engine-native/blast-smoke.ts';
import {filterTileTriangles} from '../src/engine-native/shapes.ts';
test('24 simultaneous blasts preserve all 528 smoke trajectories, radii and opacity',()=>{
 const s=new BombState();
 for(let i=0;i<24;i++)s.place(i/25,.5,0);
 s.step(1.2,()=>{});
 const out=new Float32Array(24*22*4);
 assert.equal(writePuffs(out,s.blasts,1.6,844),out.length);
 let k=0;
 for(const b of s.blasts)for(let i=0;i<22;i++){
  const q=b.seed+i*2.399,a=1.6-b.at,dist=(35+i%7*10)*(1-Math.exp(-a*7));
  for(const v of [b.x*390+Math.cos(q)*dist,b.y*844+Math.sin(q)*dist-a*22,5+a*20+i%4*2,Math.sin(Math.PI*Math.min(1,a/.85))*.18])
   assert.equal(out[k++],Math.fround(v));
 }
});
test('mesh filtering keeps complete crossing triangles, stencil margin, tint and ordering',()=>{
 const tri=(x,y,X,Y,u,v)=>[x,y,1,2,3,4,5,X,Y,6,7,8,9,10,u,v,11,12,13,14,15];
 const prefix=tri(-9,-10,-9,-11,-8,-10),cross=tri(-5,-7,90,1,0,90);
 const margin=tri(-1,0,-1,2,-1.5,1),dup=tri(0,0,2,1,0,0);
 const d=new Float32Array([...prefix,...prefix,...cross,...dup,...margin]);
 const end=filterTileTriangles(d,21,d.length,-2,-2,66,66);
 assert.deepEqual([...d.slice(0,end)],[...prefix,...cross,...margin]);
});

import {BlastSmoke} from '../src/engine-native/blast-smoke.ts';
test('a run of 24 adjacent late smoke groups draws all 528 instances once and respects group offsets',()=>{
 const calls=[],offsets=[];
 const gl=new Proxy({
  drawArraysInstanced:(...a)=>calls.push(a),
  vertexAttribPointer:(i,n,t,f,stride,off)=>{if(i===1)offsets.push(off);},
 },{get:(o,k)=>o[k]??(typeof k==='string'&&k.toUpperCase()===k?k:()=>({}))});
 const smoke=new BlastSmoke(gl);
 smoke.draw(0,844,24);smoke.draw(5,844,3);
 assert.deepEqual(calls,[[gl.TRIANGLE_FAN,0,22,528],[gl.TRIANGLE_FAN,0,22,66]]);
 assert.deepEqual(offsets,[0,5*22*16]);
});

import {flashMesh} from '../src/engine-native/blast-flash.ts';
import {NativeShapes,ink} from '../src/engine-native/shapes.ts';
test('flash triangle covers the viewport and retains both original gradient bands in the same order',()=>{
 const gl=new Proxy({},{get:()=>()=>({})});
 const mesh=flashMesh(),ref=new NativeShapes(gl);
 assert.deepEqual([mesh[0],mesh[1],mesh[6],mesh[7],mesh[12],mesh[13]],[-1,-1,3,-1,-1,3]);
 for(let i=0;i<3;i++)assert.deepEqual(mesh.slice(i*6+2,i*6+6),Float32Array.from(ink(0xfff6cf,.16)));
 ref.radial(0,0,1,[[0,ink(0xfffff5)],[.3,ink(0xffd166,.85)],[1,ink(0xff7216,0)]]);
 const orig=ref.takePacked();
 assert.equal(mesh.length/6-3,orig.length/7);
 for(let i=0;i<orig.length/7;i++)assert.deepEqual(mesh.slice(18+i*6,24+i*6),orig.slice(i*7,i*7+6));
});
