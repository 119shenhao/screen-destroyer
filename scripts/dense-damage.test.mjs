import test from 'node:test';
import assert from 'node:assert/strict';
import {createMaterialSurface, MaterialField, patch} from '../src/material-surface.ts';
import {ThroughCoverage} from '../src/through-coverage.ts';
import {ExtraState} from '../src/extra-weapons.ts';
import {DrillDamage} from '../src/drill.ts';
import {SawDamage} from '../src/saw.ts';
import {Damage} from '../src/damage.ts';

function fixture(t,seed){
 const saved=globalThis.document;
 t.after(()=>{if(saved===undefined)delete globalThis.document;else globalThis.document=saved});
 globalThis.document={createElement:()=>({style:{},setAttribute(){}})};
 t.mock.method(Math,'random',()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296));
 const game={clientHeight:844,clientWidth:390,append(){}},e=new ExtraState();
 const s=createMaterialSurface(game,new Damage(),new DrillDamage(),new SawDamage(),e);
 const c=new ThroughCoverage(s.field);
 e.pelletImpact=(x,y)=>{s.sync();return s.hit(x/390,y/844,'shotgun')};
 e.puncture=s.puncture;e.materialAt=s.atLogical;
 const flush=()=>{s.sync();c.sync(844)};
 flush();
 return {s,c,e,flush};
}
for(const seed of [42,22,123])test('overlapping volleys survive repeated material sync, seed '+seed,t=>{
 const {e,s,c,flush}=fixture(t,seed);
 let fraction=0,hits=0;
 for(let i=0;i<24;i++){
  e.start('shotgun',196+26*Math.sin(i*2),345+45*Math.cos(i*1.8),i*.25,390,844,()=>hits++);
  flush();flush();
  assert.ok(c.fraction+1e-10>=fraction);
  fraction=c.fraction;
 }
 assert.equal(hits,192);assert.ok(fraction>0);
 s.resetGuarantee();s.progress.reset();e.reset();flush();
 assert.equal(c.count,0);assert.equal(s.field.count,0);
});

import {resilient} from '../src/clip.ts';
import ops from 'polygon-clipping';
test('independent recovery keeps islands, holes and overlapping solid regions',()=>{
 const box=(a,b)=>[[[a,a],[b,a],[b,b],[a,b],[a,a]]];
 const a=[[...box(0,12),...box(2,10)],box(4,8)],b=[box(5,9),box(7,11)];
 for(const kind of ['intersection','union','difference']){
  let calls=0;
  const retry=resilient(()=>{if(++calls===1)throw Error('Unable to find segment in SweepLine tree.');
    throw RangeError('Maximum call stack size exceeded')},kind);
  assert.deepEqual(ops.xor(retry(a,b),ops[kind](a,b)),[]);
  assert.equal(calls,2);
 }
});

import {FrameGuard} from '../src/frame-guard.ts';
test('bad frames cannot strand the RAF handle or spin on permanent failures',()=>{
 const guard=new FrameGuard(),calls=[];
 const fail=()=>guard.run(()=>{throw Error('bad geometry')},retry=>calls.push(retry));
 fail();guard.run(()=>{},assert.fail);fail();fail();fail();
 assert.deepEqual(calls,[true,true,true,false]);
 assert.equal(guard.failures,4);guard.reset();fail();assert.equal(calls.at(-1),true);
});
