import test from 'node:test';
import assert from 'node:assert/strict';
import {BugScene,spawnBug} from '../src/bugs.ts';
import {DamageEngine} from '../src/attack.ts';
import {MaterialField} from '../src/material-surface.ts';
import {broodPlan} from '../src/bug-brood.ts';

function setup(){
 const events=[];
 const s=new BugScene(()=>0,{death:(x,y,event)=>events.push(event),brood:()=>{}});
 const b=spawnBug(390,844,0,0,{x:100,y:100});
 Object.assign(b,{id:2,angle:0,x:100,y:100});
 s.bugs=[b];
 return {s,b,events,engine:new DamageEngine(s,()=>4,()=>.25)};
}
for(const source of ['hammer','smg','shotgun','drill','saw']){
 test(source+' preserves source and calibrated occlusion',()=>{
  const {engine,s,b,events}=setup();
  const attack={source,x:100,y:100};
  const first=engine.resolve(attack,1,()=>.5);
  assert.equal(first.affected,1);
  assert.equal(first.blocked,source!=='shotgun');
  assert.equal(first.generation,4);
  assert.equal(first.time,.25);
  for(let i=0;i<10&&!b.dead;i++)engine.resolve(attack,1,()=>.5);
  assert.equal(events.length,1);
  assert.equal(events[0].origin.source,source);
  engine.resolve(attack);s.advance(.01,390,844);
  assert.equal(events.length,1);
 });
}
test('exactly one final cause after cold, acid and lethal ablation',()=>{
 const {engine,s,events}=setup();
 const field={x:100,y:100,radius:20,amount:.1};
 for(const source of ['freeze','acid','flamethrower'])engine.resolve({...field,source});
 const death=engine.resolve({...field,source:'laser',amount:3});
 assert.equal(death.deaths.length,1);
 assert.equal(death.deaths[0].cause,'laser');
 assert.equal(death.deaths[0].origin.id,death.id);
 s.advance(.05,390,844);assert.equal(events.length,1);
});
test('material and grouped environmental attacks share generation and sequence',()=>{
 const {engine,b}=setup(),f=new MaterialField();f.dose.engine=engine;
 const a=engine.resolve({source:'tesla',x:360,y:700});
 assert.equal(f.dose.apply(50,60,'drill',0,.25,3),.25);
 const contact={x:100,y:100,radius:20,strength:1};
 const r=engine.resolve({source:'fire',sources:[contact,contact],amount:.1});
 assert.equal(r.id,a.id+2);assert.equal(r.affected,1);assert.equal(b.thermal,.125);
 assert.equal(engine.resolve({source:'bomb',x:100,y:100}).components.length,2);
});
test('non-mechanical predation never generates a mechanical brood',()=>{
 const {engine,s,b,events}=setup();
 const attacker=s.place(110,100,390,844);
 const a={source:'creature',attacker,target:b,reach:50,amount:1,toxin:0};
 engine.resolve(a);engine.resolve(a);
 assert.equal(events.length,1);assert.equal(events[0].cause,'predation');
 assert.deepEqual(broodPlan(49,events[0].cause,()=>0),[]);
});
