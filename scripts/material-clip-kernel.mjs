// Actual forensic artifact + independent full-state candidate evaluation.
// The production clipper is unchanged. Failed precision/performance stays red.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import clipping from '../src/clip.ts';
import {experimentalClipper,integerClip,kernelStats} from '../src/material-clip-kernel.ts';
import {MaterialStateField} from '../src/material-state-field.ts';
import {MaterialField,patch} from '../src/material-surface.ts';
import {sheets} from '../src/physical-layers.ts';

const root=path.resolve('native-game-results'),input=path.join(root,'material-density'),fixtures=path.join(root,'material-pathology'),out=path.join(root,'material-kernel');
fs.mkdirSync(out,{recursive:true});
const read=(dir,n)=>JSON.parse(fs.readFileSync(path.join(dir,n),'utf8'));
const write=(n,v)=>{const p=path.join(out,n);fs.writeFileSync(p+'.tmp',JSON.stringify(v));fs.renameSync(p+'.tmp',p);};
const log=(n,v)=>fs.writeSync(1,n+' '+JSON.stringify(v)+'\n');
const memory=()=>({rssMiB:process.memoryUsage().rss/1048576,heapMiB:process.memoryUsage().heapUsed/1048576,peakRssMiB:process.resourceUsage().maxRSS/1024});
const mode=process.argv[2]??'run',name=process.argv[3],arg=process.argv[4];
const variants=['hybrid512','hybrid1024','hybrid2048','integer8','integer10'];
const multi=g=>typeof g[0]?.[0]?.[0]==='number'?[g]:g;
const area=g=>multi(g).reduce((sum,p)=>sum+p.reduce((s,r,i)=>{
 if(!r.length)return s;let n=0;const [x,y]=r[0];for(let j=1;j<r.length;j++)n+=(r[j-1][0]-x)*(r[j][1]-y)-(r[j][0]-x)*(r[j-1][1]-y);
 return s+(i?-1:1)*Math.abs(n)/2;
},0),0);
const topo=g=>[multi(g).length,multi(g).reduce((n,p)=>n+p.length-1,0)];
const encode=l=>{const v={intact:0,damaged:1,absent:2};return l.exposed+':'+v[l.glass]+v[l.lcd]+v[l.backlight]+v[l.board]+':'+Number(l.through);};
const snapshot=()=>read(input,'snapshot-50000.json');
const box=(x,y,X,Y)=>[[[x,y],[X,y],[X,Y],[x,Y],[x,y]]];
const kernel=name=>experimentalClipper(name.startsWith('hybrid')?'hybrid':name);
const same=(a,b)=>{
 const xor=(!a.length||!b.length)?(a.length?a:b):integerClip('xor',a,[b],1e8,true);
 const delta=area(b)-area(a),x=area(xor),topology=JSON.stringify(topo(a))===JSON.stringify(topo(b));
 return {sameJSON:JSON.stringify(a)===JSON.stringify(b),areaDelta:delta,xorArea:x,topology,passed:topology&&Math.abs(delta)<=1e-7&&x<=1e-7};
};
function sourceFixtures(){
 const files=['slow-8-baseline-36528-6028.json','slow-8-baseline-36528-6029.json','slow-16-baseline-36528-4811.json','slow-16-baseline-36528-4812.json'];
 return files.map(n=>{
  const f=read(fixtures,n);assert.equal(f.index,36528);
  assert.equal(f.kind,n.includes('6028')||n.includes('4811')?'difference':'union');
  const size=n.startsWith('slow-8')?8:16;
  return {id:size+'-'+f.kind,index:f.index,kind:f.kind,first:f.first,rest:f.rest,vertices:f.inputVertices};
 });
}
function reference(){
 const cases=sourceFixtures().map(f=>{
  // Old floating sweep with bounded queue still uses its existing recovery.
  const result=clipping[f.kind](f.first,...f.rest);
  if(f.kind==='union')assert.deepEqual(result,read(fixtures,'minimal-'+f.id.split('-')[0]+'-original.json').result);
  return {...f,expected:result};
 });
 write('regression-fixtures.json',cases);
 for(const c of cases)log('KERNEL_REGRESSION_FIXTURE',c);
}
function minimal(name){
 const cases=read(out,'regression-fixtures.json'),k=kernel(name),results=[];
 for(const f of cases){
  const times=[],comparisons=[];
  for(let i=0;i<3;i++){
   const t=performance.now(),actual=k[f.kind](f.first,...f.rest);times.push(performance.now()-t);
   comparisons.push(same(f.expected,actual));
  }
  const r={name,id:f.id,index:f.index,times,maxMs:Math.max(...times),geometry:comparisons,passed:comparisons.every(x=>x.passed)&&Math.max(...times)<100};
  results.push(r);log('KERNEL_MINIMAL',r);
 }
 write('minimal-'+name+'.json',{name,results,passed:results.every(r=>r.passed),...memory(),stats:{...kernelStats}});
}
function precision(name){
 const k=kernel(name),tests=[];
 const check=(id,fn)=>{try{fn();tests.push({id,passed:true});}catch(e){tests.push({id,passed:false,error:String(e)});}};
 for(const gap of [.02,.000001,.000000001,.00000000001]){
  check('slit-'+gap,()=>{
   const f=new MaterialStateField(64,64,16,k);
   const cut=(id,x,X)=>patch(id,5,[[x,0],[X,0],[X,64],[x,64]]);
   f.stamp(cut('left',0,32-gap/2));f.stamp(cut('right',32+gap/2,64));
   assert.equal(f.at(32,25),0,'intact slit disappeared');assert.equal(f.at(31,25),5);assert.equal(f.at(33,25),5);
   assert.ok(f.throughArea<4096,'false full coverage');
  });
 }
 check('hole-and-island',()=>{
  const outer=box(0,0,10,10),inner=box(2,2,8,8),island=box(4,4,6,6);
  const hole=k.difference(outer,inner);assert.deepEqual(topo(hole),[1,1]);assert.ok(Math.abs(area(hole)-64)<1e-8);
  const result=k.union(hole,island);assert.deepEqual(topo(result),[2,1]);assert.ok(Math.abs(area(result)-68)<1e-8);
 });
 check('multi-intersection',()=>assert.ok(Math.abs(area(k.intersection(box(0,0,8,8),box(2,2,6,6),box(4,4,9,9)))-4)<1e-8));
 check('four-sheets-and-reset',()=>{
  const f=new MaterialStateField(64,64,16,k),p=(d,x,X)=>patch('p'+d,d,[[x,0],[X,0],[X,32],[x,32]]);
  f.stamp({...p(2,0,32),clearLCD:true});assert.equal(f.layers(5,5).lcd,'intact');
  f.stamp(p(2,0,32));assert.equal(f.layers(5,5).lcd,'damaged');
  f.stamp(p(3,8,24));f.stamp(p(4,8,24));f.stamp(p(5,8,24));
  assert.deepEqual([0,1,2,3].map(i=>f.removedArea(i)),[1024,512,512,512]);assert.equal(f.at(10,10),5);
  f.reset();assert.equal(f.throughArea,0);
 });
 const r={name,tests,passed:tests.every(x=>x.passed)};write('precision-'+name+'.json',r);log('KERNEL_PRECISION',r);
}
function replay(name,size){
 const patches=snapshot(),f=new MaterialStateField(390,844,Number(size),kernel(name)),oracle=read(input,'oracle-50000.json');
 assert.equal(patches.length,50079);
 let maxBatch=0,maxStamp=0,slowBatches=0,peakIndex=-1;const times=[],start=performance.now();
 for(let i=0;i<patches.length;i+=8){
  const t=performance.now();
  for(let j=i;j<Math.min(i+8,patches.length);j++){
   const s=performance.now();try{f.stamp(patches[j]);}catch(e){log('KERNEL_REPLAY_ERROR',{name,size,index:j,error:String(e),stats:kernelStats,...memory()});throw e;}
   const ms=performance.now()-s;if(ms>maxStamp){maxStamp=ms;peakIndex=j;}
  }
  f.takeDirty();const elapsed=performance.now()-t;times.push(elapsed);maxBatch=Math.max(maxBatch,elapsed);
  if(elapsed>=100){slowBatches++;log('KERNEL_SLOW_BATCH',{name,size,from:i,ms:elapsed,...memory()});}
  if(i%10000===0)log('KERNEL_PROGRESS',{name,size,processed:Math.min(i+8,patches.length),elapsedMs:performance.now()-start,...memory()});
 }
 const elapsedMs=performance.now()-start,sorted=times.slice().sort((a,b)=>a-b);
 let mismatches=0;const examples=[];
 for(let i=0;i<oracle.points.length;i++){
  const [x,y]=oracle.points[i],actual=encode(f.layers(x,y));if(actual!==oracle.layers[i]){mismatches++;if(examples.length<10)examples.push({x,y,actual,expected:oracle.layers[i]});}
 }
 const areas=[0,1,2,3].map(i=>f.removedArea(i)),baseline=read(input,'result-'+size+'-50000.json').areas;
 const areaDelta=areas.map((a,i)=>a-baseline[i]);
 const result={name,size,elapsedMs,p95BatchMs:sorted[Math.ceil(sorted.length*.95)-1],p99BatchMs:sorted[Math.ceil(sorted.length*.99)-1],maxBatch,maxStamp,peakIndex,slowBatches,mismatches,probeCount:oracle.points.length,examples,areas,areaDelta,areaMatchesBaseline:areaDelta.every((d,i)=>Math.abs(d)<=Math.max(1e-5,Math.abs(baseline[i])*1e-9)),...memory(),geometry:f.snapshot(),stats:{...kernelStats}};
 write('replay-'+name+'-'+size+'.json',result);log('KERNEL_REPLAY',result);
}
function oracle(sheet){
 const patches=snapshot(),f=new MaterialField();f.commit('snapshot',patches.map((p,i)=>({...p,id:String(i)})));
 const t=performance.now(),a=f.sheets.area(sheet,844);
 const row={sheet,area:a,ms:performance.now()-t,...memory()};write('oracle-'+sheet+'.json',row);log('KERNEL_AREA_ORACLE',row);
}
function child(args,timeout,limit){
 const env={...process.env};delete env.POLYGON_CLIPPING_MAX_QUEUE_SIZE;delete env.POLYGON_CLIPPING_MAX_SWEEPLINE_SEGMENTS;
 if(limit){env.POLYGON_CLIPPING_MAX_QUEUE_SIZE=String(limit);env.POLYGON_CLIPPING_MAX_SWEEPLINE_SEGMENTS=String(limit);}
 const r=spawnSync(process.execPath,['--experimental-strip-types','--expose-gc',fileURLToPath(import.meta.url),...args],{stdio:'inherit',env,timeout,killSignal:'SIGKILL'});
 const row={args,limit:limit??null,status:r.status,signal:r.signal,error:r.error?.code??null};log('KERNEL_WORKER',row);return row;
}
const exists=n=>fs.existsSync(path.join(out,n));
if(mode==='reference')reference();
else if(mode==='minimal')minimal(name);
else if(mode==='precision')precision(name);
else if(mode==='replay')replay(name,arg);
else if(mode==='oracle')oracle(name);
else if(mode==='run'){
 const sha=createHash('sha256').update(fs.readFileSync(path.join(input,'snapshot-50000.json'))).digest('hex');
 assert.equal(sha,'e6b82c2d0250b592c45627c523f33b5593fbb104cc1c0924c09705daa5cca89a');
 const workers=[child(['reference'],30000,4096)];assert(exists('regression-fixtures.json'));
 for(const name of variants){
  const limit=name.startsWith('hybrid')?Number(name.slice(6)):null;
  workers.push(child(['minimal',name],30000,limit),child(['precision',name],30000,limit));
  for(const size of ['8','16'])workers.push(child(['replay',name,size],100000,limit));
 }
 // Independent full-area oracle, one bounded process per sheet. Do not use the
 // candidate kernel as its own reference. Long diagnostics do not loosen the 100ms gate.
 for(const sheet of sheets)workers.push(child(['oracle',sheet],120000));
 const complete=sheets.every(s=>exists('oracle-'+s+'.json')),areas=complete?sheets.map(s=>read(out,'oracle-'+s+'.json').area):null;
 const rows=variants.map(name=>{
  const minimal=exists('minimal-'+name+'.json')?read(out,'minimal-'+name+'.json'):null;
  const precision=exists('precision-'+name+'.json')?read(out,'precision-'+name+'.json'):null;
  const replays=['8','16'].filter(s=>exists('replay-'+name+'-'+s+'.json')).map(s=>read(out,'replay-'+name+'-'+s+'.json'));
  for(const r of replays){
   r.independentAreaDelta=areas?r.areas.map((v,i)=>v-areas[i]):null;
   r.independentAreaPassed=!!areas&&r.independentAreaDelta.every((d,i)=>Math.abs(d)<=Math.max(1e-5,Math.abs(areas[i])*1e-9));
  }
  const passed=!!minimal?.passed&&!!precision?.passed&&replays.length===2&&replays.every(r=>r.maxBatch<100&&r.peakRssMiB<256&&r.mismatches===0&&r.areaMatchesBaseline&&r.independentAreaPassed);
  const row={name,passed,minimal,precision,replays};log('KERNEL_CANDIDATE',{name,passed,minimal:minimal?.passed,precision:precision?.passed,replays:replays.map(r=>({size:r.size,maxBatch:r.maxBatch,peakRssMiB:r.peakRssMiB,mismatches:r.mismatches,independentAreaPassed:r.independentAreaPassed,independentAreaDelta:r.independentAreaDelta}))});return row;
 });
 write('summary.json',{sha:process.env.GITHUB_SHA,areas,rows,workers});
 log('KERNEL_SUMMARY',{sha:process.env.GITHUB_SHA,areas,passed:rows.filter(r=>r.passed).map(r=>r.name),workerFailures:workers.filter(w=>w.status!==0)});
 if(!rows.some(r=>r.passed))process.exitCode=1;
}else throw Error('unknown mode '+mode);
