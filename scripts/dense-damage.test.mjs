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
 e.pelletImpact=(x,y)=>s.hit(x/390,y/844,'shotgun');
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

test('dense corrosion reuses unchanged outlet grades and stable identities across seams',t=>{
 const {e,c,flush}=fixture(t,1337);
 for(let i=0;i<200;i++)e.dose('acid',100+i%16*10,200+Math.floor(i/16)*10,1,1);
 flush();
 const old=new Set(c.mouths);assert.equal(c.count,200);
 e.dose('acid',180,320,1,1);flush();
 assert.equal(c.count,201);assert.equal(c.mouths.filter(m=>old.has(m)).length,200);
 assert.equal(c.rebuiltMouths,1);
 const a=c.mouthAt(100,200),revision=c.revision;
 assert.equal(c.widen(100,200,[[99,198],[112,198],[112,203],[99,203]],2,false),false);
 assert.equal(c.mouthAt(100,200),a);assert.equal(c.revision,revision);
});

test('incremental unions match rebuilding with seams, bridges, removals and resize',()=>{
 const f=new MaterialField(),c=new ThroughCoverage(f),list=[];
 for(let i=0;i<30;i++){
  const x=53+i%5*7,y=49+(i*13)%42;
  list.push(patch(String(i),5,[[x,y],[x+8,y],[x+8,y+9],[x,y+9]]));
  if(i===21)list.splice(0,11);
  const height=i<18?844:780;
  f.replace('cuts',list);c.sync(height);
  const fresh=new ThroughCoverage(f);fresh.sync(height);
  assert.equal(c.count,fresh.count);
  assert.ok(Math.abs(c.fraction-fresh.fraction)<1e-9);
  for(const p of list){
   const [u,v]=p.points[0];
   assert.equal(c.mouthAt(u+1,v+1)?.level,fresh.mouthAt(u+1,v+1)?.level);
  }
 }
});

test('a new contact does not enumerate the history, even inside a volley',t=>{
 const {s,e,flush}=fixture(t,12);
 for(let i=0;i<30;i++)s.hit(.1+i*.02,.1,'smg');
 e.dose('acid',100,300,1,1);flush();
 t.mock.method(s.progress.cells,'values',()=>assert.fail('historical contact replay'));
 t.mock.method(e.cells,Symbol.iterator,()=>assert.fail('historical corrosion replay'));
 e.dose('acid',130,300,1,2);
 e.start('shotgun',200,430,2,390,844,()=>{});
 flush();assert.equal(s.field.at(130,300),5);
 assert.equal(e.materialDirty.size+s.progress.materialDirty.size,0);
});
