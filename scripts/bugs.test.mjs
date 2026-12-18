import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnBug,advanceBug,hitBug,BugScene,palettes,makeSquash,impactCoverage,applyLocalImpact,shockBug,panicLevel,crawlCapacity,crawlDrive,frightenBug,limbMotion,fragmentPose,killBug,airborneEnergy,airborneLimbPose} from '../src/bugs.ts';

test('bug spawns inside mobile viewport and stays inside while crawling',()=>{
 for(let i=0;i<20;i++){
  const b=spawnBug(390,844);
  assert(b.size>=17&&b.size<=49);
  const x=b.x,y=b.y;
  for(let j=0;j<600;j++){
   advanceBug(b,.016,390,844);
   assert(b.x>=0&&b.x<=390&&b.y>=0&&b.y<=844);
   assert(Number.isFinite(b.angle));
  }
  assert(Math.hypot(b.x-x,b.y-y)>0.01);
 }
});
test('impact coverage follows rotation and distinguishes body parts',()=>{
 const b=spawnBug(390,844,4,0,{x:100,y:100});b.size=48;b.angle=0;b.shape=1;
 const head=impactCoverage(b,119,100,13),tail=impactCoverage(b,85,100,13);
 assert(head[0]>tail[0]);assert(tail[2]>head[2]);assert(!hitBug(b,200,200));
 b.angle=Math.PI/2;assert.deepEqual(impactCoverage(b,100,119,13),head);
});
test('a long background pause cannot cause a movement jump',()=>{
 const b={x:100,y:100,size:36,angle:0,turn:0,speed:50,phase:0,flee:.8,palette:0,pause:0,untilPause:3,shape:1,antenna:1};
 advanceBug(b,600,390,844);
 assert(Math.hypot(b.x-100,b.y-100)<6);
 assert(b.flee>0);
});

test('starts empty and each placement adds exactly one insect at the requested point',()=>{
 const scene=new BugScene();assert.equal(scene.bugs.length,0);
 for(let j=0;j<5;j++){const b=scene.place(80+j*50,300,390,844);assert.equal(b.x,80+j*50);assert.equal(b.y,300);assert.equal(scene.bugs.length,j+1);}
 assert.equal(new Set(scene.bugs.map(b=>b.palette)).size,5);
 assert.equal(new Set(palettes.map(p=>p.mid)).size,5);
 assert.deepEqual(new Set(scene.bugs.map(b=>b.band)),new Set([0,1,2,3]));
});
test('a strike removes only the nearest hit, never respawns, and reset clears everything',()=>{
 const scene=new BugScene();const b=scene.place(100,200,390,844);b.size=22;scene.place(300,650,390,844);
 assert.equal(scene.strike(100,200),true);assert.equal(scene.bugs.length,1);assert(!scene.bugs.includes(b));
 assert.equal(scene.squashed,1);assert.equal(scene.marks.length,1);
 assert.equal(scene.strike(5,5),false);assert.equal(scene.bugs.length,1);
 for(let j=0;j<400;j++)scene.advance(.016,390,844);
 assert.equal(scene.bugs.length,1);assert.equal(scene.marks.length,0);scene.reset();
 assert.equal(scene.bugs.length,0);assert.equal(scene.squashed,0);
});

import {squashSamples} from '../src/squash-audio.ts';
test('squash effects vary, always spray and sometimes scatter shell fragments',()=>{
 const b=spawnBug(390,844),patterns=new Set(),signatures=new Set();
 let fragments=0,noFragments=0;
 for(let j=0;j<120;j++){
  const mark=makeSquash(b);patterns.add(mark.pattern);signatures.add(JSON.stringify(mark.spray));
  assert(mark.spray.filter(p=>p.kind==='drop').length>=8);
  assert(mark.spray.every(p=>p.distance>0&&p.duration>0&&Number.isFinite(p.angle)));
  if(mark.spray.some(p=>p.kind!=='drop'))fragments++;else noFragments++;
 }
 assert(patterns.size>=3);assert(signatures.size>110);assert(fragments>0&&noFragments>0);
});
test('impact spray is persistent during flight and cleared by repair',()=>{
 const scene=new BugScene();const b=scene.place(180,200,390,844);b.size=20;scene.strike(180,200);
 const spray=JSON.stringify(scene.marks[0].spray);scene.advance(.15,390,844);
 assert.equal(JSON.stringify(scene.marks[0].spray),spray);
 scene.reset();assert.equal(scene.marks.length,0);
});
test('wet impact audio is bounded, non-silent, decays, and varies per strike',()=>{
 const a=squashSamples(44100),b=squashSamples(44100);
 assert(a.length>=10584&&a.length<=13451);
 assert(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
 const rms=s=>Math.sqrt(s.reduce((n,x)=>n+x*x,0)/s.length);
 assert(rms(a.slice(0,2205))>.045);
 assert(rms(a.slice(-2205))<rms(a.slice(0,2205))*.35);
 assert.notDeepEqual(a,b);
});

test('same hammer covers more small insect anatomy; center strike can kill at any size',()=>{
 const small=spawnBug(390,844,0,0,{x:100,y:100}),big=spawnBug(390,844,4,0,{x:100,y:100});
 small.size=20;big.size=48;small.angle=big.angle=0;small.shape=big.shape=1;
 const a=applyLocalImpact(small,100,100,13,()=>.5);
 assert(a.dead);assert(a.coverage.filter(n=>n>.8).length>=3);
 const c=applyLocalImpact(big,109,100,13,()=>.5);assert(c.dead);
});
test('large insect head loss is local, persists, and permits further movement and damage',()=>{
 const scene=new BugScene(),b=scene.place(195,420,390,844);b.size=48;b.angle=0;b.shape=1;
 assert(scene.strike(215,420,()=>.5,13));assert.equal(scene.bugs.length,1);
 assert.equal(b.injury.headless,true);assert.equal(scene.marks[0].body,'head');assert.equal(scene.squashed,0);
 const before=b.damage.slice(),x=b.x,y=b.y;for(let n=0;n<15;n++)scene.advance(.016,390,844);
 assert(Math.hypot(b.x-x,b.y-y)>2);assert.deepEqual(b.damage,before);
 // A finishing blow to the thorax uses its actual current pose.
 const u=b.size*7/36;scene.strike(b.x+Math.cos(b.angle)*u,b.y+Math.sin(b.angle)*u,()=>.5,13);
 assert.equal(scene.bugs.length,0);assert.equal(scene.squashed,1);
});
test('peripheral injuries accumulate without a fixed hit count or automatic death',()=>{
 const scene=new BugScene(),b=scene.place(195,420,390,844);b.size=48;b.angle=0;b.shape=1;
 scene.strike(179,400,()=>.5,13);assert.equal(scene.bugs.length,1);assert.equal(b.injury.remaining,Infinity);
 const before=b.damage.slice();b.angle=0;
 scene.strike(181,441,()=>.5,13);assert.equal(scene.bugs.length,1);assert(b.damage.some((v,k)=>v>before[k]));
 assert(b.damage.every((v,k)=>v>=before[k]));assert(b.damage.slice(3).some(v=>v>=.82));
 for(let n=0;n<600;n++)scene.advance(.016,390,844);assert.equal(scene.bugs.length,1);
});
test('corpse can be struck again without increasing kill count',()=>{
 const scene=new BugScene(),b=scene.place(100,100,390,844);b.size=20;
 assert(scene.strike(100,100,()=>.5));assert.equal(scene.squashed,1);
 assert(scene.strike(100,100));assert.equal(scene.squashed,1);assert.equal(scene.marks[0].body,'stain');
});
test('startup and NEW seed exactly one large and one small roach per round',()=>{
 const scene=new BugScene();scene.start(390,844);
 assert.equal(scene.bugs.length,2);
 assert(scene.bugs[0].size>=43&&scene.bugs[0].size<=49);
 assert(scene.bugs[1].size>=17&&scene.bugs[1].size<=23);
 assert.notEqual(scene.bugs[0].palette,scene.bugs[1].palette);
 assert(scene.bugs.every(b=>b.x>0&&b.x<390&&b.y>0&&b.y<844));
 scene.start(390,844);assert.equal(scene.bugs.length,2);
 scene.reset();scene.start(390,844);assert.equal(scene.bugs.length,2);
 for(let j=0;j<400;j++)scene.advance(.016,390,844);
 assert.equal(scene.bugs.length,2);
 scene.place(195,420,390,844);assert.equal(scene.bugs.length,3);
});

test('nearby hammer impulse lifts small insects higher and farther than large ones',()=>{
 const small=spawnBug(390,844,0,0,{x:200,y:400}),large=spawnBug(390,844,4,0,{x:200,y:400});small.size=20;large.size=48;
 assert(shockBug(small,155,400,13,()=>.5));assert(shockBug(large,155,400,13,()=>.5));
 assert(small.air.vz>large.air.vz);assert(small.air.vx>large.air.vx);
 let peakSmall=0,peakLarge=0;
 let travelSmall=0,travelLarge=0;
 for(let j=0;j<180;j++){
  advanceBug(small,.01,390,844);advanceBug(large,.01,390,844);
  if(small.air)travelSmall=Math.max(travelSmall,small.x-200);
  if(large.air)travelLarge=Math.max(travelLarge,large.x-200);
  peakSmall=Math.max(peakSmall,small.air?.z??0);peakLarge=Math.max(peakLarge,large.air?.z??0);
 }
 assert(peakLarge>=25,'Large insect must visibly lift, not just slide');
 assert(peakSmall>peakLarge*1.4);assert(travelSmall>travelLarge);assert(!small.air);assert(!large.air);
});
test('missed hammer hits launch only nearby insects, without anatomical damage',()=>{
 const scene=new BugScene(),near=scene.place(200,400,390,844),far=scene.place(350,700,390,844);near.size=20;
 assert.equal(scene.strike(155,400,()=>.5),false);assert(near.air);assert(!far.air);assert.equal(scene.shocks,1);assert.equal(scene.strikes,0);assert.equal(scene.squashed,0);assert.equal(near.damage,undefined);
 scene.advance(.05,390,844);assert(near.air.z>0);assert(near.x>200);
 scene.reset();assert.equal(scene.shocks,0);assert.equal(scene.bugs.length,0);
});
test('airborne insects rebound at viewport bounds and land safely',()=>{
 const b=spawnBug(390,844,0,0,{x:380,y:400});b.size=20;
 assert(shockBug(b,340,400,13,()=>.5));
 for(let j=0;j<200;j++){advanceBug(b,.01,390,844);assert(b.x>=0&&b.x<=390&&b.y>=0&&b.y<=844);}
 assert(!b.air);
});

test('fear raises desired speed but anatomical damage limits actual movement',()=>{
 const healthy=spawnBug(390,844,4,0,{x:195,y:420}),light={...healthy,damage:[0,0,0,1,0,0,0,0,0]},heavy={...healthy,damage:[0,.75,.65,1,1,0,1,0,0]};
 const baseline=crawlDrive(healthy);
 for(const b of [healthy,light,heavy])frightenBug(b,150,420,13,true,()=>.5);
 assert(panicLevel(healthy)===1&&panicLevel(light)===1&&panicLevel(heavy)===1);
 assert(crawlDrive(healthy)>baseline*2.8);
 assert(crawlDrive(light)>baseline&&crawlDrive(light)<crawlDrive(healthy));
 assert(crawlDrive(heavy)<baseline&&crawlCapacity(heavy)<crawlCapacity(light));
});
test('misses can frighten beyond shock range and fear fades without damage',()=>{
 const scene=new BugScene(),b=scene.place(210,420,390,844);
 assert.equal(scene.strike(65,420,()=>.5),false);assert(!b.air);assert(panicLevel(b)>0);assert(crawlDrive(b)>b.speed);
 assert.equal(b.damage,undefined);
 for(let j=0;j<180;j++)scene.advance(.05,390,844);
 assert.equal(panicLevel(b),0);assert.equal(crawlDrive(b),b.speed);
});
test('after landing, frightened insects keep running; repeated strikes refresh panic',()=>{
 const b=spawnBug(390,844,4,0,{x:200,y:400});
 assert(shockBug(b,155,400,13,()=>.5));
 for(let j=0;j<200&&b.air;j++)advanceBug(b,.01,390,844);
 assert(!b.air);assert(panicLevel(b)>.3);assert(crawlDrive(b)>b.speed);
 b.flee=.12;const before=panicLevel(b);frightenBug(b,b.x-45,b.y,13,false,()=>.5);
 assert(panicLevel(b)>before);
});

test('bomb hits multiple insects, launches close and distant targets, leaves remote targets untouched',()=>{
 const scene=new BugScene();
 const near=scene.place(195,400,390,844),mid=scene.place(252,400,390,844),outer=scene.place(320,400,390,844),far=scene.place(195,700,390,844);
 near.size=20;mid.size=48;outer.size=36;near.angle=mid.angle=outer.angle=0;near.shape=mid.shape=outer.shape=1;
 const affected=scene.blast(195,400,1,()=>.5);
 assert.equal(affected,2);assert(near.air&&near.air.vz>0);assert.equal(near.injury.remaining,0);
 assert(mid.air&&mid.air.vx>0);assert(mid.damage.some(d=>d>0));assert(mid.injury.remaining>0);
 assert(outer.air&&outer.air.vx>0);assert.equal(outer.damage,undefined);
 assert.equal(far.air,undefined);assert.equal(far.damage,undefined);
 assert(scene.marks.some(m=>m.spray.some(p=>p.kind==='leg')));
 for(let i=0;i<240;i++)scene.advance(.016,390,844);
 assert(!scene.bugs.includes(near));assert(scene.bugs.includes(mid));assert(scene.squashed>=1);
 scene.reset();assert.equal(scene.bugs.length,0);assert.equal(scene.marks.length,0);
});

test('lethal blast immediately stops life animation, keeps passive flight, counts death once',()=>{
 const scene=new BugScene(),b=scene.place(195,400,390,844);
 b.size=20;b.angle=.2;b.shape=1;
 scene.blast(195,400,1,()=>.55);
 assert.equal(b.dead,true);assert.equal(scene.squashed,1);assert.equal(limbMotion(b),0);assert.equal(crawlDrive(b),0);assert.equal(panicLevel(b),0);
 const phase=b.phase,x=b.x,angle=b.angle;
 for(let i=0;i<12;i++)scene.advance(.016,390,844);
 assert(b.air&&b.air.z>0);assert.equal(b.phase,phase);assert.notEqual(b.x,x);assert.notEqual(b.angle,angle);
 scene.blast(b.x,b.y-(b.air?.z??0)*.78,1,()=>.55);
 assert.equal(scene.squashed,1);assert.equal(b.dead,true);assert.equal(b.phase,phase);
 for(let i=0;i<300;i++)scene.advance(.016,390,844);
 assert.equal(scene.bugs.length,0);assert.equal(scene.squashed,1);assert.equal(b.phase,phase);
});
test('blast survivors have limited limb activity while airborne and resume ground animation',()=>{
 const scene=new BugScene(),b=scene.place(255,400,390,844);b.size=48;b.angle=0;b.shape=1;
 scene.blast(195,400,1,()=>.5);
 assert(b.air&&b.injury&&!b.dead);assert(limbMotion(b)>0);
 const phase=b.phase;scene.advance(.05,390,844);assert(b.phase>phase);
 for(let i=0;i<200&&b.air;i++)scene.advance(.016,390,844);
 assert(!b.air&&!b.dead);assert.equal(limbMotion(b),1);assert(crawlDrive(b)>0);
});
test('fatal timer expiring midair freezes limbs without stopping the physical trajectory',()=>{
 const b=spawnBug(390,844,2,0,{x:195,y:400});
 shockBug(b,160,400,13,()=>.5);b.injury={remaining:.02,total:.02,headless:false,steer:0,nextTurn:1};
 const phase=b.phase;advanceBug(b,.03,390,844);assert(b.dead&&b.air);assert.equal(b.phase,phase);assert.equal(limbMotion(b),0);
 assert.equal(killBug(b),false);
});
test('blast debris follows independent gravity arcs and freezes after landing',()=>{
 const scene=new BugScene(),b=scene.place(195,400,390,844);b.size=20;b.angle=0;b.shape=1;
 scene.blast(195,400,1,()=>.5);
 const fragments=scene.marks.flatMap(m=>m.spray.filter(p=>p.kind!=='drop'));
 assert(fragments.length>=6);assert(fragments.every(f=>f.ballistic));
 const f=fragments[0],start=fragmentPose(f,0,1),end=fragmentPose(f,f.duration,1),mid=fragmentPose(f,f.duration*.5,1);
 assert.equal(start.x,0);assert(Math.abs(start.y)<1e-8);assert(mid.y<(start.y+end.y)/2);
 assert.deepEqual(fragmentPose(f,f.duration+2,1),end);
 assert(new Set(fragments.map(f=>f.duration)).size>1);
});

test('blast limb motion responds independently to panic, anatomical damage and terminal energy',()=>{
 const b=spawnBug(390,844,4,0,{x:320,y:400});b.size=48;
 const scene=new BugScene();scene.bugs.push(b);scene.blast(195,400,1,()=>.5);
 assert(b.air?.blast&&!b.dead);
 b.flee=5;b.fear=1;const healthy=limbMotion(b);assert(healthy>=1);
 const a=b.air;a.limbTime=.23;a.limbSeed=1.1;
 const healthyPose=Array.from({length:6},(_,i)=>airborneLimbPose(b,i+3));
 assert(new Set(healthyPose.map(p=>p.swing.toFixed(4))).size>=5);
 b.fear=0;assert(limbMotion(b)<healthy);b.fear=1;
 b.damage=[0,.6,.5,.9,.65,0,0,0,0];
 assert(airborneEnergy(b)<.4);assert(limbMotion(b)<healthy);
 assert.deepEqual(airborneLimbPose(b,3),{swing:0,flex:0});
 b.injury={remaining:.08,total:3,headless:false,steer:0,nextTurn:1};
 assert(limbMotion(b)<.05);
 const before=b.phase;advanceBug(b,.05,390,844);assert(b.phase>before);
 advanceBug(b,.05,390,844);assert(b.dead&&b.air);assert.equal(limbMotion(b),0);
 const time=b.air.limbTime;advanceBug(b,.05,390,844);assert.equal(b.air.limbTime,time);
});
test('airborne limb animation is continuous, independent of body trajectory, and ceases at rest',()=>{
 const b=spawnBug(390,844,4,0,{x:320,y:400});b.size=48;
 const scene=new BugScene();scene.bugs.push(b);scene.blast(195,400,1,()=>.5);
 assert(b.air?.blast&&!b.dead);b.flee=5;b.fear=1;
 const calm=structuredClone(b);calm.fear=0;
 const start=airborneLimbPose(b,4);
 advanceBug(b,.01,390,844);advanceBug(calm,.01,390,844);
 assert.notDeepEqual(airborneLimbPose(b,4),start);
 assert.deepEqual([b.x,b.y,b.angle,b.air.z,b.air.vx,b.air.vy,b.air.vz],[calm.x,calm.y,calm.angle,calm.air.z,calm.air.vx,calm.air.vy,calm.air.vz]);
 killBug(b);const phase=b.phase;const time=b.air.limbTime;
 advanceBug(b,.016,390,844);assert.equal(b.phase,phase);assert.equal(b.air.limbTime,time);
 Object.assign(b.air,{vx:0,vy:0,vz:0,spin:0,z:0});
 assert.deepEqual(airborneLimbPose(b,4),{swing:-.34,flex:0});
});

test('hammer cannot relaunch or directly damage a roach before it contacts the glass again',()=>{
 const scene=new BugScene(),b=scene.place(200,400,390,844);b.size=20;b.angle=0;b.shape=1;
 assert.equal(scene.strike(155,400,()=>.5),false);assert(b.air);assert.equal(scene.shocks,1);
 const launch={...b.air};
 assert.equal(scene.strike(155,400,()=>.5),false);assert.deepEqual(b.air,launch);
 scene.advance(.05,390,844);assert(b.air.z>3);
 const midair={...b.air};
 for(let i=0;i<8;i++){
  assert.equal(scene.strike(b.x-45,b.y,()=>.5),false);
  assert.equal(scene.strike(b.x,b.y-b.air.z*.78,()=>.5),false);
  assert.deepEqual(b.air,midair);
 }
 assert.equal(scene.shocks,1);assert.equal(scene.strikes,0);assert.equal(b.damage,undefined);
 for(let i=0;i<400&&b.air&&b.air.bounces===0;i++)scene.advance(.005,390,844);
 assert(b.air&&b.air.bounces===1&&b.air.z===0);
 assert.equal(scene.strike(b.x-45,b.y,()=>.5),false);
 assert.equal(scene.shocks,2);assert(b.air.vz>100);assert.equal(b.air.bounces,0);
 const second={...b.air};scene.strike(b.x-45,b.y,()=>.5);assert.deepEqual(b.air,second);
});
test('hammer accepts low post-contact rebounds and settled sliding, not higher or first-flight rebounds',()=>{
 const scene=new BugScene(),b=scene.place(220,400,390,844);b.size=20;b.angle=0;b.shape=1;
 for(const [z,vz,bounces,accepted] of [[2,-20,0,false],[2,20,0,false],[4,20,1,false],[2,20,1,true],[0,0,0,true]]){
  b.air={z,vz,vx:10,vy:0,spin:0,roll:0,bounces};const count=scene.shocks,old={...b.air};
  scene.strike(b.x-45,b.y,()=>.5);assert.equal(scene.shocks,count+Number(accepted));
  if(!accepted)assert.deepEqual(b.air,old);else assert(b.air.vz>100);
 }
});
test('bomb still transfers pressure and relaunches an airborne roach without hammer contact',()=>{
 const scene=new BugScene(),b=scene.place(220,400,390,844);b.size=36;b.angle=0;b.shape=1;
 b.air={z:30,vz:-50,vx:0,vy:0,spin:0,roll:0,bounces:0};
 const old={...b.air};scene.strike(b.x-45,b.y,()=>.5);assert.deepEqual(b.air,old);
 scene.blast(b.x-125,b.y,1,()=>.5);
 assert.equal(scene.shocks,1);assert(b.air.blast);assert(b.air.vz>0);assert(b.air.vx>0);assert.equal(b.air.z,30);
});

test('frozen bug gradually gains an all-body cold palette and stops moving then thaws',async()=>{
 const {frozenPalette,coldMotion}=await import('../src/bugs.ts');
 const scene=new BugScene(),b=scene.place(100,200,390,844);
 const initial=frozenPalette(b.palette,0),mid=frozenPalette(b.palette,.5),full=frozenPalette(b.palette,1);
 for(const k of ['light','mid','dark','edge','shield','leg']){assert.notEqual(initial[k],mid[k]);assert.notEqual(mid[k],full[k]);}
 assert.equal(coldMotion(0),1);assert.ok(coldMotion(.5)<coldMotion(.2));assert.equal(coldMotion(1),0);
 scene.field('freeze',100,200,32,.12);assert.ok(b.cold>0&&b.cold<1);
 for(let i=0;i<10;i++)scene.field('freeze',100,200,32,.12);
 assert.equal(b.cold,1);const pos=[b.x,b.y,b.phase];advanceBug(b,.05,390,844);assert.deepEqual([b.x,b.y,b.phase],pos);
 assert.equal(crawlDrive(b),0);assert.equal(limbMotion(b),0);
 for(let i=0;i<100;i++)advanceBug(b,.05,390,844);assert.ok(b.cold<.92);assert.ok(limbMotion(b)>0);
 scene.reset();assert.equal(scene.bugs.length,0);
});

test('acid direct hits are stronger, residual coating causes damage after leaving and expires',()=>{
 const scene=new BugScene(),b=scene.place(100,200,390,844);
 scene.field('acid',100,200,22,.25);const before=b.acidDamage;assert.ok(before>.25);assert.ok(b.acidCoat>0);
 b.x=300;b.y=500;for(let i=0;i<20;i++)scene.advance(.05,390,844);assert.ok(b.acidDamage>before);assert.ok(b.acidTime>0);
 for(let i=0;i<60;i++)scene.advance(.05,390,844);assert.equal(b.acidTime,0);assert.equal(b.acidCoat,0);assert.equal(!!b.dead,false);
 const final=b.acidDamage;scene.advance(.05,390,844);assert.equal(b.acidDamage,final);
});
test('sustained centered acid kills rapidly, partial exposure can kill after release, death counted once',()=>{
 const s=new BugScene(),b=s.place(100,200,390,844);
 for(let i=0;i<8&&!b.dead;i++){s.field('acid',b.x,b.y,22,.25);s.advance(.05,390,844);}
 assert.equal(b.dead,true);assert.equal(s.squashed,1);s.advance(.05,390,844);assert.equal(s.squashed,1);
 const q=new BugScene(),c=q.place(100,200,390,844);
 for(let i=0;i<4;i++)q.field('acid',100,200,22,.25);
 assert.equal(!!c.dead,false);c.x=310;c.y=650;
 for(let i=0;i<80;i++)q.advance(.05,390,844);
 assert.equal(c.dead,true);assert.equal(q.squashed,1);q.reset();assert.equal(q.bugs.length,0);
});

test('random placement adds exactly one insect per call in the visible screen and shares manual variants',()=>{
 const s=new BugScene(),points=[];
 assert.equal(s.placeRandom(0,844),undefined);assert.equal(s.placeRandom(390,844,0),undefined);assert.equal(s.bugs.length,0);
 const manual=s.place(83,173,390,844);assert.deepEqual([manual.x,manual.y],[83,173]);
 for(let i=0;i<4;i++){const b=s.placeRandom(390,844,640);assert.equal(s.bugs.length,i+2);assert.ok(b.x>=b.size*.65&&b.x<=390-b.size*.65);assert.ok(b.y>=b.size*.65&&b.y<=640-b.size*.65);points.push(b.x+':'+b.y);}
 assert.equal(new Set(points).size,4);assert.equal(new Set(s.bugs.map(b=>b.palette)).size,5);
 assert.equal(s.placeRandom(926,428,220).y<=220,true);
 s.reset();assert.equal(s.bugs.length,0);
});


test('iOS bottom inset keeps normal and manual insects above the gesture strip',()=>{
 const scene=new BugScene(undefined,undefined,40);
 const b=scene.place(150,843,390,844);
 const limit=844-40-Math.max(b.size*.62,b.size*b.antenna);
 assert(b.y<=limit);
 b.angle=Math.PI/2;b.turn=0;b.untilPause=10;
 for(let i=0;i<500;i++){scene.advance(.016,390,844);assert(b.y<=limit+1e-8);}
 const other=new BugScene().place(150,843,390,844);assert.equal(other.y,843);
});
test('iOS insect leaving a real low outlet moves back up without teleporting',()=>{
 const b=spawnBug(390,844,2,0,{x:150,y:835});
 b.angle=Math.PI/2;b.pause=10;const before=b.y;
 advanceBug(b,.016,390,844,40);
 assert(b.y<before&&before-b.y<5);assert.equal(b.angle,-Math.PI/2);
 for(let i=0;i<300;i++)advanceBug(b,.016,390,844,40);
 assert(b.y<=844-40-Math.max(b.size*.62,b.size*b.antenna)+1e-8);
});

 test('gun and shotgun pellets increase local insect damage by 50 percent only',()=>{
 const sample=(source)=>{const scene=new BugScene();const b=spawnBug(390,844,4,0,{x:100,y:100});b.size=49;b.angle=0;b.shape=1;scene.bugs.push(b);const x=100+7*b.size/36;const baseline=structuredClone(b);const radius=source==='drill'?6:source==='hammer'?13:4.5;applyLocalImpact(baseline,x,100,radius,()=>.5);scene.damageEngine.resolve({source,x,y:100},1,()=>.5);return [b.damage[1],baseline.damage[1]];};
 for(const source of ['smg','shotgun','drill','hammer']){const [actual,base]=sample(source);assert(Math.abs(actual-Math.min(1,base*(source==='smg'||source==='shotgun'?1.5:1)))<1e-9,source);}
 });
