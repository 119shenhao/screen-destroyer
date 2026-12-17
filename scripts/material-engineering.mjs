// Repeated, isolated CPU validation of compact state/geometry, exact prior evidence.
// Peak process RSS includes inputs and runtime. GC is never forced in timed replay.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {getHeapStatistics,getHeapSpaceStatistics} from 'node:v8';
import assert from 'node:assert/strict';
import {prepareBoundedFloat} from './prepare-bounded-clip.mjs';
import {createMaterialGeometryEngine} from '../src/material-geometry-engine.ts';
import {integerClip} from '../src/material-clip-kernel.ts';
import {MaterialStateField} from '../src/material-state-field.ts';
import {patch} from '../src/material-surface.ts';
const root=path.resolve('native-game-results'),input=path.join(root,'material-density'),out=path.join(root,'material-engineering');
fs.mkdirSync(out,{recursive:true});
const file=n=>path.join(out,n),read=(dir,n)=>JSON.parse(fs.readFileSync(path.join(dir,n),'utf8'));
const write=(n,v)=>{const p=file(n);fs.writeFileSync(p+'.tmp',JSON.stringify(v));fs.renameSync(p+'.tmp',p);};
const log=(n,v)=>fs.writeSync(1,n+' '+JSON.stringify(v)+'\n');
const mem=()=>{const m=process.memoryUsage(),v=getHeapStatistics();return {rssMiB:m.rss/1048576,peakRssMiB:process.resourceUsage().maxRSS/1024,heapMiB:m.heapUsed/1048576,heapCapacityMiB:m.heapTotal/1048576,externalMiB:m.external/1048576,arrayBuffersMiB:m.arrayBuffers/1048576,mallocMiB:v.malloced_memory/1048576,spaces:getHeapSpaceStatistics().map(s=>({name:s.space_name,usedMiB:s.space_used_size/1048576,sizeMiB:s.space_size/1048576}))};};
const encode=l=>{const v={intact:0,damaged:1,absent:2};return l.exposed+':'+v[l.glass]+v[l.lcd]+v[l.backlight]+v[l.board]+':'+Number(l.through);};
const [mode='run',variant='compact',s='8',d='50000',rep='1']=process.argv.slice(2);
const sizes=[8,16],densities=[5000,10000,20000,30000,50000];
const fixture=()=>JSON.parse(fs.readFileSync(new URL('fixtures/material-clip-pathology.json',import.meta.url),'utf8'));
const areas50=[257176.05900528844,213606.4693926229,152582.52192348256,67850.17464165723];
const areasFor=d=>d===50000?areas50:read(input,'areas-'+d+'.json');
const stats=a=>{const b=a.slice().sort((a,b)=>a-b);return {p50:b[Math.ceil(b.length*.5)-1],p95:b[Math.ceil(b.length*.95)-1],p99:b[Math.ceil(b.length*.99)-1],max:b.at(-1)};};
const tolerance=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<=Math.max(1e-5,Math.abs(b[i])*1e-9));
async function engine(variant){const backend=(await import(prepareBoundedFloat(variant==='compact'))).default;return createMaterialGeometryEngine(backend);}
function settle(f,patches,tag){
 const times=[],samples=[],start=performance.now();let maxStamp=0,peakIndex=-1;
 for(let i=0;i<patches.length;i+=8){
  const t=performance.now();
  for(let j=i;j<Math.min(i+8,patches.length);j++){
   const a=performance.now();f.stamp(patches[j]);const ms=performance.now()-a;
   if(ms>maxStamp){maxStamp=ms;peakIndex=j;}
  }
  f.takeDirty();
  const ms=performance.now()-t;times.push(ms);
  if(ms>=100)log('ENGINEERING_SLOW_BATCH',{tag,index:i,ms,...mem()});
  if(i%5000===0||i+8>=patches.length){
   const row={tag,processed:Math.min(i+8,patches.length),elapsedMs:performance.now()-start,...mem()};samples.push(row);
  }
 }
 return {elapsedMs:performance.now()-start,batch:stats(times),maxStamp,peakIndex,samples};
}
function check(f,oracle,expected){
 let mismatches=0;const examples=[];
 for(let i=0;i<oracle.points.length;i++){
  const [x,y]=oracle.points[i],actual=encode(f.layers(x,y));
  if(actual!==oracle.layers[i]){mismatches++;if(examples.length<10)examples.push({x,y,actual,expected:oracle.layers[i]});}
 }
 const areas=[0,1,2,3].map(i=>f.removedArea(i)),areaDelta=areas.map((x,i)=>x-expected[i]);
 return {mismatches,probeCount:oracle.points.length,examples,areas,areaDelta,areaPassed:tolerance(areas,expected)};
}
function gcMem(){global.gc();return mem();}
async function replay(){
 const size=Number(s),density=Number(d),repeat=Number(rep),k=await engine(variant),imported=gcMem();
 const patches=read(input,'snapshot-'+density+'.json'),oracle=read(input,'oracle-'+density+'.json'),expected=areasFor(density);
 const loaded=gcMem(),f=new MaterialStateField(390,844,size,k.clipper,variant==='compact');
 const before=gcMem(),timing=settle(f,patches,variant+'-'+size+'-'+density+'-'+repeat),after=mem();
 const correctness=check(f,oracle,expected),geometry=f.snapshot(),retained=gcMem(),clipStats=k.statistics();
 f.reset();f.takeDirty();assert.equal(f.snapshot().tiles,0);assert.equal(f.throughArea,0);
 const reset=gcMem(),peak=reset.peakRssMiB;
 const result={variant,size,density,repeat,actualPatches:patches.length,timing,correctness,geometry,clipStats,phases:{imported,loaded,before,after,retained,reset},retainedHeapDeltaMiB:retained.heapMiB-before.heapMiB,resetHeapDeltaMiB:reset.heapMiB-before.heapMiB,peakRssMiB:peak,passed:timing.batch.max<100&&peak<256&&correctness.mismatches===0&&correctness.areaPassed};
 write('replay-'+variant+'-'+size+'-'+density+'-'+repeat+'.json',result);
 log('ENGINEERING_REPLAY',{variant,size,density,repeat,actualPatches:patches.length,elapsedMs:timing.elapsedMs,batch:timing.batch,maxStamp:timing.maxStamp,peakIndex:timing.peakIndex,peakRssMiB:peak,retainedHeapDeltaMiB:result.retainedHeapDeltaMiB,resetHeapDeltaMiB:result.resetHeapDeltaMiB,mismatches:correctness.mismatches,areaPassed:correctness.areaPassed,clipStats,geometry,passed:result.passed});
}
async function resetCycles(){
 const size=Number(s),k=await engine('compact'),patches=read(input,'snapshot-50000.json'),oracle=read(input,'oracle-50000.json'),f=new MaterialStateField(390,844,size,k.clipper,true);
 const baseline=gcMem(),cycles=[];
 for(let i=0;i<3;i++){
  const t=settle(f,patches,'reset-'+size+'-'+i),correctness=check(f,oracle,areas50),live=gcMem();
  f.reset();f.takeDirty();assert.equal(f.snapshot().tiles,0);assert.equal(f.throughArea,0);const after=gcMem();
  const r={cycle:i+1,batch:t.batch,live,after,mismatches:correctness.mismatches,areaPassed:correctness.areaPassed,geometry:f.snapshot()};cycles.push(r);log('ENGINEERING_RESET_CYCLE',{size,...r});
 }
 const drift=cycles.at(-1).after.heapMiB-cycles[0].after.heapMiB;
 const result={size,baseline,cycles,postResetHeapDriftMiB:drift,passed:cycles.every(r=>r.batch.max<100&&r.after.peakRssMiB<256&&r.mismatches===0&&r.areaPassed)&&drift<8};
 write('reset-'+size+'.json',result);log('ENGINEERING_RESET_SUMMARY',{size,drift,passed:result.passed});
}
async function precision(){
 const a=await engine('baseline'),b=await engine('compact'),clip=b.clipper,rows=[];
 for(const r of fixture()){
  const t=performance.now();assert.deepEqual(clip[r.kind](r.first,...r.rest),r.expected);rows.push({id:r.id,ms:performance.now()-t});
 }
 for(const size of sizes)for(const gap of [.02,1e-6,1e-9,1e-11]){
  const f=new MaterialStateField(64,64,size,clip,true);
  f.stamp(patch('left',5,[[0,0],[32-gap/2,0],[32-gap/2,64],[0,64]]));
  f.stamp(patch('right',5,[[32+gap/2,0],[64,0],[64,64],[32+gap/2,64]]));
  assert.equal(f.at(32,25),0);assert.equal(f.at(31,25),5);assert.equal(f.at(33,25),5);assert.ok(f.throughArea<4096);
 }
 const box=(x,y,X,Y)=>[[[x,y],[X,y],[X,Y],[x,Y],[x,y]]];
 const hole=clip.difference(box(0,0,10,10),box(2,2,8,8)),island=clip.union(hole,box(4,4,6,6));
 assert.equal(hole.length,1);assert.equal(hole[0].length,2);assert.equal(island.length,2);
 for(const size of sizes){
  const f=new MaterialStateField(64,64,size,clip,true);
  const p=(d,x,X)=>patch('p'+d,d,[[x,0],[X,0],[X,32],[x,32]]);
  f.stamp({...p(2,0,32),clearLCD:true});assert.equal(f.layers(5,5).lcd,'intact');f.stamp(p(2,0,32));assert.equal(f.layers(5,5).lcd,'damaged');
  f.stamp(p(3,8,24));f.stamp(p(4,8,24));f.stamp(p(5,8,24));assert.deepEqual([0,1,2,3].map(i=>f.removedArea(i)),[1024,512,512,512]);f.reset();assert.equal(f.throughArea,0);
 }
 for(const n of [150,500,1500,2500]){
  const polys=Array.from({length:n},(_,i)=>box(i*3,0,i*3+1,1));
  const t=performance.now(),u=clip.union(polys),ms=performance.now()-t;assert.equal(u.length,n);rows.push({id:'legal-'+n,ms});
 }
 assert.throws(()=>clip.union(Array.from({length:4100},(_,i)=>box(i*3,0,i*3+1,1))),/input vertex budget/);
 // Identical accepted fragments and exact output compare at each transition;
 // only proven-not-full queries are skipped, no geometry simplification.
 const cuts=read(input,'snapshot-5000.json').slice(0,512);
 for(const size of sizes){
  const f=new MaterialStateField(390,844,size,a.clipper,false),g=new MaterialStateField(390,844,size,b.clipper,true);
  for(const p of cuts){assert.equal(f.stamp(p),g.stamp(p));assert.deepEqual(f.takeDirty(),g.takeDirty());}
  assert.deepEqual([0,1,2,3].map(i=>f.removedArea(i)),[0,1,2,3].map(i=>g.removedArea(i)));
  assert.equal(f.snapshot().vertices,g.snapshot().vertices);
  assert.ok(g.stats.coverageProofSkips>0&&g.stats.clipCalls<f.stats.clipCalls);
 }
 const passed=rows.filter(r=>!r.id.startsWith('legal')).every(r=>r.ms<100);
 write('precision.json',{passed,rows});log('ENGINEERING_PRECISION',{passed,rows});if(!passed)process.exitCode=1;
}
function child(args,timeout){
 const r=spawnSync(process.execPath,['--experimental-strip-types','--expose-gc',fileURLToPath(import.meta.url),...args],{stdio:'inherit',timeout,killSignal:'SIGKILL'});
 const v={args,status:r.status,signal:r.signal,error:r.error?.code??null};log('ENGINEERING_WORKER',v);return v;
}
if(mode==='replay')await replay();
else if(mode==='reset')await resetCycles();
else if(mode==='precision')await precision();
else if(mode==='run'){
 assert.equal(createHash('sha256').update(fs.readFileSync(path.join(input,'snapshot-50000.json'))).digest('hex'),'e6b82c2d0250b592c45627c523f33b5593fbb104cc1c0924c09705daa5cca89a');
 const workers=[child(['precision'],60000)],rows=[],resets=[];
 // Baseline full-density paired control, and all five density snapshots
 // three times per size, separate processes, no forced GC in timed interval.
 for(const size of sizes)for(const density of densities)for(let repeat=1;repeat<=3;repeat++){
  const names=density===50000?(repeat%2?['baseline','compact']:['compact','baseline']):['compact'];
  for(const name of names){
   workers.push(child(['replay',name,String(size),String(density),String(repeat)],90000));
   const n='replay-'+name+'-'+size+'-'+density+'-'+repeat+'.json';if(fs.existsSync(file(n)))rows.push(read(out,n));
  }
 }
 for(const size of sizes){workers.push(child(['reset','compact',String(size)],300000));if(fs.existsSync(file('reset-'+size+'.json')))resets.push(read(out,'reset-'+size+'.json'));}
 const compact=rows.filter(r=>r.variant==='compact'),baseline=rows.filter(r=>r.variant==='baseline'),p=fs.existsSync(file('precision.json'))?read(out,'precision.json'):null;
 const passed=!!p?.passed&&compact.length===30&&baseline.length===6&&resets.length===2&&compact.every(r=>r.passed)&&resets.every(r=>r.passed)&&workers.every(w=>w.status===0);
 const summary={sha:process.env.GITHUB_SHA,passed,rows:rows.map(r=>({variant:r.variant,size:r.size,density:r.density,repeat:r.repeat,passed:r.passed,batch:r.timing.batch,peakRssMiB:r.peakRssMiB,elapsedMs:r.timing.elapsedMs,resetHeapDeltaMiB:r.resetHeapDeltaMiB,retainedHeapDeltaMiB:r.retainedHeapDeltaMiB,clipCalls:r.geometry.clipCalls,coverageProofSkips:r.geometry.coverageProofSkips,areaPassed:r.correctness.areaPassed,mismatches:r.correctness.mismatches})),resets,workers};
 write('summary.json',summary);log('ENGINEERING_SUMMARY',{passed,compact:compact.length,baseline:baseline.length,failedCompact:summary.rows.filter(r=>r.variant==='compact'&&!r.passed),reset:resets.map(r=>({size:r.size,passed:r.passed,drift:r.postResetHeapDriftMiB})),workerFailures:workers.filter(w=>w.status!==0)});
 if(!passed)process.exitCode=1;
}else throw Error('unknown mode '+mode);
