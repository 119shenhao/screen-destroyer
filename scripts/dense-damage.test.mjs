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

import {NativeScene} from '../src/engine-native/scene.ts';
// In-memory WebGL buffer contract. Verify the actual packed stream and
// stencil ranges across growth, reordering, shrinking, compaction and NEW.
function bufferedScene(){
 const bound=new Map(),buffers=new Map(),gl=new Proxy({
  ARRAY_BUFFER:1,ELEMENT_ARRAY_BUFFER:2,COPY_READ_BUFFER:3,COPY_WRITE_BUFFER:4,
  createBuffer(){return {};},
  deleteBuffer(b){buffers.delete(b);},
  bindBuffer(t,b){bound.set(t,b);},
  bufferData(t,n){buffers.set(bound.get(t),new Uint8Array(n));},
  bufferSubData(t,off,src,start,n){
   buffers.get(bound.get(t)).set(new Uint8Array(src.buffer,src.byteOffset+start*4,n*4),off);
  },
  copyBufferSubData(a,b,i,j,n){
   buffers.get(bound.get(b)).set(buffers.get(bound.get(a)).subarray(i,i+n),j);
  },
  drawElements(mode,n,type,off){
   const data=buffers.get(bound.get(2));assert.ok(off+n*4<=data.byteLength);
  }
 },{get:(o,k)=>o[k]??(()=>true)});
 const scene=new NativeScene({dataset:{},getContext:()=>gl});
 function read(tile){
  const v=tile.shape.retained,vertices=new Uint32Array(buffers.get(v.buffer).buffer);
  tile.pass.draw(gl,null);
  const ids=new Uint32Array(buffers.get(tile.mesh.buffer).buffer,0,tile.mesh.count);
  const result=new Uint32Array(ids.length*7);
  for(let i=0;i<ids.length;i++){
   assert.ok(ids[i]*7<v.length);
   result.set(vertices.subarray(ids[i]*7,ids[i]*7+7),i*7);
  }
  return result;
 }
 return {scene,read,buffers};
}
test('incremental material geometry equals a fresh ordered draw',()=>{
 const f=new MaterialField(),cached=bufferedScene();cached.scene.setMaterial(f);
 let list=[];
 for(let i=0;i<17;i++){
  const x=43+i*2,y=57;
  if(i===12)list=[];
  const p=patch((i%3?'thermal:':'site:')+i,2+i%4,[[x,y],[x+11,y],[x+8,y+12],[x,y+9]]);
  if(i===4)p.clearLCD=true;
  list.push(p);f.replace('mixed',list);
  if(i<3)f.markGunContact(47,61);
  cached.scene.uploads=0;cached.scene.updateMaterial();
  const fresh=bufferedScene();fresh.scene.setMaterial(f);fresh.scene.updateMaterial();
  for(const [k,tile] of fresh.scene.materialTiles){
   const old=cached.scene.materialTiles.get(k);
   assert.deepEqual(cached.read(old),fresh.read(tile));
   for(const key of ['solids','details','shadow'])assert.deepEqual(old.pass[key],tile.pass[key]);
  }
  if(i===11)assert.ok(cached.scene.uploads<fresh.scene.uploads);
 }
 f.reset();cached.scene.updateMaterial();assert.equal(cached.buffers.size,0);
});

test('point queries and exclusion survive replacement, archived cuts and reset',()=>{
 const f=new MaterialField();
 const box=(d,a)=>patch('contact:0',d,[[a,8],[a+14,8],[a+14,24],[a,24]]);
 f.commit('test',[box(2,8)]);f.commit('test',[box(4,60)]);
 assert.equal(f.at(12,12),2);assert.equal(f.at(64,12),4);
 assert.equal(f.at(64,12,'contact'),0);
 f.replace('test',[box(5,71)]);
 assert.equal(f.at(64,12),0);assert.equal(f.at(72,12),5);
 f.reset();assert.equal(f.at(12,12),0);assert.equal(f.at(72,12),0);
});
