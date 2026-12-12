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
