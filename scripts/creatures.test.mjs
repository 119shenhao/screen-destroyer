import test from 'node:test';
import assert from 'node:assert/strict';
import {defineSpecies,roach,traits} from '../src/creatures.ts';
import {spawnBug,crawlCapacity,impactCoverage,applyLocalImpact,advanceBug,makeSquash,BugScene} from '../src/bugs.ts';
const body=roach.zones.slice(0,3);
const fixture=(n,options={})=>defineSpecies('fixture',body,Array.from({length:n},(_,i)=>[12-8*i,-10,4,3]),options);
for(const pairs of [0,3,4,10])test(pairs+' pairs retain topology across contact, injury and death',()=>{
 const def=fixture(pairs),b=spawnBug(390,844,2,0,{x:150,y:150},def);
 assert.equal(traits(b),def);
 assert.equal(impactCoverage(b,150,150).length,3+2*pairs);
 const r=applyLocalImpact(b,150,150,1,()=>.4);
 assert.equal(r.dead,false);assert.equal(b.damage.length,3+2*pairs);
 if(pairs)b.damage[b.damage.length-1]=1;
 advanceBug(b,.02,390,844);assert.ok(Number.isFinite(b.x+ b.y+crawlCapacity(b)));
 const m=makeSquash(b,'collapse');assert.equal(m.species,def);
 assert.equal(m.lostLegs.length,pairs?1:0);
});
test('registered response controls heat independently of mechanical anatomy',()=>{
 const scene=new BugScene();
 const b=spawnBug(390,844,4,0,{x:120,y:120},fixture(4,{heat:2}));
 scene.bugs=[b];scene.damageEngine.resolve({source:'laser',x:120,y:120,radius:2,amount:1});
 assert.equal(b.thermal,1);assert.ok(!b.dead);
 assert.throws(()=>fixture(2,{shell:0}));
});

import {Infestation} from '../src/infestation.ts';
import {ThroughCoverage} from '../src/through-coverage.ts';
import {MaterialField} from '../src/material-surface.ts';
test('births require usable cross-section, not total slit area',()=>{
 const f=new MaterialField(),c=new ThroughCoverage(f);
 f.replace('test',[{id:'slot',depth:5,signature:'1',bounds:[80,80,89,300],points:[[80,80],[89,80],[89,300],[80,300]]}]);
 c.sync(844);assert.equal(c.outlet(0,0,()=>.15,2),undefined);
 assert.ok(c.outlet(0,0,()=>.15,.6));
});
test('scene, zone and passage deliveries preserve source, disposition and species',()=>{
 const s=new BugScene(),def=fixture(4,{passage:2});
 const a=s.spawn(390,844,{source:'zone',team:'A',species:def,band:1});
 const b=s.emerge(390,844,100,100,0,1,0,def,'wave');
 assert.equal(a.team,'A');assert.equal(b.birth,'wave');assert.equal(b.species,def);
 assert.ok(b.emergence.duration>=.8);assert.equal(s.created,2);
});
test('blocked ordinary reservations expire, first delivery is retried without duplication',()=>{
 const round=new Infestation(()=>0);round.sync(0,.05,1,false);
 let id;round.advance(1,2,b=>{id=b.id;return false});
 round.advance(1.2,2,b=>b.id===id);assert.equal(round.born,1);
 round.advance(3,2,()=>false);assert.equal(round.pending,1);
 round.advance(7,20,()=>false);assert.equal(round.pending,0);
});

import {hunts} from '../src/ecology.ts';
const predator=fixture(4,{instinct:{tactic:'pack',prey:['roach'],power:.3,interval:.4,sense:100,venom:.05}});
function encounter(){
 const s=new BugScene(),add=(def,x,team)=>s.spawn(390,844,{source:'zone',species:def,band:3,team,point:{x,y:100}});
 const a=add(predator,100),b=add(roach,110);
 a.angle=0;b.angle=Math.PI;
 return {s,a,b,add,tick:()=>s.ecology.step(s.bugs,.13,s.damageEngine,crawlCapacity,()=>.5)};
}
test('teams override predation and a changed or hidden target is discarded',()=>{
 const {s,a,b,add,tick}=encounter();assert.ok(hunts(a,b));
 a.team=b.team='one';assert.ok(!hunts(a,b));tick();assert.equal(s.ecology.attacks,0);
 const c=add(predator,115,'two');c.angle=Math.PI;assert.ok(hunts(a,c));tick();
 assert.ok(c.wounds>0&&a.wounds>0);
 c.escape={state:'hidden'};tick();assert.equal(a.mind.target,undefined);
 c.escape=undefined;c.team='one';b.team='three';tick();assert.equal(a.mind.target,b);
 b.dead=true;tick();assert.equal(a.mind.target,undefined);
});
test('pack support, cooldown, flight intent and delayed toxin death',()=>{
 // Isolate the pack multiplier from the random size ratio within a band.
 const one=encounter();one.a.size=one.b.size=36;one.tick();const base=one.b.wounds;assert.equal(one.b.mind.state,'flee');
 one.tick();assert.equal(base,one.b.wounds);
 const {s,a,b,add,tick}=encounter();a.size=b.size=36;
 const supporter=add(predator,72);supporter.size=36;supporter.angle=Math.PI;tick();
 assert.equal(s.ecology.attacks,1);
 assert.ok(b.wounds>base);
 assert.ok(Math.abs(b.wounds-base*1.16)<1e-9);
 b.wounds=.999;advanceBug(b,.05,390,844);assert.equal(b.deathCause,'predation');
 s.reset();assert.equal(s.ecology.attacks,0);
});
test('guard counterattacks a species outside its diet',()=>{
 const {b,add,tick}=encounter();
 b.dead=true;
 const guard=add(fixture(3,{instinct:{tactic:'guard',prey:[],power:.4,interval:.5,sense:80,venom:0}}),110);
 guard.angle=Math.PI;guard.mind={state:'wander',threatTime:1,cooldown:0,hunger:1};
 const target=add(roach,105);guard.mind.threat=target;tick();
 assert.ok(target.wounds>0);
});
