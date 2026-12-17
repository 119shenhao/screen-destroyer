// Diagnostic only: real game CPU modules, no browser/GPU/native shell.
import {writeSync} from 'node:fs';
import {createMaterialSurface} from '../src/material-surface.ts';
import {ThroughCoverage} from '../src/through-coverage.ts';
import {ExtraState} from '../src/extra-weapons.ts';
import {Damage} from '../src/damage.ts';
import {DrillDamage} from '../src/drill.ts';
import {SawDamage} from '../src/saw.ts';
import {BugScene} from '../src/bugs.ts';
import {materialProfiler as mp} from '../src/material-profiler.ts';
import {clipStats,geometryStatsSnapshot} from '../src/clip.ts';
const [mode='remaining',seedText='42',populationText='120',limitText='240']=process.argv.slice(2);
let seed=Number(seedText)>>>0,aimSeed=seed^0x13579bdf;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const aimRandom=()=>((aimSeed=(Math.imul(aimSeed,1664525)+1013904223)>>>0)/4294967296);
const W=390,H=844,population=Number(populationText),limit=Number(limitText);
const log=(name,data)=>writeSync(1,name+' '+JSON.stringify({mode,seed:seedText,population,...data})+'\n');
globalThis.document={createElement:()=>({style:{},setAttribute(){}})};
const extra=new ExtraState(),surface=createMaterialSurface({clientWidth:W,clientHeight:H,append(){}},new Damage(),new DrillDamage(),new SawDamage(),extra);
const coverage=new ThroughCoverage(surface.field,mode==='remaining');
let deaths=0,affected=0;
const bugs=new BugScene(()=>Math.random(),{death(){deaths++;},brood(){}},84);
surface.field.dose.engine=bugs.damageEngine;
extra.materialAt=surface.atLogical;extra.puncture=surface.puncture;
extra.materialFootprint=(x,y,h)=>coverage.fullyOpen(x-h,y-h,x+h,y+h)?5:surface.field.remainingFootprint(x,y,h);
const alive=()=>bugs.bugs.filter(b=>!b.dead);
function replenish(){let n=alive().length;while(n++<population)bugs.place(25+aimRandom()*340,60+aimRandom()*680,W,H);}
function counts(){return {patches:surface.field.count,holes:coverage.count,alive:alive().length,marks:bugs.marks.length,deaths,affected,heapMiB:Math.round(process.memoryUsage().heapUsed/1048576),rssMiB:Math.round(process.memoryUsage().rss/1048576)};}
const hit=(source,x,y)=>{if(source==='shotgun')affected+=bugs.damageEngine.resolve({source,x,y}).affected;};
surface.sync();coverage.sync(H);replenish();mp.setEnabled(true);
let shot=0,pellet=0,max=0,slow=0,completed=0;const times=[];
extra.pelletImpact=(x,y)=>{
 pellet++;log('PELLET_BEGIN',{shot,pellet,x,y,patches:surface.field.count});
 const r=surface.hit(x/W,y/H,'shotgun');
 return r;
};
log('SOAK_START',{limit,simulatedSeconds:limit*.25,source:process.env.GITHUB_SHA,environment:'Node CPU core; real shot/material/coverage/insect logic; stub DOM only'});
try{
 for(shot=1;shot<=limit;shot++){
  // Real weapon volleys over a broad area followed by repeated overlapping
  // attacks on live insects in the accumulated damage, with periodic replenishment.
  if(shot%20===1)replenish();
  const living=alive(),target=shot>40&&shot%3!==0&&living.length?living[Math.floor(aimRandom()*living.length)]:undefined;
  const x=Math.max(25,Math.min(365,target?target.x:35+aimRandom()*320));
  const y=Math.max(55,Math.min(735,target?target.y:65+aimRandom()*660));
  const t=shot*.25,prior={...clipStats};
  mp.reset();pellet=0;
  log('SHOT_BEGIN',{shot,x,y,target:target?.id??null,...counts()});
  const start=performance.now();
  mp.run('shotgun',()=>extra.start('shotgun',x,y,t,W,H,hit),()=> 'patches '+surface.field.count,true);
  const volleyMs=performance.now()-start;
  log('VOLLEY_END',{shot,pellet,volleyMs,metrics:mp.snapshot().peaks.shotgun,...counts()});
  const syncStart=performance.now();
  mp.run('sync',()=>{surface.sync();coverage.sync(H);},undefined,true);
  const syncMs=performance.now()-syncStart;
  const advanceStart=performance.now();
  for(let f=0;f<5;f++){bugs.advance(.05,W,H,coverage);extra.step(t+f*.05,.05,W,H,hit);}
  const insectAdvanceMs=performance.now()-advanceStart,totalMs=performance.now()-start;
  times.push(volleyMs);max=Math.max(max,volleyMs);if(totalMs>50)slow++;completed++;
  const {metrics,peaks}=mp.snapshot();
  log('SHOT_END',{shot,pellet,volleyMs,syncMs,insectAdvanceMs,totalMs,clipRetries:clipStats.retries-prior.retries,clipFallbacks:clipStats.fallbacks-prior.fallbacks,metrics,peakHit:peaks.hit,...counts()});
  if(pellet!==8)throw Error('Wrong pellet count: '+pellet);
 }
} catch(error){log('SOAK_ERROR',{shot,pellet,error:String(error),stack:error?.stack,...counts()});throw error;}
finally{
 const sorted=times.slice().sort((a,b)=>a-b);
 log('SOAK_SUMMARY',{completed,maxVolleyMs:max,p95VolleyMs:sorted[Math.max(0,Math.ceil(sorted.length*.95)-1)]??null,slowShots:slow,...counts(),clipStats,geometryEngine:geometryStatsSnapshot()});
}
