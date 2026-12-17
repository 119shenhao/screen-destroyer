import test from 'node:test';
import assert from 'node:assert/strict';
import {MaterialField,patch} from '../src/material-surface.ts';
import {ThroughCoverage} from '../src/through-coverage.ts';
const rect=(id,x,y,X,Y)=>patch(id,5,[[x,y],[X,y],[X,Y],[x,Y]]);
function pair(){
 const fields=[new MaterialField(),new MaterialField()];
 const covers=[new ThroughCoverage(fields[0]),new ThroughCoverage(fields[1],true)];
 return {fields,covers};
}
function parity(covers,points=[]){
 const [a,b]=covers;
 assert.equal(b.complete,a.complete);assert.equal(b.count,a.count);
 assert.ok(Math.abs(a.fraction-b.fraction)<1e-9);
 for(const [x,y] of points){
  assert.equal(b.solidAt(x,y),a.solidAt(x,y));
  assert.equal(b.mouthAt(x,y)?.level,a.mouthAt(x,y)?.level);
 }
}
test('live remaining coverage agrees through seam, thin slit, merge, replacement, resize and switch',()=>{
 const {fields,covers}=pair();
 const probe=[[20,20],[80,20],[64,30],[195,64],[290,64],[5,5]];
 const sync=(height=128)=>{covers.forEach(c=>c.sync(height));parity(covers,probe);};
 const commit=cuts=>{fields.forEach(f=>f.commit('cuts',cuts));sync();};
 commit([rect('left',0,0,194.99,128),rect('right',195.01,0,390,128)]);
 assert.equal(covers[1].complete,false);
 commit([rect('inside-full',10,10,11,11)]);
 assert.ok(covers[1].experimentStats.fullSkips>0);
 commit([rect('near-slit',194.97,0,194.995,128)]);
 assert.ok(covers[1].experimentStats.differenceUpdates>0);
 assert.equal(covers[1].complete,false);
 commit([rect('bridge',194.98,0,195.02,128)]);
 assert.equal(covers[1].complete,true);
 for(const f of fields)f.replace('cuts',[rect('a',30,30,60,60),rect('b',70,30,100,60)]);
 sync();assert.equal(covers[1].complete,false);
 covers[1].setRemainingExperiment(false);
 commit([rect('c',55,35,80,55)]);
 covers[1].setRemainingExperiment(true);
 commit([rect('d',53,31,78,52)]);
 sync(120);
 for(const f of fields)f.reset();
 sync(120);assert.equal(covers[1].fraction,0);
});
test('experimental speculative widening preserves rejected state and legacy decision',()=>{
 const {fields,covers}=pair();
 for(const f of fields)f.commit('cuts',[rect('a',100,100,110,110),rect('b',114,100,124,110)]);
 covers.forEach(c=>c.sync(128));
 const before=covers.map(c=>[c.count,c.fraction,c.revision]);
 const cut=[[104,101],[118,101],[118,109],[104,109]];
 const result=covers.map(c=>c.widen(105,105,cut,2,false));
 assert.deepEqual(result,[false,false]);
 assert.deepEqual(covers.map(c=>[c.count,c.fraction,c.revision]),before);
 parity(covers,[[105,105],[112,105],[118,105]]);
});
