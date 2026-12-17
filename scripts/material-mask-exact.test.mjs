import test from 'node:test';
import assert from 'node:assert/strict';
import {RasterMaterialMask} from './material-mask-prototype.mjs';
import {ExactMaskGuard} from './material-mask-gpu.mjs';
import {MaterialField,patch,contains} from '../src/material-surface.ts';
import {exposedParts} from '../src/material-mask.ts';
import clipping from '../src/clip.ts';
import {materialProfiler as mp} from '../src/material-profiler.ts';
import {ThroughCoverage} from '../src/through-coverage.ts';
function rect(id,x,y,w,h){return patch(id,5,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);}
test('exact coverage rejects raster false completion and false connected hole',()=>{
 const mask=new RasterMaterialMask(390,128),field=new MaterialField(),coverage=new ThroughCoverage(field),guard=new ExactMaskGuard(mask,field,coverage);
 const cuts=[rect('a',0,0,194.99,128),rect('b',195.01,0,194.99,128)];
 for(const p of cuts)mask.stamp(p);
 field.commit('test',cuts);
 assert.equal(mask.fraction,1);
 assert.equal(guard.complete(),false);
 assert.ok(guard.fraction()<1);
 assert.equal(guard.solidAt(195,64),true);
 assert.equal(guard.mouthAt(195,64),undefined);
 const left=guard.mouthAt(100,64),right=guard.mouthAt(290,64);
 assert.ok(left&&right);assert.notEqual(left.id,right.id);
 const last=rect('last',194.98,0,.04,128);mask.stamp(last);field.commit('test',[last]);
 assert.equal(guard.complete(),true);
 field.reset();mask.reset();assert.equal(guard.complete(),false);
});

const shell=(id,depth,x,y,w,h)=>patch(id,depth,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);
const ringArea=r=>Math.abs(r.reduce((a,p,i)=>{const q=r[(i+1)%r.length];return a+p[0]*q[1]-p[1]*q[0];},0))/2;
const area=polys=>polys.reduce((a,p)=>a+ringArea(p[0])-p.slice(1).reduce((n,r)=>n+ringArea(r),0),0);
const asPoly=p=>[[...p.points,p.points[0]]];
function local(field,cut){
 return exposedParts(field,cut,['0:0']).map((p,i)=>patch('result:'+i,cut.depth,p));
}
test('dense inherited material clips local contours, agrees with whole-mask coverage',()=>{
 const f=new MaterialField(),cut=shell('cut',4,17,17,26,26);
 const history=Array.from({length:19},(_,i)=>{
  const x=13+(i%5)*7,y=13+Math.floor(i/5)*9;
  return patch('h'+i,3,Array.from({length:28},(_,j)=>{
   const a=j*Math.PI/14,r=8+.6*Math.sin(j*2+i);
   return [x+r*Math.cos(a),y+r*Math.sin(a)];
  }));
 });
 f.commit('old',history);
 const reference=clipping.intersection(asPoly(cut),history.map(asPoly));
 mp.setEnabled(true);
 try{
  const result=mp.run('hit',()=>local(f,cut),undefined,true);
  assert.equal(mp.snapshot().metrics['clip-local']?.calls,1);
  assert.ok(Math.abs(result.reduce((a,p)=>a+ringArea(p.points),0)-area(reference))<1e-6);
  for(let y=17.137;y<43;y+=.43)for(let x=17.193;x<43;x+=.41)
   assert.equal(result.some(p=>contains(p,x,y)),history.some(p=>contains(p,x,y)),x+','+y);
 }finally{mp.setEnabled(false);}
});
test('strict covered shortcut keeps full outline, but concave notch and tiny slit remain',()=>{
 const f=new MaterialField(),cut=shell('cut',4,20,20,10,10);
 f.commit('old',[shell('cover',3,10,10,30,30)]);
 mp.setEnabled(true);
 try{
  const out=mp.run('hit',()=>local(f,cut),undefined,true);
  assert.equal(mp.snapshot().metrics['clip-covered']?.calls,1);
  assert.equal(out.reduce((a,p)=>a+ringArea(p.points),0),100);
 }finally{mp.setEnabled(false);}
 f.reset();
 const notch=patch('notch',3,[[10,10],[40,10],[40,40],[26,40],[26,22],[24,22],[24,40],[10,40]]);
 f.commit('old',[notch]);
 const out=local(f,cut);
 assert.equal(out.some(p=>contains(p,25,25)),false);
 assert.equal(out.some(p=>contains(p,21,25)),true);
 f.reset();
 const left=shell('left',4,10,10,14.99,30),right=shell('right',4,25.01,10,15,30);
 // Multiple coincident historical shapes force the local path without
 // silently sealing the 0.02 logical-pixel material gap.
 f.commit('old',Array.from({length:8},(_,i)=>({...(i%2?left:right),id:'slit'+i})));
 const deep=shell('deep',5,20,20,10,10),pieces=local(f,deep);
 assert.equal(pieces.some(p=>contains(p,25,25)),false);
 assert.equal(pieces.some(p=>contains(p,22,25)),true);
 assert.equal(pieces.some(p=>contains(p,28,25)),true);
 assert.ok(Math.abs(pieces.reduce((a,p)=>a+ringArea(p.points),0)-99.8)<1e-6);
 f.commit('deep',pieces);assert.equal(f.at(25,25),0);
 f.reset();assert.deepEqual(local(f,deep),[]);
});
