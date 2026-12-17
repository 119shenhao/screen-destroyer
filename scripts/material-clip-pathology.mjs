// Isolated CPU forensic replay of the actual retained artifact from run 50022495810.
// No runtime behavior changes. Each candidate is a separate bounded process.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import C from 'clipper-lib';
import clipping,{setClipTrace,clipStats} from '../src/clip.ts';
import {MaterialStateField} from '../src/material-state-field.ts';
import {materialProfiler as mp} from '../src/material-profiler.ts';
const input=path.resolve(process.env.SD_PATHOLOGY_INPUT??'native-game-results/material-density');
const out=path.resolve(process.env.SD_PATHOLOGY_OUTPUT??'native-game-results/material-pathology');
fs.mkdirSync(out,{recursive:true});
const read=(dir,n)=>JSON.parse(fs.readFileSync(path.join(dir,n),'utf8'));
const write=(n,v)=>{const p=path.join(out,n);fs.writeFileSync(p+'.tmp',JSON.stringify(v));fs.renameSync(p+'.tmp',p);};
const log=(n,v)=>fs.writeSync(1,n+' '+JSON.stringify(v)+'\n');
const memory=()=>({rssMiB:process.memoryUsage().rss/1048576,heapMiB:process.memoryUsage().heapUsed/1048576,peakRssMiB:process.resourceUsage().maxRSS/1024});
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const mode=process.argv[2]??'run',arg=process.argv[3],variant=process.argv[4];
const multi=g=>typeof g[0]?.[0]?.[0]==='number'?[g]:g;
const vertices=g=>multi(g).reduce((n,p)=>n+p.reduce((m,r)=>m+r.length,0),0);
const area=g=>multi(g).reduce((s,p)=>s+p.reduce((n,r,i)=>{
 let a=0;const [x,y]=r[0];for(let j=1;j<r.length;j++)a+=(r[j-1][0]-x)*(r[j][1]-y)-(r[j][0]-x)*(r[j-1][1]-y);
 return n+(i?-1:1)*Math.abs(a)/2;
},0),0);
const topology=g=>({polygons:multi(g).length,holes:multi(g).reduce((n,p)=>n+p.length-1,0),vertices:vertices(g),area:area(g)});
const encode=l=>{const v={intact:0,damaged:1,absent:2};return l.exposed+':'+v[l.glass]+v[l.lcd]+v[l.backlight]+v[l.board]+':'+Number(l.through);};
const snapshot=()=>read(input,'snapshot-50000.json');
const key=(size,label)=>size+'-'+label;

// Separate integer scanbeam candidate and symmetric-difference oracle.
// 1e8 is already the existing recovery resolution. Translation is local to
// the captured operands, no blanket quantization or production cutover.
function integer(kind,first,rest,scale=1e8){
 if(kind==='intersection'&&rest.length>1)return rest.reduce((a,b)=>a.length?integer(kind,a,[b],scale):[],multi(first));
 const anchor=multi(first)[0]?.[0]?.[0]??[0,0], [ox,oy]=anchor;
 const engine=new C.Clipper();engine.StrictlySimple=true;
 const add=(g,role)=>{for(const poly of multi(g))poly.forEach((r,i)=>{
  const p=r.map(([x,y])=>({X:Math.round((x-ox)*scale),Y:Math.round((y-oy)*scale)}));
  assert(p.every(v=>Number.isSafeInteger(v.X)&&Number.isSafeInteger(v.Y)));
  if(C.Clipper.Orientation(p)!==(i===0))p.reverse();
  engine.AddPath(p,role,true);
 });};
 add(first,C.PolyType.ptSubject);
 for(const g of rest)add(g,kind==='union'?C.PolyType.ptSubject:C.PolyType.ptClip);
 const tree=new C.PolyTree(),fill=C.PolyFillType.pftNonZero;
 const op={union:C.ClipType.ctUnion,difference:C.ClipType.ctDifference,intersection:C.ClipType.ctIntersection,xor:C.ClipType.ctXor}[kind];
 if(!engine.Execute(op,tree,fill,fill))throw Error('integer scanbeam failed');
 const ring=p=>{const q=p.Contour().map(({X,Y})=>[X/scale+ox,Y/scale+oy]);q.push(q[0]);return q;};
 const result=[];for(let p=tree.GetFirst();p;p=p.GetNext())if(!p.IsHole())result.push([ring(p),...p.Childs().map(ring)]);
 return result;
}
function capture(size,label){
 const patches=snapshot();assert.equal(patches.length,50079);
 const f=new MaterialStateField(390,844,Number(size));
 let index=0,seq=0,peak=0,peakIndex=-1,slowOps=0,slowBatches=0,maxBatch=0;
 const prior={...clipStats};let active=null;
 const captureOn=label==='baseline';
 const start=performance.now();
 const observer=(phase,kind,first,rest,ms)=>{
  if(phase==='begin'){
   active={index,seq:++seq,kind,first,rest,before:memory(),prior:{...clipStats}};
   return;
  }
  if(ms<100)return;
  slowOps++;
  const record={...active,ms,patchId:patches[index].id,after:memory(),stages:mp.snapshot().metrics,delta:{retries:clipStats.retries-active.prior.retries,fallbacks:clipStats.fallbacks-active.prior.fallbacks}};
  record.inputVertices=vertices(first)+rest.reduce((n,g)=>n+vertices(g),0);
  write('slow-'+key(size,label)+'-'+index+'-'+active.seq+'.json',record);
  log('PATHOLOGY_SLOW_OP',{size,label,index,seq:active.seq,kind,ms,inputVertices:record.inputVertices,before:record.before,after:record.after,delta:record.delta,stages:record.stages});
  if(ms>peak){peak=ms;peakIndex=index;write('peak-'+key(size,label)+'.json',record);}
 };
 for(let i=0;i<patches.length;i+=8){
  const t=performance.now();
  for(let j=i;j<Math.min(i+8,patches.length);j++){
   index=j;
   const tracing=captureOn&&j>=36000&&j<40008;
   if(tracing){
    mp.setEnabled(true);setClipTrace(observer);
    mp.run('hit',()=>f.stamp(patches[j]),undefined,true);
    setClipTrace(undefined);mp.setEnabled(false);
   }else f.stamp(patches[j]);
  }
  f.takeDirty();
  const ms=performance.now()-t;
  maxBatch=Math.max(maxBatch,ms);
  if(ms>=100){slowBatches++;log('PATHOLOGY_SLOW_BATCH',{size,label,from:i,to:Math.min(i+8,patches.length),ms,...memory()});}
  if(i%4000===0){log('PATHOLOGY_PROGRESS',{size,label,processed:Math.min(i+8,patches.length),elapsedMs:performance.now()-start,...memory()});}
 }
 const elapsed=performance.now()-start,oracle=read(input,'oracle-50000.json');
 let mismatches=0;const examples=[];
 for(let i=0;i<oracle.points.length;i++){
  const [x,y]=oracle.points[i],actual=encode(f.layers(x,y));
  if(actual!==oracle.layers[i]){mismatches++;if(examples.length<10)examples.push({x,y,expected:oracle.layers[i],actual});}
 }
 const areas=[0,1,2,3].map(i=>f.removedArea(i)),reference=read(input,'result-'+size+'-50000.json').areas;
 const areaDelta=areas.map((a,i)=>a-reference[i]);
 const result={size,label,elapsedMs:elapsed,maxBatch,slowBatches,slowOps,peakOpMs:peak,peakIndex,probeCount:oracle.points.length,mismatches,examples,areas,areaDelta,areaMatchesBaseline:areaDelta.every((d,i)=>Math.abs(d)<=Math.max(1e-5,Math.abs(reference[i])*1e-9)),geometry:f.snapshot(),delta:{retries:clipStats.retries-prior.retries,fallbacks:clipStats.fallbacks-prior.fallbacks},...memory()};
 write('capture-'+key(size,label)+'.json',result);log('PATHOLOGY_CAPTURE_RESULT',result);
}
function minimal(size,label){
 const fixture=read(out,'peak-'+size+'-baseline.json'),{kind,first,rest}=fixture;
 assert(['union','intersection','difference'].includes(kind));
 const t=performance.now(),before=memory(),prior={...clipStats};
 mp.setEnabled(true);
 const result=mp.run('hit',()=>label==='integer'?integer(kind,first,rest):clipping[kind](first,...rest),undefined,true);
 const ms=performance.now()-t;
 const row={size,label,index:fixture.index,kind,inputVertices:fixture.inputVertices,ms,before,after:memory(),topology:topology(result),stages:mp.snapshot().metrics,delta:{retries:clipStats.retries-prior.retries,fallbacks:clipStats.fallbacks-prior.fallbacks}};
 write('minimal-'+key(size,label)+'.json',{...row,result});
 log('PATHOLOGY_MINIMAL_RESULT',row);
}
function compare(size,label){
 const old=read(out,'minimal-'+size+'-original.json'),next=read(out,'minimal-'+key(size,label)+'.json');
 // Compare geometry not vertex ordering. XOR itself is bounded by parent.
 const a=old.result,b=next.result;
 const xor=(!a.length||!b.length)?(a.length?a:b):integer('xor',a,[b],1e8);
 const row={size,label,baselineMs:old.ms,candidateMs:next.ms,baselinePeakRssMiB:old.after.peakRssMiB,candidatePeakRssMiB:next.after.peakRssMiB,areaDelta:area(b)-area(a),xorAreaAt1e8:area(xor),sameJSON:JSON.stringify(a)===JSON.stringify(b),sameTopology:old.topology.polygons===next.topology.polygons&&old.topology.holes===next.topology.holes,baseline:old.topology,candidate:next.topology};
 row.geometryScreenPassed=row.sameTopology&&Math.abs(row.areaDelta)<=1e-7&&row.xorAreaAt1e8<=1e-7;
 // This is a screen, NOT proof that sub-grid topology or every boundary agrees.
 row.performanceScreenPassed=next.ms<100&&next.after.peakRssMiB<256;
 write('compare-'+key(size,label)+'.json',row);log('PATHOLOGY_COMPARE',row);
}
function child(args,timeout,limit){
 const env={...process.env};delete env.POLYGON_CLIPPING_MAX_QUEUE_SIZE;delete env.POLYGON_CLIPPING_MAX_SWEEPLINE_SEGMENTS;
 if(limit){env.POLYGON_CLIPPING_MAX_QUEUE_SIZE=String(limit);env.POLYGON_CLIPPING_MAX_SWEEPLINE_SEGMENTS=String(limit);}
 const r=spawnSync(process.execPath,['--experimental-strip-types','--expose-gc',fileURLToPath(import.meta.url),...args],{stdio:'inherit',env,timeout,killSignal:'SIGKILL'});
 const result={args,limit:limit??null,status:r.status,signal:r.signal,error:r.error?.code??null};log('PATHOLOGY_WORKER',result);return result;
}
if(mode==='capture')capture(arg,variant);
else if(mode==='minimal')minimal(arg,variant);
else if(mode==='compare')compare(arg,variant);
else if(mode==='run'){
 const manifest=read(input,'manifest.json'),entry=manifest.find(e=>e.target===50000);
 assert.equal(entry.patches,50079);assert.equal(entry.vertices,287397);assert.equal(entry.shot,714);
 const patches=snapshot();assert.equal(patches.length,entry.patches);assert.equal(patches.reduce((n,p)=>n+p.points.length,0),entry.vertices);
 log('PATHOLOGY_SOURCE',{run:50022495810,artifact:17101487082,sha:hash(path.join(input,'snapshot-50000.json')),entry});
 const workers=[],rows=[],captures=[];
 for(const size of ['8','16']){
  workers.push(child(['capture',size,'baseline'],100000));
  const cp=path.join(out,'capture-'+size+'-baseline.json');if(fs.existsSync(cp))captures.push(read(out,'capture-'+size+'-baseline.json'));
  if(!fs.existsSync(path.join(out,'peak-'+size+'-baseline.json'))){log('PATHOLOGY_NOT_REPRODUCED',{size});continue;}
  workers.push(child(['minimal',size,'original'],70000));
  workers.push(child(['minimal',size,'original-repeat'],70000));
  for(const [label,limit] of [['guard4096',4096],['guard16384',16384],['integer',null]]){
   workers.push(child(['minimal',size,label],30000,limit));
   if(fs.existsSync(path.join(out,'minimal-'+size+'-original.json'))&&fs.existsSync(path.join(out,'minimal-'+key(size,label)+'.json'))){
    workers.push(child(['compare',size,label],20000));
    if(fs.existsSync(path.join(out,'compare-'+key(size,label)+'.json')))rows.push(read(out,'compare-'+key(size,label)+'.json'));
   }
  }
  // Test the smaller sweep budget on the whole same snapshot, not just the
  // pathological operation. Other geometry errors or slow batches stay visible.
  workers.push(child(['capture',size,'guard4096'],100000,4096));
  const guarded=path.join(out,'capture-'+size+'-guard4096.json');if(fs.existsSync(guarded))captures.push(read(out,'capture-'+size+'-guard4096.json'));
 }
 const reproduced=['8','16'].every(size=>{
  const a=path.join(out,'minimal-'+size+'-original.json'),b=path.join(out,'minimal-'+size+'-original-repeat.json');
  return fs.existsSync(a)&&fs.existsSync(b)&&read(out,'minimal-'+size+'-original.json').ms>=1000&&read(out,'minimal-'+size+'-original-repeat.json').ms>=1000;
 });
 const candidates=rows.filter(r=>r.geometryScreenPassed&&r.performanceScreenPassed);
 const guardedFull=captures.filter(r=>r.label==='guard4096');
 const guardScreenPassed=guardedFull.length===2&&guardedFull.every(r=>r.maxBatch<100&&r.peakRssMiB<256&&r.mismatches===0&&r.areaMatchesBaseline);
 const summary={reproduced,guardScreenPassed,candidates,rows,captures,workers};
 write('summary.json',summary);log('PATHOLOGY_SUMMARY',{reproduced,guardScreenPassed,candidates:candidates.map(r=>({size:r.size,label:r.label,candidateMs:r.candidateMs,geometry:r.geometryScreenPassed})),workerFailures:workers.filter(r=>r.status!==0),captures:captures.map(r=>({size:r.size,label:r.label,peakOpMs:r.peakOpMs,peakIndex:r.peakIndex,maxBatch:r.maxBatch,peakRssMiB:r.peakRssMiB,mismatches:r.mismatches,areaMatchesBaseline:r.areaMatchesBaseline}))});
 if(!reproduced||!guardScreenPassed)process.exitCode=1;
}else throw Error('unknown mode '+mode);
