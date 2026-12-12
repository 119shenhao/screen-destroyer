import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/fauna.ts';
import {species,selectSpecies} from '../src/creatures.ts';
import {BugScene,impactCoverage,advanceBug} from '../src/bugs.ts';
import {DamageEngine} from '../src/attack.ts';
const expected=['roach','spider','centipede','ant','fly','beetle','silverfish','maggot','scorpion','mantis','house_centipede','earwig','cricket','pillbug','caterpillar','slug','wasp','mosquito','dragonfly','termite','fire_ant','bed_bug','millipede'];
test('every registered species is reachable in the real birth lottery',()=>{
 const seen=new Set(Array.from({length:1000},(_,i)=>selectSpecies('ordinary',.7,()=>i/1000).id));
 assert.deepEqual([...seen],expected);
 assert.equal(selectSpecies('brood',.95,()=>.999).id,'roach');
});
for(const id of expected)test(id+' enters, moves, freezes and dies once',()=>{
 const def=species.get(id),events=[];
 const s=new BugScene(()=>0,{death:(x,y,e)=>events.push(e),brood:()=>assert.fail('laser brood')});
 const b=s.emerge(390,844,160,250,0,3,0,def);
 for(let i=0;i<35;i++)s.advance(.05,390,844);
 assert.ok(!b.emergence);assert.equal(b.id,1);
 const y=b.y-(b.hover??0);
 assert.equal(impactCoverage(b,b.x,y).length,def.zones.length);
 const engine=new DamageEngine(s);
 engine.resolve({source:'freeze',x:b.x,y,radius:5,amount:2});
 advanceBug(b,.01,390,844);assert.ok(b.cold>.92);
 engine.resolve({source:'laser',x:b.x,y:b.y-(b.hover??0)-(b.air?.z??0)*.78,radius:5,amount:4});
 const settle=b.air?30:3;for(let i=0;i<settle;i++)s.advance(.05,390,844);
 assert.equal(events.length,1);assert.equal(events[0].cause,'laser');
 assert.equal(s.marks.at(-1).species,b.species);assert.equal(b.species.id,def.id);
});
import {ThroughCoverage} from '../src/through-coverage.ts';
import {MaterialField} from '../src/material-surface.ts';
import {decide} from '../src/bug-escape.ts';
import {crawlCapacity} from '../src/bugs.ts';
const roster=[...species.values(),species.get('termite').soldier];
for(const def of roster)test((def.role??def.id)+' seeks a real opening and returns with the same identity',()=>{
 const field=new MaterialField(),c=new ThroughCoverage(field);
 field.commit('fixture',[{id:'opening',signature:'opening',depth:5,points:[[140,150],[260,150],[260,320],[140,320]],bounds:[140,150,260,320]}]);
 c.sync(844);
 const scene=new BugScene(),b=scene.spawn(390,844,{source:'scene',species:def,role:def.role,band:2,point:{x:106,y:230}});
 const other=scene.spawn(390,844,{source:'scene',species:species.get('roach'),band:1,point:{x:340,y:700}});
 b.team=other.team='noncombat';other.rest=100;b.decision=0;
 decide(scene.bugs,c,.02,1,crawlCapacity,()=>assert.fail(),()=>0);
 assert.equal(b.escape?.state,'seeking');
 const id=b.id;
 for(let i=0;i<1200&&b.escape?.state!=='hidden';i++)scene.advance(.025,390,844,c);
 assert.equal(b.escape?.state,'hidden');
 assert.equal(scene.field('laser',b.x,b.y,1,4),0);
 for(let i=0;i<550&&b.escape;i++)scene.advance(.025,390,844,c);
 assert.equal(b.id,id);assert.equal(b.species,def);assert.ok(b.emergence);assert.equal(scene.created,2);
});

import {gripPower,updateHold} from '../src/ecology.ts';
test('articulated predators constrain movement until injury, escape, expiry or reset',()=>{
 for(const id of ['mantis','earwig']){
  const s=new BugScene();
  const add=(id,x)=>s.spawn(390,844,{source:'scene',species:species.get(id),point:{x,y:100},band:2});
  const a=add(id,100),b=add(id==='mantis'?'roach':'maggot',112);
  a.size=36;b.size=28;a.angle=id==='mantis'?0:Math.PI;
  s.ecology.step(s.bugs,.13,s.damageEngine,crawlCapacity,()=>.5);
  assert.equal(b.held?.by,a);assert.ok(b.wounds>0&&a.strike>0);
  const grip=()=>b.held={by:a,left:1};
  for(const change of [{cold:1},{air:{}},{escape:{}},{dead:true},{wounds:.8}]){
   grip();Object.assign(a,change);updateHold(b,.05);assert.ok(!b.held);
   delete a[Object.keys(change)[0]];
  }
  grip();updateHold(b,2);assert.ok(!b.held);
  grip();a.damage=[];a.damage[id==='mantis'?3:9]=1;
  assert.equal(gripPower(a),.5);updateHold(b,.01);assert.ok(!b.held);
  grip();s.reset();assert.ok(!b.held);
 }
});

import {shell,localPose} from '../src/posture.ts';
import {passageWidth} from '../src/creatures.ts';
test('jump depends on hind legs, lands and cannot be spammed',()=>{
 const b=new BugScene().spawn(390,844,{source:'scene',species:species.get('cricket'),band:2});
 b.flee=1;advanceBug(b,.05,390,844);assert.ok(b.air?.jump&&b.air.z>0);
 for(let i=0;i<23;i++)advanceBug(b,.05,390,844);
 assert.ok(!b.air);b.flee=1;b.jumpWait=0;b.damage=[];b.damage[5]=b.damage[8]=1;
 advanceBug(b,.05,390,844);assert.ok(!b.air);
});
test('defensive posture changes actual cross-section, shell and head then relaxes',()=>{
 const b=new BugScene().spawn(390,844,{source:'scene',species:species.get('pillbug'),band:2});
 const width=passageWidth(b);b.flee=1;
 for(let i=0;i<8;i++)advanceBug(b,.05,390,844);
 assert.equal(shell(b),2.2);assert.ok(passageWidth(b)>width);
 assert.ok(localPose(b.species.zones[0],b)[0]<10);
 b.flee=0;for(let i=0;i<15;i++)advanceBug(b,.05,390,844);
 assert.equal(shell(b),1.4);
});
test('beetle actively pursues slug, mucus bounded and independent of material',()=>{
 const s=new BugScene();
 const add=(id,x)=>s.spawn(390,844,{source:'scene',species:species.get(id),band:2,point:{x,y:250}});
 const a=add('beetle',100),b=add('slug',185);
 s.ecology.step(s.bugs,.13,s.damageEngine,crawlCapacity);
 assert.equal(a.mind.target,b);
 for(let i=0;i<120;i++){b.x=60+i*2;advanceBug(b,.05,390,844);}
 assert.ok(b.trail.length>1&&b.trail.length<=18);
});

import {wingHealth,stingHealth} from '../src/flight.ts';
test('vertical separation, dive, wing injury and gravity landing',()=>{
 const s=new BugScene();
 const add=(id,x)=>s.spawn(390,844,{source:'scene',species:species.get(id),band:3,point:{x,y:160}});
 const a=add('mantis',100),b=add('mosquito',110),d=add('dragonfly',120);
 a.team=d.team='hunters';a.angle=0;d.angle=Math.PI;b.hover=24;
 const tick=()=>s.ecology.step(s.bugs,.13,s.damageEngine,crawlCapacity,()=>.5);
 tick();assert.ok(!b.wounds);assert.equal(d.mind.target,b);
 d.hover=24;tick();assert.ok(b.wounds>0||b.dead);
 d.damage=[];d.damage[9]=d.damage[10]=1;
 assert.equal(wingHealth(d),.5);
 advanceBug(d,.02,390,844);assert.ok(d.air.z>0&&d.air.vz<0);
 for(let i=0;i<30;i++)advanceBug(d,.05,390,844);
 assert.ok(!d.air&&!d.hover);
 const w=add('wasp',140);w.damage=[];w.damage[11]=1;assert.equal(stingHealth(w),0);
});

import {readFileSync} from 'node:fs';
import {predators} from '../src/fauna.ts';
import {hunts} from '../src/ecology.ts';
const rows=readFileSync(new URL('../docs/REQUIREMENTS.md',import.meta.url),'utf8')
 .split('| 攻击者 |')[1].split(String.fromCharCode(10)).slice(2,25);
test('the specification, reverse index and actual attack path agree on every active edge',()=>{
 assert.equal(rows.length,23);
 let edges=0;
 for(const line of rows){
  const [,name,c,d]=line.split('|');
  const id=name.trim().split(' ').at(-1);
  if(!species.has(id))continue;
  const diet=((c+' '+d).match(/[a-z_]+/g)??[]).filter(q=>species.has(q));
  assert.deepEqual([...species.get(id).instinct.prey].sort(),diet.sort(),id);
  for(const q of species.keys()){
   const s=new BugScene(),add=(key,x)=>s.spawn(390,844,{source:'scene',species:species.get(key),band:2,point:{x,y:150}});
   const a=add(id,100),b=add(q,111),yes=diet.includes(q),label=id+' / '+q;
   a.size=38;b.size=27;a.angle=id==='earwig'?Math.PI:0;
   assert.equal(predators.get(q).has(id),yes,label);
   assert.equal(hunts(a,b),yes,label);
   a.team=b.team='same';assert.equal(hunts(a,b),false);
   a.team=b.team=undefined;
   if(!yes)continue;
   s.ecology.step(s.bugs,.13,s.damageEngine,crawlCapacity,()=>.5);
   assert.ok(b.wounds>0,label);edges++;
  }
 }
 assert.equal(edges,102);assert.equal(species.size,23);
 console.log('ACTIVE_EDGES',edges);
});
test('environmental heat and delayed venom settle once and never spawn mechanical offspring',()=>{
 for(const def of roster)for(const source of ['fire','creature']){
  const deaths=[],s=new BugScene(()=>0,{death:(x,y,e)=>deaths.push(e),brood:()=>assert.fail('brood')});
  const b=s.spawn(390,844,{source:'scene',species:def,role:def.role,band:4,point:{x:150,y:200}});
  const a=s.spawn(390,844,{source:'scene',species:species.get('scorpion'),band:3,point:{x:140,y:200}});
  b.wounds=.99;
  const r=s.damageEngine.resolve(source==='fire'?{source,sources:[{x:150,y:200,radius:2,strength:1}],amount:3}:
   {source,attacker:a,target:b,amount:.0001,reach:20,toxin:.08});
  a.escape={state:'hidden',remaining:10};
  for(let i=0;i<12;i++)s.advance(.05,390,844);
  const events=deaths.filter(e=>e.target===b.id);
  assert.equal(events.length,1,def.id);
  assert.equal(events[0].origin.id,r.id);
  assert.equal(events[0].cause,source==='fire'?'fire':'predation');
 }
});

import {rivals,mind} from '../src/ecology.ts';
function colony(){
 const s=new BugScene();
 const add=(id,x,role)=>Object.assign(s.spawn(390,844,{species:species.get(id),role,source:'scene',band:2,point:{x,y:200}}),{size:30,angle:0});
 return {s,add,tick:()=>s.ecology.step(s.bugs,.13,s.damageEngine,crawlCapacity,()=>.5)};
}
test('three rival pairs are mutual, independent of diet, hunger and subordinate to teams',()=>{
 for(const id of ['ant','termite','fire_ant'])for(const q of ['ant','termite','fire_ant']){
  const {add,tick}=colony(),a=add(id,100,'soldier'),b=add(q,114,'worker');
  assert.equal(rivals(a,b),id!==q);assert.ok(!hunts(a,b));
  mind(a).hunger=0;tick();assert.equal(!!b.wounds,id!==q);
  a.team=b.team='one';assert.ok(!rivals(a,b));
 }
});
test('soldier intercepts predator near worker, worker flees and never attacks',()=>{
 const {add,tick}=colony(),a=add('termite',100,'soldier'),b=add('termite',95,'worker'),c=add('spider',115);
 tick();assert.equal(a.mind.target,c);assert.equal(b.mind.state,'flee');assert.equal(c.wounds,.26);
});
test('fire ant support is local, capped, species specific and excludes inactive allies',()=>{
 const power=n=>{
  const {add,tick}=colony();add('fire_ant',100);const t=add('termite',114,'worker');
  for(let i=0;i<n;i++)add('fire_ant',60);
  add('fire_ant',60).cold=1;add('fire_ant',60).dead=true;add('fire_ant',60).escape={state:'hidden'};
  return tick(),t.wounds;
 };
 assert.ok(Math.abs(power(6)/power(0)-1.64)<1e-6);
});
test('delayed sting competition preserves attribution, hunger and brood exclusion',()=>{
 const {s,add,tick}=colony(),a=add('fire_ant',100),b=add('ant',114);
 b.wounds=.64;mind(a).hunger=.5;tick();
 assert.ok(!b.dead&&b.venom>0);advanceBug(b,.05,390,844);
 for(let i=0;i<9;i++)advanceBug(b,.05,390,844);
 assert.equal(b.deathCause,'competition');assert.ok(a.mind.hunger>.5);
 assert.equal(b.fatalOrigin.source,'creature');
});

import {applyLocalImpact} from '../src/bugs.ts';
test('millipede spiral, contact roll, recovery, limited predator deterrence',()=>{
 const {add,tick}=colony(),m=add('millipede',100),a=add('scorpion',122),p=add('roach',115);
 m.repellent=true;a.angle=Math.PI;tick();
 assert.equal(m.scentWait,8);assert.ok(a.repelled>0&&!p.repelled&&!a.venom&&!a.wounds);
 a.repelled=0;tick();assert.equal(a.repelled,0);
 a.dead=true;m.flee=2;
 for(let i=0;i<9;i++)advanceBug(m,.05,390,844);
 assert.equal(shell(m),1.9);
 assert.equal(m.species.limbs.length,48);
 const head=localPose(m.species.zones[0],m),tail=localPose(m.species.zones.at(-1),m);
 assert.ok(Math.hypot(...head.slice(0,2))<Math.hypot(...tail.slice(0,2)));
 applyLocalImpact(m,m.x,m.y,2,()=>0);assert.ok(m.rollSpeed>0);
 m.flee=0;m.mind.state='wander';
 for(let i=0;i<24;i++)advanceBug(m,.05,390,844);
 assert.equal(shell(m),1.2);assert.equal(m.rollSpeed,0);
});
test('flat bed bug fits a real narrow opening where the same band beetle cannot',()=>{
 const field=new MaterialField();
 const f=new ThroughCoverage(field);
 field.commit('fixture',[{id:'slot',signature:'slot',depth:5,points:[[140,150],[148,150],[148,320],[140,320]],bounds:[140,150,148,320]}]);
 f.sync(844);
 const {add}=colony();
 const fits=id=>{
  const b=add(id,113);b.size=36*b.species.length;b.shape=1;
  return f.refuge(b.x,b.y,passageWidth(b)*.39,[],()=>0,false,undefined,b.size*b.antenna);
 };
 assert.ok(fits('bed_bug'));assert.ok(!fits('beetle'));
});

test('all four additions share about fifteen percent of ordinary births, without affecting startup',()=>{
 let newCount=0;
 for(let i=0;i<10000;i++){
  const rng=()=>(i+.5)/10000;
  if(expected.slice(-4).includes(selectSpecies('ordinary',.7,rng).id))newCount++;
  assert.equal(selectSpecies('initial',.7,rng).id,'roach');
 }
 assert.ok(newCount>1400&&newCount<1600);
});
test('only valid nearby defenders help and injured fire ants lose the sting',()=>{
 const {add,tick}=colony(),a=add('fire_ant',100),b=add('termite',113,'worker');
 a.damage=[];a.damage[9]=1;
 add('fire_ant',60).air={z:40};
 add('fire_ant',59).electric={stun:1};
 add('fire_ant',58).escape={state:'entering'};
 tick();assert.ok(!b.venom);assert.equal(b.wounds,.25/.55);
});
test('roles survive identity-preserving changes of faction, and a worker never retaliates',()=>{
 const {add,tick}=colony(),a=add('termite',100,'soldier'),b=add('termite',115,'worker');
 tick();assert.ok(!b.wounds);
 a.team='red';b.team='blue';tick();
 assert.ok(b.wounds>0&&!a.wounds);assert.equal(b.species.role,'worker');
});
test('delayed damage is credited to the dose that crosses the threshold',()=>{
 const {s,add}=colony(),a=add('fire_ant',100),b=add('ant',111),c=add('scorpion',113);
 b.wounds=.98;
 const sting=(attacker,competition)=>s.damageEngine.resolve({source:'creature',attacker,target:b,reach:20,amount:.001,toxin:.1,competition});
 const first=sting(a,true);sting(c,false);
 for(let i=0;i<4;i++)advanceBug(b,.05,390,844);
 assert.equal(b.fatalOrigin.id,first.id);assert.equal(b.deathCause,'competition');
});
test('restricted prey and healthy wasp defence are size and time dependent',()=>{
 const {add,tick}=colony(),a=add('wasp',100),q=add('wasp',72),t=add('slug',114);
 // A passive target isolates the alert from a fresh counterattack.
 mind(q).threat=t;mind(q).threatTime=.55;
 tick();tick();assert.ok(t.wounds>0);
 for(let i=0;i<15;i++)tick();
 assert.ok(!a.mind.threat&&!q.mind.threat);
 const f=add('fire_ant',180),c=add('cricket',190);
 assert.ok(!hunts(f,c));c.size=18;assert.ok(hunts(f,c));
});

test('a forwarded alert cannot chain to another colony member outside direct support range',()=>{
 for(const id of ['wasp','fire_ant']){
  const {add,tick}=colony(),a=add(id,100),middle=add(id,140),far=add(id,180),t=add('beetle',130);
  if(id==='fire_ant')t.species=species.get('mantis');
  mind(a).threat=t;mind(a).threatTime=.5;
  tick();assert.equal(middle.mind.threat,t);assert.ok(!far.mind.threat);
 }
});
test('panic or hidden states cannot produce indefinite restraint or duplicate hits',()=>{
 const {add,tick}=colony(),a=add('mantis',115),b=add('roach',128);
 tick();const wound=b.wounds;
 assert.equal(b.held.by,a);tick();assert.equal(b.wounds,wound);
 b.escape={state:'hidden'};updateHold(b,.02);assert.ok(!b.held);
});
test('dense rivals fight at first contact while workers escape, isolated ants retreat',()=>{
 const {s,add,tick}=colony();
 for(let i=0;i<180;i++){
  const id=['ant','fire_ant','termite'][i%3];
  const b=add(id,96+i*61%200,i%4===2?'soldier':'worker');
  b.y=215+i*103%320;
 }
 tick();
 assert.ok(s.ecology.attacks>0);
 assert.ok(s.bugs.filter(b=>b.species.role==='worker').every(b=>b.mind.state==='flee'));
 const isolated=colony(),lone=isolated.add('ant',100);
 for(let i=0;i<4;i++)isolated.add('fire_ant',112+i);
 isolated.tick();assert.equal(lone.mind.state,'flee');
});
