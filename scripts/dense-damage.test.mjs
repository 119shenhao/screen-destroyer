import test from 'node:test';
import assert from 'node:assert/strict';
import {createMaterialSurface, MaterialField, patch} from '../src/material-surface.ts';
import {ThroughCoverage} from '../src/through-coverage.ts';
import {ExtraState} from '../src/extra-weapons.ts';
import {layerFloor,THRESHOLDS,FIELD_LIMITS} from '../src/material-layers.ts';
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
  assert.equal(calls,1,'no second floating sweep');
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
 const {s,e,c,flush}=fixture(t,1337);
 for(let i=0;i<200;i++)e.dose('acid',100+i%16*10,200+Math.floor(i/16)*10,.88,1);
 flush();
 const old=new Set(c.mouths);assert.equal(c.count,200);
 // This site touches pre-existing shallow cores. Account for the inherited
 // material floor, so the fixture creates an initial hole, not a saturated one.
 const surface=s.field.at(180,320),initial=THRESHOLDS.acid[5];assert.ok(surface<5);
 const inherited=surface>=2?layerFloor('acid',surface):0;
 e.dose('acid',180,320,initial-inherited+1e-9,1);
 const depth=e.cells.get('18:32').acid;
 assert.ok(depth>=initial&&depth<FIELD_LIMITS.acid);
 flush();
 assert.equal(c.count,201);assert.equal(c.mouths.filter(m=>old.has(m)).length,200);
 assert.equal(c.rebuiltMouths,1);
 const a=c.mouthAt(100,200),revision=c.revision;
 assert.equal(c.widen(100,200,[[99,198],[112,198],[112,203],[99,203]],2,false),false);
 assert.equal(c.mouthAt(100,200),a);assert.equal(c.revision,revision);
});

test('continued corrosion joins initially separate holes without losing remaining material accounting',t=>{
 const {s,e,c,flush}=fixture(t,1337);
 e.materialFootprint=(x,y,h)=>s.field.remainingFootprint(x,y,h);
 for(const y of [60,70,80])for(const x of [60,70,80])e.dose('acid',x,y,.88,0);
 flush();assert.equal(c.count,9);assert.notEqual(s.field.at(65,65),5);const before=c.fraction;
 for(const y of [60,70,80])for(const x of [60,70,80])e.dose('acid',x,y,.12+1e-9,1);
 flush();assert.equal(c.count,1);assert.ok(c.fraction>before);
 for(let y=55;y<=85;y+=.5)for(let x=55;x<=85;x+=.5)assert.equal(s.field.at(x,y),5);
 const rebuilt=new ThroughCoverage(s.field);rebuilt.sync(844);assert.equal(rebuilt.count,c.count);assert.ok(Math.abs(rebuilt.fraction-c.fraction)<1e-9);
 const revision=c.revision;flush();assert.equal(c.revision,revision);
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

import {HoleGrowth} from '../src/hole-growth.ts';
import {DropBatch} from '../src/engine-native/drops.ts';
import {exposedParts} from '../src/material-mask.ts';

test('consumed segment and sweep failure recover directly without swallowing unrelated faults',()=>{
 const a=[[[0,0],[8,0],[8,8],[0,8],[0,0]]],b=[[[3,1],[6,1],[6,4],[3,4],[3,1]]];
 for(const message of ["null is not an object (evaluating 'this.rings.length')",
  "Cannot read properties of null (reading 'length')","this.rings is null"]){
  for(const kind of ['intersection','difference','union']){
   for(const second of [false,true]){
    let calls=0;
    const clip=resilient(()=>{
     if(++calls===1&&second)throw Error('SweepLine failure');
     throw new TypeError(message);
    },kind);
    assert.deepEqual(ops.xor(clip(a,b),ops[kind](a,b)),[]);
    assert.equal(calls,1,'no second floating sweep');
   }
  }
 }
 assert.throws(()=>resilient(()=>{throw new TypeError('bad vertex')},'union')(a,b),/bad vertex/);
});

test('dense corrosion spaces admissions without rescanning timers per overdue mouth',t=>{
 const {e,c,flush}=fixture(t,42);
 for(let i=0;i<1455;i++)e.dose('acid',30+i%32*10,200+Math.floor(i/32)*10,.88,1);
 flush();
 assert.equal(c.count,1455);
 const growth=new HoleGrowth(),admitted=[];
 const tick=t=>growth.tick(t,c,1,()=>.5,{admit(b){b.emergence={};admitted.push(b)},chip(){}});
 tick(0);assert.ok(growth.pending>1000);
 t.mock.method(growth.timers,'values',()=>assert.fail('recounted timers'));
 tick(45);tick(45.01);assert.equal(growth.active,1);assert.equal(admitted.length,1);
 admitted[0].dead=true;tick(45.02);assert.equal(growth.active,0);assert.equal(admitted.length,1);
 tick(51.49);assert.equal(admitted.length,1);
 tick(51.5);assert.equal(growth.active,1);assert.equal(admitted.length,2);
 admitted[1].dead=true;tick(51.51);assert.equal(growth.active,0);assert.equal(admitted.length,2);
 tick(57.99);assert.equal(admitted.length,2);
 tick(58);assert.equal(growth.active,1);assert.equal(admitted.length,3);
 growth.reset();assert.equal(growth.active,0);
 let calls=0;
 const fits=c.fits.bind(c);
 t.mock.method(c,'fits',(...args)=>{calls++;return fits(...args)});
 const p=c.refuge(180,350,6,[],Math.random);
 assert.ok(p&&c.validRefuge(p,6));assert.ok(calls<200);
 const home=c.refuge(0,0,6,[],Math.random,true,p);
 assert.ok(home&&Math.hypot(p.x-home.x,p.y-home.y)<1);
 assert.equal(c.refuge(180,350,90,[],Math.random),undefined);
});

test('concave contacts keep exact outer contours and do not fill islands',()=>{
 const f=new MaterialField(),cut=patch('cut',5,[[0,0],[62,0],[62,62],[0,62]]);
 const poly=p=>[[...p,p[0]]];
 const bottom=[[5,5],[55,5],[55,55],[38,55],[38,18],[19,18],[19,55],[5,55]];
 for(const list of [[bottom],[bottom,[[10,36],[53,36],[53,50],[10,50]]]]){
  f.replace('test',list.map((q,i)=>patch(String(i),4,q)));
  const pieces=exposedParts(f,cut,['0:0']);
  const actual=ops.union(...pieces.map(poly)),expected=ops.union(...list.map(poly));
  assert.deepEqual(ops.xor(expected,actual),[]);
  for(const q of pieces){
   const x=q.reduce((n,p)=>n+p[0],0)/q.length,y=q.reduce((n,p)=>n+p[1],0)/q.length;
   for(let i=0;i<q.length;i++){
    const [a,b]=q[i],[u,v]=q[(i+1)%q.length];
    assert.ok((u-a)*(y-b)>=(v-b)*(x-a)-1e-9);
   }
  }
 }
});

test('void tile shortcut respects neighbor pixels, pending changes and subpixel remnants',()=>{
 const f=new MaterialField(),c=new ThroughCoverage(f);
 const cut=x=>patch('a',5,[[x,0],[129,0],[129,65],[x,65]]);
 f.replace('test',[cut(64)]);c.sync(844);
 assert.equal(c.fullyOpen(64.2,.5,127.9,63.9),true);
 assert.equal(c.fullyOpen(63.99,.5,127.9,63.9),false);
 f.replace('test',[cut(64.000001)]);
 assert.equal(c.fullyOpen(64.2,.5,127.9,63.9),false);
 c.sync(844);assert.equal(c.fullyOpen(64.2,.5,127.9,63.9),false);
 f.reset();c.sync(844);assert.equal(c.fullyOpen(64.2,.5,127.9,63.9),false);
});

test('drop stream keeps rotation, fade, 32 facets and one instance per highlight',()=>{
 const calls=[],data=[];
 const gl=new Proxy({
  TRIANGLE_FAN:6,
  bufferSubData(_,offset,src,start,n){data.push(src.slice(start,start+n));},
  drawArraysInstanced(...args){calls.push(args);}
 },{get:(o,k)=>o[k]??(()=>true)});
 const batch=new DropBatch(gl);
 for(let i=0;i<100;i++)batch.add(i,8,0,1,5,2,[.5,.5,.25,.5],.5);
 assert.equal(batch.draw(390,844),4000);assert.equal(batch.draw(390,844),0);
 assert.deepEqual(calls,[[6,0,34,100]]);
 assert.deepEqual([...data[0].slice(-10)],[99,8,0,5,-2,0,.5,.5,.25,.25]);
});

test('material pass skips only covered pixel centers and restores the region scissor',()=>{
 const trace=[];
 const gl=new Proxy({
  COLOR:1,clearBufferfv(target,slot,rgba){trace.push([target,slot,...rgba])},
  scissor(...rect){trace.push(rect)}
 },{get:(o,k)=>o[k]??(()=>true)});
 const scene=new NativeScene({dataset:{},getContext:()=>gl});
 const f=new MaterialField(),c=new ThroughCoverage(f);
 f.replace('test',[patch('void',5,[[0,0],[64,0],[64,64],[0,64]])]);c.sync(844);
 scene.setMaterial(f);scene.w=390;scene.h=844;
 scene.fullyOpen=(...args)=>c.fullyOpen(...args);
 scene.staticRegion={x:0,y:0,w:128,h:64};
 for(const x of [0,64])scene.materialTiles.set(String(x),{
  bounds:{x,y:0,w:64,h:64},shape:{drawRetained(){trace.push('mesh '+x)}}
 });
 scene.materialBoard();
 assert.deepEqual(trace,[[0,780,64,64],[1,0,0,0,0,1],[64,780,64,64],'mesh 64',[0,780,128,64]]);
});

 
// Explicitly requested diagnostic on this one main push; never add a browser
// execution or a recurring long workload to default L1. Re-run manually only.
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const requestedSoak=process.env.SD_SHOTGUN_SOAK==='1'||(process.env.GITHUB_ACTIONS==='true'&&
 execFileSync('git',['log','-1','--format=%s'],{encoding:'utf8'}).trim()==="Run one-shot shotgun material and insect soak diagnostic");
test('owner-requested shotgun CPU soak, original/experimental and no-insect control',{skip:!requestedSoak},()=>{
 const worker=fileURLToPath(new URL('./shotgun-soak-diagnostic.mjs',import.meta.url)),results=[];
 for(const args of [['remaining','42','120'],['remaining','42','0'],['original','42','120']]){
  const r=spawnSync(process.execPath,['--experimental-strip-types',worker,...args],{stdio:'inherit',timeout:90000,killSignal:'SIGKILL'});
  const result={args,status:r.status,signal:r.signal,error:r.error?.code};
  console.log('SOAK_WORKER_RESULT',JSON.stringify(result));results.push(result);
 }
 assert.ok(results.every(r=>r.status===0),'Diagnostic failure or timeout: '+JSON.stringify(results));
});
