// Explicitly authorized CPU-only experiment. No gameplay imports this file.
// Each density uses an actual live snapshot from real shotgun CPU settlement.
// Every candidate replays the identical ordered accepted patch set, no cloning to inflate density.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createMaterialSurface,MaterialField} from '../src/material-surface.ts';
import {MaterialStateField} from '../src/material-state-field.ts';
import {Damage} from '../src/damage.ts';
import {DrillDamage} from '../src/drill.ts';
import {SawDamage} from '../src/saw.ts';
import {ExtraState} from '../src/extra-weapons.ts';
import {sheets} from '../src/physical-layers.ts';
import {clipStats} from '../src/clip.ts';

const W=390,H=844,targets=[5000,10000,20000,30000,50000],sizes=[8,16,32,64];
const out=path.resolve(process.env.SD_DENSITY_OUTPUT??'native-game-results/material-density');
fs.mkdirSync(out,{recursive:true});
const file=name=>path.join(out,name);
const write=(name,value)=>{const temp=file(name+'.tmp');fs.writeFileSync(temp,JSON.stringify(value));fs.renameSync(temp,file(name));};
const read=name=>JSON.parse(fs.readFileSync(file(name),'utf8'));
const log=(name,data)=>fs.writeSync(1,name+' '+JSON.stringify(data)+'\n');
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const memory=()=>({heapMiB:process.memoryUsage().heapUsed/1048576,rssMiB:process.memoryUsage().rss/1048576});
const stats=values=>{const a=values.slice().sort((x,y)=>x-y);return {n:a.length,totalMs:values.reduce((s,x)=>s+x,0),p50Ms:a[Math.ceil(a.length*.5)-1]??0,p95Ms:a[Math.ceil(a.length*.95)-1]??0,p99Ms:a[Math.ceil(a.length*.99)-1]??0,maxMs:a.at(-1)??0};};
const [mode='run',arg]=process.argv.slice(2);
function generate(){
 Math.random=rng(42);const aim=rng(20261217);
 globalThis.document={createElement:()=>({style:{},setAttribute(){}})};
 const extra=new ExtraState(),surface=createMaterialSurface({clientWidth:W,clientHeight:H,append(){}},new Damage(),new DrillDamage(),new SawDamage(),extra);
 extra.materialAt=surface.atLogical;extra.puncture=surface.puncture;
 let pellet=0;extra.pelletImpact=(x,y)=>{pellet++;return surface.hit(x/W,y/H,'shotgun');};
 surface.sync();const f=surface.field,manifest=[];let next=0,shot=0,peak=0,center=[195,422],lastSaved=-1;
 const start=performance.now(),deadline=start+170000;
 const save=(target,reason)=>{
  const patches=[...f.all()],entry={target,reason,shot,patches:patches.length,vertices:patches.reduce((n,p)=>n+p.points.length,0),file:'snapshot-'+(target??'final')+'.json'};
  write(entry.file,patches);manifest.push(entry);write('manifest.json',manifest);lastSaved=patches.length;
  log('DENSITY_SNAPSHOT',entry);
 };
 write('manifest.json',manifest);
 try{
  for(shot=1;shot<=4000&&performance.now()<deadline&&next<targets.length;shot++){
   if((shot-1)%4===0)center=[35+aim()*320,55+aim()*690];
   const x=Math.max(25,Math.min(365,center[0]+(aim()-.5)*24)),y=Math.max(40,Math.min(780,center[1]+(aim()-.5)*24));
   pellet=0;const t=performance.now();extra.start('shotgun',x,y,shot*.25,W,H,()=>{});
   surface.sync();assert.equal(pellet,8);
   peak=Math.max(peak,f.count);
   while(next<targets.length&&f.count>=targets[next])save(targets[next++],'actual threshold');
   if(shot%25===0)log('DENSITY_GENERATE_PROGRESS',{shot,patches:f.count,peak,ms:performance.now()-t,elapsedMs:performance.now()-start,clipStats,...memory()});
  }
 }finally{
  // Distinguish an actual final state from an unreached target.
  if(f.count&&lastSaved!==f.count)save(null,'final actual count');
  log('DENSITY_GENERATE_SUMMARY',{shots:Math.min(shot,4000),peak,actual:f.count,reached:targets.slice(0,next),unreached:targets.slice(next),elapsedMs:performance.now()-start});
 }
}
function probes(patches){
 const rand=rng(771),points=[];
 for(let i=0;i<4096;i++)points.push([.001+rand()*(W-.002),.001+rand()*(H-.002)]);
 for(let i=0;i<2048;i++){
  const p=patches[Math.floor(rand()*patches.length)],v=p.points[Math.floor(rand()*p.points.length)];
  const x=v[0]+(rand()-.5)*2,y=v[1]+(rand()-.5)*2;if(x>0&&x<W&&y>0&&y<H)points.push([x,y]);
 }
 for(let x=8;x<W;x+=8)for(let y=8;y<H;y+=32)for(const offset of [-.00001,.00001])points.push([x+offset,y+.137]);
 return points;
}
function encode(l){const v={intact:0,damaged:1,absent:2};return l.exposed+':'+v[l.glass]+v[l.lcd]+v[l.backlight]+v[l.board]+':'+Number(l.through);}
function query(f,points){
 let checksum=0;const times=[];
 for(let i=0;i<points.length;i+=128){
  const t=performance.now();for(const [x,y] of points.slice(i,i+128))checksum+=f.at(x,y);times.push(performance.now()-t);
 }
 return {checksum,timing:stats(times)};
}
function replay(entry,size){
 const key=entry.target??'final',patches=read(entry.file);
 assert.equal(patches.length,entry.patches);
 const points=probes(patches);
 // Stable unique ids keep this an append-only replay of current accepted geometry,
 // not a re-execution of original replacement/dose history.
 const f=size==='legacy'?new MaterialField():new MaterialStateField(W,H,Number(size));
 global.gc?.();const before=memory(),times=[],start=performance.now(),prior={...clipStats};
 log('DENSITY_REPLAY_BEGIN',{size,key,patches:patches.length,shot:entry.shot});
 for(let i=0;i<patches.length;i+=8){
  const batch=patches.slice(i,i+8),t=performance.now();
  if(size==='legacy')f.commit('snapshot',batch.map((p,j)=>({...p,id:String(i+j)})));
  else for(const p of batch)f.stamp(p);
  times.push(performance.now()-t);
  if(size==='legacy'){f.dirty.clear();f.throughDirty.clear();}else f.takeDirty();
  if(i&&i%4000===0)log('DENSITY_REPLAY_PROGRESS',{size,key,processed:i+batch.length,elapsedMs:performance.now()-start});
 }
 const buildMs=performance.now()-start;
 global.gc?.();const after=memory(),q=query(f,points);
 const layers=points.map(([x,y])=>encode(f.layers(x,y)));
 let mismatches=null,examples=[],areas=null,areaDelta=null;
 if(size==='legacy')write('oracle-'+key+'.json',{points,layers,query:q});
 else{
  const oracleFile=file('oracle-'+key+'.json');
  if(fs.existsSync(oracleFile)){
   const expected=read('oracle-'+key+'.json');assert.deepEqual(points,expected.points);
   mismatches=0;for(let i=0;i<layers.length;i++)if(layers[i]!==expected.layers[i]){
    mismatches++;if(examples.length<12)examples.push({point:points[i],old:expected.layers[i],next:layers[i]});
   }
  }
  areas=[0,1,2,3].map(i=>f.removedArea(i));
  if(fs.existsSync(file('areas-'+key+'.json'))){
   const old=read('areas-'+key+'.json');areaDelta=areas.map((a,i)=>a-old[i]);
  }
 }
 const result={size,key,actualPatches:patches.length,shot:entry.shot,inputVertices:entry.vertices,buildMs,batchOf8:stats(times),query:q,probeCount:points.length,mismatches,examples,areas,areaDelta,geometry:size==='legacy'?{patches:f.count,vertices:entry.vertices}:f.snapshot(),heapDeltaMiB:after.heapMiB-before.heapMiB,heapMiB:after.heapMiB,rssMiB:after.rssMiB,clipRetries:clipStats.retries-prior.retries,clipFallbacks:clipStats.fallbacks-prior.fallbacks};
 write('result-'+size+'-'+key+'.json',result);log('DENSITY_RESULT',result);
}
function areaOracle(entry){
 const key=entry.target??'final',patches=read(entry.file),f=new MaterialField();
 f.commit('snapshot',patches.map((p,i)=>({...p,id:String(i)})));
 const areas=[];
 for(const sheet of sheets){
  const t=performance.now();log('DENSITY_AREA_BEGIN',{key,sheet,patches:patches.length});
  const area=f.sheets.area(sheet,H);areas.push(area);
  log('DENSITY_AREA_END',{key,sheet,area,ms:performance.now()-t});
 }
 write('areas-'+key+'.json',areas);
}
function child(args,timeout){
 const r=spawnSync(process.execPath,['--experimental-strip-types','--expose-gc',fileURLToPath(import.meta.url),...args],{stdio:'inherit',timeout,killSignal:'SIGKILL'});
 const result={args,status:r.status,signal:r.signal,error:r.error?.code??null};log('DENSITY_WORKER',result);return result;
}
if(mode==='generate')generate();
else if(mode==='replay'||mode==='area'){
 const manifest=read('manifest.json'),entry=manifest.find(e=>String(e.target??'final')===arg);
 assert(entry,'unknown snapshot '+arg);
 if(mode==='replay')replay(entry,process.argv[4]);else areaOracle(entry);
}else if(mode==='run'){
 const workers=[child(['generate'],200000)],manifest=read('manifest.json');
 assert(manifest.length,'no real geometry captured');
 // Workload remains bounded even if a floating-point clip stalls.
 // Old queries first, then compare all sizes at every reached density.
 // Independent children isolate memory and preserve evidence if one hangs.
 for(const e of manifest)workers.push(child(['replay',String(e.target??'final'),'legacy'],30000));
 for(const e of manifest){
  for(const size of sizes)workers.push(child(['replay',String(e.target??'final'),String(size)],45000));
 }
 // Area oracle is separately bounded; a timeout must not erase timing results.
 for(const e of manifest)workers.push(child(['area',String(e.target??'final')],35000));
 const rows=[];
 for(const e of manifest)for(const size of ['legacy',...sizes.map(String)]){
  const key=e.target??'final',name='result-'+size+'-'+key+'.json';
  if(!fs.existsSync(file(name)))continue;
  const r=read(name),oracleFile=file('areas-'+key+'.json');
  if(r.areas&&fs.existsSync(oracleFile)){
   const expected=read('areas-'+key+'.json');r.areaDelta=r.areas.map((a,i)=>a-expected[i]);
   r.areaMatches=r.areaDelta.every((a,i)=>Math.abs(a)<=Math.max(1e-5,Math.abs(expected[i])*1e-9));
  }else r.areaMatches=null;
  r.comparison=size==='legacy'?'reference':r.mismatches===0&&r.areaMatches===true?'point-and-area-match':r.mismatches>0||r.areaMatches===false?'mismatch':'unverified';
  rows.push(r);log('DENSITY_FINAL_ROW',r);
 }
 const unreached=targets.filter(t=>!manifest.some(e=>e.target===t));
 const summary={sha:process.env.GITHUB_SHA,manifest,unreached,rows,workers,completed:workers.every(w=>w.status===0)&&rows.length===manifest.length*5&&!unreached.length,precisionPassed:rows.filter(r=>r.size!=='legacy').length===manifest.length*4&&rows.filter(r=>r.size!=='legacy').every(r=>r.comparison==='point-and-area-match')};
 write('summary.json',summary);log('DENSITY_FINAL_SUMMARY',{sha:summary.sha,unreached,completed:summary.completed,precisionPassed:summary.precisionPassed,rows:rows.length,workerFailures:workers.filter(w=>w.status!==0)});
 // Failure/incomplete is visible as a diagnostic failure, never a green acceptance.
 if(!summary.completed||!summary.precisionPassed)process.exitCode=1;
}else throw Error('unknown mode '+mode);
