import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/fauna.ts';
import {species,selectSpecies} from '../src/creatures.ts';
import {BugScene,impactCoverage,advanceBug} from '../src/bugs.ts';
import {DamageEngine} from '../src/attack.ts';
const expected=['roach','spider','centipede','ant','fly'];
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
