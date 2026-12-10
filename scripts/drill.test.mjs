import test from 'node:test';
import {glassFleck,glassAlpha} from '../src/glass-spray.ts';
import assert from 'node:assert/strict';
import {DrillDamage,drillStage,drillHeat,drillShake} from '../src/drill.ts';
import {SawDamage} from '../src/saw.ts';
import {DRILL_IGNITION_SECONDS,SAW_IGNITION_SECONDS,SAW_IGNITION_RATIO} from '../src/material-layers.ts';
import {fireParticle,advanceFire,fireEnvelope,fireColor,FireSimulation,FireField} from '../src/fire-particles.ts';
import {drillSamples,drillGlassBurst,drillFireVolume} from '../src/drill-audio.ts';
test('drill accumulates four stages, revisiting retains depth and reset clears',()=>{
 const d=new DrillDamage();for(let j=0;j<3;j++)d.contact(.3,.4,390,844,.05);assert.equal(d.stage,2);
 for(let j=0;j<6;j++)d.contact(.3,.4,390,844,.05);assert.equal(d.stage,3);
 for(let j=0;j<8;j++)d.contact(.3,.4,390,844,.05);assert.equal(d.stage,4);assert.equal(d.holes.length,1);
 const depth=d.holes[0].depth;d.contact(.7,.4,390,844,.05);assert.equal(d.holes.length,2);assert.equal(d.holes[0].depth,depth);d.reset();assert.equal(d.stage,0);assert.equal(d.holes.length,0);
});
test('material loops are bounded and distinct',()=>{const a=['drill-motor','drill-glass','drill-board','drill-bug'].map(k=>drillSamples(24000,k,()=>.7));for(const v of a){assert(v.every(n=>Number.isFinite(n)&&Math.abs(n)<=1));assert(v.some(n=>Math.abs(n)>.06));assert.equal(v[0],0);assert.equal(v.at(-1),0);}assert.notDeepEqual(a[0],a[1]);assert.equal(drillStage(0),0);});

test('board contact smokes first, only prolonged boring ignites, heat thresholds are ordered',()=>{
 assert.equal(drillHeat(1.49),'none');assert.equal(drillHeat(1.5),'smoke');assert.equal(drillHeat(2.64),'smoke');assert.equal(drillHeat(2.65),'fire');
 const d=new DrillDamage();for(let j=0;j<16;j++)d.contact(.5,.5,390,844,.05);assert.equal(drillHeat(d.holes[0].depth),'smoke');
 for(let j=0;j<12;j++)d.contact(.5,.5,390,844,.05);assert.equal(drillHeat(d.holes[0].depth),'fire');
});
test('drill shake follows motor speed and board resistance',()=>{
 const a=drillShake(.123,0,4),b=drillShake(.123,1,2),c=drillShake(.123,1,4);
 assert.equal(Math.hypot(a.x,a.y),0);assert.equal(a.scale,1);assert(Math.hypot(c.x,c.y)>Math.hypot(b.x,b.y));assert(c.scale<1.03);
});

test('fire particles rise, cool and expire with smooth opacity',()=>{
 const p=fireParticle(150,390,1,()=>.5),y=p.y;assert(p.vy<0);assert(advanceFire(p,.1));assert(p.y<y);
 assert.equal(fireEnvelope(0),0);assert(fireEnvelope(.2)>.8);assert(fireEnvelope(.8)<.4);assert.equal(fireEnvelope(1),0);
 assert.equal(advanceFire(p,p.life),false);
});

test('combustion color cools continuously from pale hot core to dark red edge',()=>{const cold=fireColor(0),hot=fireColor(1),mid=fireColor(.5);assert(hot[1]>mid[1]&&mid[1]>cold[1]);assert(hot[2]>mid[2]&&mid[2]>cold[2]);assert(fireColor(.501).every((v,i)=>Math.abs(v-mid[i])<=2));});

test('glass cues follow actual emission only in glass stages, with cooldown',()=>{
 assert(drillGlassBurst(1,3,.1,.1));assert(drillGlassBurst(2,1,.2,.1));
 for(const stage of [0,3,4,5])assert(!drillGlassBurst(stage,3,.2,.1));
 assert(!drillGlassBurst(1,0,.2,.1));assert(!drillGlassBurst(2,3,.05,.1));
});
test('fire volume follows visible particles, not smoke, motor or held state',()=>{
 assert.equal(drillFireVolume(0,0),0);assert.equal(drillFireVolume(1,0),0);
 assert(drillFireVolume(1,30)>drillFireVolume(1,5));
 assert(drillFireVolume(0,5)>0,'Residual visible flame still has sound');
 assert(drillFireVolume(12,260)<=.62);
});
test('glass transient and long irregular fire PCM are bounded, distinct and audible',()=>{
 let seed=123;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const glass=drillSamples(24000,'drill-shards',rand),fire=drillSamples(24000,'drill-fire',rand);
 assert.equal(glass.length,3000);assert.equal(fire.length,153600);
 for(const pcm of [glass,fire]){assert.equal(pcm[0],0);assert.equal(pcm.at(-1),0);assert(pcm.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));assert(pcm.some(v=>Math.abs(v)>.2));}
 assert.notDeepEqual(glass,drillSamples(24000,'drill-shards',rand));
});

test('mobile glass flecks from drill and SMG extend beyond finger cover before fading',()=>{
 for(const kind of ['drill','smg']){
  for(let j=0;j<8;j++){
   const p=glassFleck(kind,1,j,8,0,()=>.5),t=.24;
   assert(Math.hypot(p.vx*t,p.vy*t+220*t*t)>45);
   assert(p.size>=1.25&&p.size<=4);assert(glassAlpha(t,p.life)>.8);
   assert.equal(glassAlpha(p.life,p.life),0);
  }
 }
});
test('reference-matched fire has a dark low-frequency body and short irregular bright snaps',()=>{
 for(const initial of [123,713,2026]){
  let seed=initial;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pcm=drillSamples(24000,'drill-fire',rand),k=1-Math.exp(-2*Math.PI*300/24000);
  let energy=0,lowEnergy=0,low=0,delta=0,last=0;const peaks=[];
  for(let i=0;i<pcm.length;i+=240){
   let peak=0;
   for(let j=i;j<Math.min(i+240,pcm.length);j++){
    const v=pcm[j];low+=(v-low)*k;energy+=v*v;lowEnergy+=low*low;delta+=(v-last)**2;last=v;
    peak=Math.max(peak,Math.abs(v));
   }
   peaks.push(peak);
  }
  assert(lowEnergy/energy>.65,'Most energy should be in the low-frequency body, not rushing hiss');
  assert(delta/energy<.65,'No dominant broadband noise bed');
  assert(peaks.filter(v=>v>.2).length>8,'Retain distinct sharp crackles');
  assert(peaks.filter(v=>v>.2).length<peaks.length*.25,'Crackles must not form a continuous wash');
  assert(Math.sqrt(energy/pcm.length)>.025);
 }
});

function fireRandom(seed=123){return()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}
const source=(i,fade=1)=>({id:String(i),x:64+i*18,y:360,scale:1,rate:160,fade});
test('sixteen fires retain live particles independently without global FIFO eviction',()=>{
 const sim=new FireSimulation(fireRandom()),sources=Array.from({length:16},(_,i)=>source(i));
 let previous=new Set();
 for(let frame=0;frame<150;frame++){
  sim.step(sources,1/60);
  const current=new Set(sim.particles);
  for(const p of previous)if(p.age<p.life)assert(current.has(p),'Live particles cannot be evicted');
  previous=current;
  if(frame>60){
   for(const s of sources)assert(sim.particles.filter(p=>p.ox===s.x&&!p.ember).length>=23,'Each origin retains particles');
   assert(sim.particles.length<900,'Steady budget must stay bounded');
  }
 }
 assert(sim.particles.length>260);
 for(let j=0;j<60;j++)sim.step([],1/60);
 assert.equal(sim.particles.length,0);
 sim.reset();assert.equal(sim.particles.length,0);
});
test('source-count and frame-rate changes do not cause abrupt emission discontinuities',()=>{
 const sim=new FireSimulation(fireRandom()),seven=Array.from({length:7},(_,i)=>source(i));
 for(let j=0;j<90;j++)sim.step(seven,1/60);
 const old=new Set(sim.particles);
 sim.step([...seven,source(7)],1/60);
 assert(sim.particles.filter(p=>!old.has(p)&&p.ox===seven[0].x).length>=2);
 const counts=[];
 for(const fps of [30,60,120]){
  const s=new FireSimulation(fireRandom());let births=0;
  for(let i=0;i<fps*3;i++){const old=new Set(s.particles);s.step([source(0)],1/fps);births+=s.particles.filter(p=>!old.has(p)).length;}
  counts.push(births);
 }
 assert(Math.max(...counts)-Math.min(...counts)<=1);
});
test('multi-tile fire uses one upload and one draw, stays anchored across seams and clears old pixels',()=>{
 const original=globalThis.document;
 const uploads=[],draws=[];
 globalThis.document={createElement:()=>{
  const raster={width:0,height:0,getContext:()=>({
   createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
   putImageData:(image,x,y)=>{assert.equal(x,0);assert.equal(y,0);uploads.push({width:image.width,height:image.height,data:image.data.slice()});}
  })};
  return raster;
 }};
 const canvas={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},drawImage(raster,x,y,w,h){draws.push({raster,x,y,w,h});}};
 const fill=(field,x,y)=>{for(let j=0;j<8;j++){const p=fireParticle(x,y,1,()=>.5);p.age=.2;p.y=y-10;field.particles.push(p);}};
 try{
  const field=new FireField();
  fill(field,59,360);fill(field,69,360);fill(field,214,420);
  field.draw(canvas,0,[],1);
  assert.equal(uploads.length,1,'No mutable per-tile uploads');assert.equal(draws.length,1,'Exactly one compositing draw');
  const d=draws[0],img=uploads[0];assert.equal(d.w,img.width);assert.equal(d.h,img.height);
  const at=(img,d,x,y)=>img.data[((y-d.y)*img.width+x-d.x)*4+3],a=(x,y)=>at(img,d,x,y);
  for(const x of [59,63,64,65,69])assert(a(x,350)>35,'Flame crosses the former tile seam without clipping');
  assert(a(214,410)>35,'Distant plume stays at its own position');
  assert.equal(a(145,350),0,'No phantom fire between separated plumes');
  assert.equal(a(214,350),0,'No duplicated tile above its source');
  field.particles=[];fill(field,59,360);fill(field,214,420);fill(field,145,390);
  field.draw(canvas,0,[],1);
  assert.equal(uploads.length,2);assert.equal(draws.length,2);
  assert(at(uploads[1],draws[1],145,380)>35);
  field.particles=[];fill(field,59,360);fill(field,214,420);
  field.draw(canvas,0,[],1);
  assert.equal(at(uploads[2],draws[2],145,380),0,'Reused frame must not contain stale flame pixels');
 }finally{if(original===undefined)delete globalThis.document;else globalThis.document=original;}
});

test('drill ignites in half its old contact time and saw takes exactly 1.3 times as long',()=>{
 assert.equal(DRILL_IGNITION_SECONDS,2.65/2);assert.equal(SAW_IGNITION_RATIO,1.3);assert.equal(SAW_IGNITION_SECONDS,DRILL_IGNITION_SECONDS*1.3);
 for(const fps of [20,30,60,120,144]){const dt=1/fps,d=new DrillDamage(),s=new SawDamage();let drill=0,saw=0;
  for(let i=1;i<=fps*3;i++){const b=d.contact(.5,.5,390,840,dt),[c]=s.contact(.5,.5,.5,.5,390,840,dt,i*dt);if(!drill&&drillHeat(b.depth)==='fire')drill=i*dt;if(!saw&&c.stage===4)saw=i*dt;}
  assert(drill>=DRILL_IGNITION_SECONDS-1e-9&&drill<=DRILL_IGNITION_SECONDS+dt+1e-9);
  assert(saw>=SAW_IGNITION_SECONDS-1e-9&&saw<=SAW_IGNITION_SECONDS+dt+1e-9);
  assert(Math.abs(saw-drill*1.3)<=2.3*dt);
 }
});
