import test from 'node:test';
import assert from 'node:assert/strict';
import {TeslaState,arcPoints,teslaSamples,PULSE} from '../src/tesla.ts';
import {BugScene,spawnBug,electrocuteBug,advanceBug,crawlDrive} from '../src/bugs.ts';
import {menuCue} from '../src/menu-audio.ts';
test('TESLA press, local damage, persistence and reset',()=>{
 const s=new TeslaState();let n=0;const step=t=>s.step(t,390,844,()=>n++);
 s.start(.5,.5,1);for(let i=0;i<8;i++)assert(step(1+i*PULSE));assert.equal(s.stage,3);assert.equal(s.scars.size,1);assert.equal(n,8);
 s.aim(.7,.5);assert(step(2));assert.equal(s.scars.size,2);s.stop();assert(!step(3));assert.equal(s.pulses,9);s.reset();assert.equal(s.scars.size,0);assert.equal(s.stage,0);
});
test('jagged arc endpoints and bounded synthesized sound',()=>{
 const a={x:10,y:20},b={x:210,y:120},p=arcPoints(a,b,()=>.8);assert.deepEqual(p[0],a);assert.deepEqual(p.at(-1),b);assert(p.length>10);assert(p.every(q=>Number.isFinite(q.x)&&Number.isFinite(q.y)));
 const pcm=teslaSamples(24000);assert.equal(pcm[0],0);assert.equal(pcm.at(-1),0);assert(pcm.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));assert(pcm.some(v=>Math.abs(v)>.3));assert.equal(menuCue('tesla'),'ui-tesla');
});
test('electrical stun is reversible, no launch, distant insects unaffected',()=>{
 const b=spawnBug(390,844,4,0,{x:200,y:400});b.size=48;assert(!electrocuteBug(b,20,20));assert(electrocuteBug(b,200,400));assert(!b.air);assert.equal(crawlDrive(b),0);const phase=b.phase;advanceBug(b,.05,390,844);assert(b.phase>phase);for(let i=0;i<20;i++)advanceBug(b,.05,390,844);assert(crawlDrive(b)>0);assert(!b.dead);
});
test('repeated electrical contact kills once and leaves ballistic velocity unchanged',()=>{
 const s=new BugScene(),b=s.place(200,400,390,844);b.size=20;b.air={z:20,vz:40,vx:20,vy:0,spin:0,roll:0,bounces:0};const a={...b.air};
 for(let i=0;i<20;i++)s.electrocute(200,400-20*.78,1);
 assert(b.dead);assert.equal(s.squashed,1);assert.deepEqual(b.air,a);for(let i=0;i<200;i++)s.advance(.016,390,844);assert.equal(s.squashed,1);assert.equal(s.bugs.length,0);
});

test('direct contact immobilizes the insect and release starts a random 1–2 second decaying charge',async()=>{
 const {electricMobility,electricPower,releaseElectric}=await import('../src/bug-electric.ts');
 const b=spawnBug(390,844,4,0,{x:200,y:400});b.size=48;
 electrocuteBug(b,200,400,1,()=>.65);
 assert.equal(b.electric.duration,1.65);const pos=[b.x,b.y,b.angle];
 for(let i=0;i<8;i++){advanceBug(b,.01,390,844);assert.deepEqual([b.x,b.y,b.angle],pos);}
 assert.equal(electricMobility(b.electric),0);assert.equal(electricPower(b.electric),1);
 releaseElectric(b.electric);assert.equal(b.electric.after,1.65);assert.ok(crawlDrive(b)>0&&crawlDrive(b)<b.speed);
 const speed=electricMobility(b.electric),power=electricPower(b.electric);
 for(let i=0;i<16;i++)advanceBug(b,.05,390,844);
 assert.ok(electricMobility(b.electric)>speed);assert.ok(electricPower(b.electric)<power);assert.ok(electricPower(b.electric)>0);
 for(let i=0;i<20;i++)advanceBug(b,.05,390,844);
 assert.equal(electricPower(b.electric),0);assert.equal(electricMobility(b.electric),1);
});
test('repeated contact refreshes charge, moving aim away releases it, and timers run on frozen bugs',async()=>{
 const {electricPower}=await import('../src/bug-electric.ts');
 const s=new BugScene(),b=s.place(200,400,390,844);b.size=48;b.cold=1;
 s.electrocute(200,400,1);const duration=b.electric.duration;
 assert.ok(duration>=1&&duration<=2);
 s.advance(.05,390,844);s.electrocute(200,400,1);assert.equal(b.electric.after,duration);
 s.electrocute(20,20,1);assert.equal(b.electric.stun,0);
 for(let i=0;i<42;i++)s.advance(.05,390,844);assert.equal(electricPower(b.electric),0);
 s.reset();assert.equal(s.bugs.length,0);
});
test('body arcs stay local, seeded, bounded and change over time',async()=>{
 const {bodyArcPaths}=await import('../src/bug-electric.ts');
 const a=bodyArcPaths(97,1),b=bodyArcPaths(97,1.01),c=bodyArcPaths(97,1.2);
 assert.deepEqual(a,b);assert.notDeepEqual(a,c);assert.ok(a.length>0&&a.length<=4);
 assert.ok(a.flat().every(p=>Math.abs(p.x)<25&&Math.abs(p.y)<23));
});

test('Tesla smoke begins before lethal contact and continues from corpse after death',async()=>{
 const {livingSmokeStrength,corpseSmokeStrength,MAX_ELECTRIC_SMOKE}=await import('../src/bug-electric-smoke.ts');
 const s=new BugScene(),b=s.place(200,400,390,844);b.size=36;
 assert.equal(livingSmokeStrength(.3),0);assert.ok(livingSmokeStrength(.8)>0);
 for(let i=0;i<7;i++)s.electrocute(200,400,1);
 assert.equal(!!b.dead,false);for(let i=0;i<4;i++)s.advance(.025,390,844);
 assert.ok(s.electricSmoke.puffs.length>0);
 for(let i=0;i<8&&!b.dead;i++)s.electrocute(b.x,b.y,1);
 assert.equal(b.dead,true);assert.equal(s.squashed,1);s.advance(.05,390,844);
 assert.equal(s.bugs.length,0);assert.equal(s.marks[0].electricalSmoke,true);
 for(let i=0;i<30;i++)s.advance(.05,390,844);
 assert.ok(s.electricSmoke.puffs.length>0);assert.ok(s.electricSmoke.puffs.length<=MAX_ELECTRIC_SMOKE);
 assert.equal(corpseSmokeStrength(3),0);
 for(let i=0;i<100;i++)s.advance(.05,390,844);
 assert.equal(s.electricSmoke.puffs.length,0);assert.equal(s.squashed,1);
 s.reset();assert.equal(s.electricSmoke.puffs.length,0);
});
test('shared smoke stays bounded and acid deaths do not start thermal or electrical smoke',async()=>{
 const {ElectricSmokeField,MAX_ELECTRIC_SMOKE}=await import('../src/bug-electric-smoke.ts');
 const f=new ElectricSmokeField(),sources=Array.from({length:300},()=>({}));
 for(const source of sources)f.emit(source,100,100,36,1,.05,()=>.5);
 assert.equal(f.puffs.length,MAX_ELECTRIC_SMOKE);const y=f.puffs[0].y;f.step(.05);assert.ok(f.puffs[0].y<y);f.reset();assert.equal(f.puffs.length,0);
 const s=new BugScene(),b=s.place(100,200,390,844);
 for(let i=0;i<8;i++)s.field('acid',100,200,22,.25);
 assert.equal(b.dead,true);s.advance(.05,390,844);assert.equal(s.electricSmoke.puffs.length,0);assert.equal(s.marks[0].electricalSmoke,false);assert.equal(s.marks[0].thermalSmoke,false);
});

test('fire and laser heat cause smoke before death and a lingering smoke source on the corpse',async()=>{
 const {thermalSmokeStrength}=await import('../src/bug-electric-smoke.ts');
 assert.equal(thermalSmokeStrength(.2),0);assert.ok(thermalSmokeStrength(1.1)>0);
 for(const kind of ['flamethrower','laser']){
  const s=new BugScene(),b=s.place(100,200,390,844);
  while((b.thermal??0)<.9)s.field(kind,100,200,24,.12);
  assert.equal(!!b.dead,false);for(let i=0;i<5;i++)s.advance(.025,390,844);
  assert.ok(s.electricSmoke.puffs.length>0);
  for(let i=0;i<20&&!b.dead;i++)s.field(kind,b.x,b.y,24,.12);
  assert.ok(b.dead&&b.thermalDeath);assert.equal(s.squashed,1);s.advance(.05,390,844);
  assert.ok(s.marks[0].thermalSmoke);assert.equal(s.marks[0].electricalSmoke,false);
  for(let i=0;i<30;i++)s.advance(.05,390,844);assert.ok(s.electricSmoke.puffs.length>0);
  for(let i=0;i<100;i++)s.advance(.05,390,844);assert.equal(s.electricSmoke.puffs.length,0);assert.equal(s.squashed,1);
 }
});
test('overlapping real fire sources apply a single strongest thermal dose, not smoke-only damage',()=>{
 const s=new BugScene(),b=s.place(100,200,390,844),far=s.place(300,500,390,844);
 const source={x:100,y:200,radius:19,strength:1};
 assert.equal(s.burnSources([{...source,strength:0}],.085),0);
 assert.equal(s.burnSources(Array.from({length:20},()=>source),.085),1);
 assert.ok(Math.abs(b.thermal-.085*1.25)<1e-8);assert.equal(far.thermal,undefined);
 for(let i=0;i<20&&!b.dead;i++)s.burnSources([source],.085);
 assert.equal(b.thermalDeath,true);s.advance(.05,390,844);assert.ok(s.marks[0].thermalSmoke);
 s.reset();assert.equal(s.electricSmoke.puffs.length,0);
});
