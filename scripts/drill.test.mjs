import test from 'node:test';
import {glassFleck,glassAlpha} from '../src/glass-spray.ts';
import assert from 'node:assert/strict';
import {DrillDamage,drillStage,drillHeat,drillShake} from '../src/drill.ts';
import {fireParticle,advanceFire,fireEnvelope,fireColor} from '../src/fire-particles.ts';
import {drillSamples,drillGlassBurst,drillFireVolume} from '../src/drill-audio.ts';
test('drill accumulates four stages, revisiting retains depth and reset clears',()=>{
 const d=new DrillDamage();for(let j=0;j<6;j++)d.contact(.3,.4,390,844,.05);assert.equal(d.stage,2);
 for(let j=0;j<12;j++)d.contact(.3,.4,390,844,.05);assert.equal(d.stage,3);
 for(let j=0;j<15;j++)d.contact(.3,.4,390,844,.05);assert.equal(d.stage,4);assert.equal(d.holes.length,1);
 const depth=d.holes[0].depth;d.contact(.7,.4,390,844,.05);assert.equal(d.holes.length,2);assert.equal(d.holes[0].depth,depth);d.reset();assert.equal(d.stage,0);assert.equal(d.holes.length,0);
});
test('material loops are bounded and distinct',()=>{const a=['drill-motor','drill-glass','drill-board','drill-bug'].map(k=>drillSamples(24000,k,()=>.7));for(const v of a){assert(v.every(n=>Number.isFinite(n)&&Math.abs(n)<=1));assert(v.some(n=>Math.abs(n)>.06));assert.equal(v[0],0);assert.equal(v.at(-1),0);}assert.notDeepEqual(a[0],a[1]);assert.equal(drillStage(0),0);});

test('board contact smokes first, only prolonged boring ignites, heat thresholds are ordered',()=>{
 assert.equal(drillHeat(1.49),'none');assert.equal(drillHeat(1.5),'smoke');assert.equal(drillHeat(2.64),'smoke');assert.equal(drillHeat(2.65),'fire');
 const d=new DrillDamage();for(let j=0;j<31;j++)d.contact(.5,.5,390,844,.05);assert.equal(drillHeat(d.holes[0].depth),'smoke');
 for(let j=0;j<24;j++)d.contact(.5,.5,390,844,.05);assert.equal(drillHeat(d.holes[0].depth),'fire');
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
test('fire PCM has brief dry crackles separated by a much quieter background',()=>{
 let seed=713;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const pcm=drillSamples(24000,'drill-fire',rand);
 const peaks=[];for(let i=0;i+240<=pcm.length;i+=240){let peak=0;for(let j=i;j<i+240;j++)peak=Math.max(peak,Math.abs(pcm[j]));peaks.push(peak);}
 assert(peaks.filter(v=>v<.09).length>peaks.length*.45);
 assert(peaks.filter(v=>v>.2).length>10);
 assert(peaks.filter(v=>v>.2).length<peaks.length*.35);
});

test('combustion is entirely silent between irregular pops, with no continuous water-like noise bed',()=>{
 for(const initial of [123,713,2026]){
  let seed=initial;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pcm=drillSamples(24000,'drill-fire',rand);
  let silence=0,run=0,longest=0,continuous=0,maxContinuous=0;
  for(const sample of pcm){
   if(sample===0){silence++;run++;longest=Math.max(longest,run);continuous=0;}
   else{run=0;continuous++;maxContinuous=Math.max(maxContinuous,continuous);}
  }
  assert(silence>pcm.length*.65,'Most samples must be truly silent, not a quiet hiss');
  assert(longest>=24000*.10,'Include real pauses between bursts');
  assert(maxContinuous<24000*.13,'Avoid long rushing noise events');
  assert(pcm.some(v=>Math.abs(v)>.2),'Keep recognizable sharp pops');
 }
});
