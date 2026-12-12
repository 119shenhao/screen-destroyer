import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/fauna.ts';
import {species,selectSpecies} from '../src/creatures.ts';
import {BugScene,impactCoverage,advanceBug} from '../src/bugs.ts';
import {DamageEngine} from '../src/attack.ts';
const expected=['roach','spider','centipede','ant','fly','beetle','silverfish','maggot','scorpion','mantis','house_centipede','earwig'];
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
 engine.resolve({source:'laser',x:b.x,y:b.y,radius:5,amount:4});
 for(let i=0;i<3;i++)s.advance(.05,390,844);
 assert.equal(events.length,1);assert.equal(events[0].cause,'laser');
 assert.equal(s.marks.at(-1).species,def);
});
import {ThroughCoverage} from '../src/through-coverage.ts';
import {MaterialField} from '../src/material-surface.ts';
import {decide} from '../src/bug-escape.ts';
import {crawlCapacity} from '../src/bugs.ts';
for(const def of species.values())test(def.id+' seeks a real opening and returns with the same identity',()=>{
 const field=new MaterialField(),c=new ThroughCoverage(field);
 field.commit('fixture',[{id:'opening',signature:'opening',depth:5,points:[[140,150],[260,150],[260,320],[140,320]],bounds:[140,150,260,320]}]);
 c.sync(844);
 const scene=new BugScene(),b=scene.spawn(390,844,{source:'scene',species:def,band:2,point:{x:106,y:230}});
 const other=scene.spawn(390,844,{source:'scene',species:species.get('roach'),band:1,point:{x:340,y:700}});
 b.team=other.team='noncombat';other.rest=100;b.decision=0;
 decide(scene.bugs,c,.02,1,crawlCapacity,()=>assert.fail(),()=>0);
 assert.equal(b.escape?.state,'seeking');
 const id=b.id;
 for(let i=0;i<1200&&b.escape?.state!=='hidden';i++)scene.advance(.025,390,844,c);
 assert.equal(b.escape?.state,'hidden');
 assert.equal(scene.field('laser',b.x,b.y,1,4),0);
 for(let i=0;i<550&&b.escape;i++)scene.advance(.025,390,844,c);
 assert.equal(b.id,id);assert.ok(b.emergence);assert.equal(scene.created,2);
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
