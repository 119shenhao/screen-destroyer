import test from 'node:test';
import assert from 'node:assert/strict';
import {MaterialField} from '../src/material-surface.ts';
import {ThroughCoverage} from '../src/through-coverage.ts';
import {sheets} from '../src/physical-layers.ts';

function box(id,depth,x,X){
 return {id,depth,bounds:[x,0,X,100],points:[[x,0],[X,0],[X,100],[x,100]],signature:[depth,x,X].join(':')};
}
test('clear LCD survives a glass opening, can break later, no phantom pit or outlet',()=>{
 const f=new MaterialField(), c=new ThroughCoverage(f);
 f.puncture({id:1,x:.5,y:.5,seed:.25},844);
 c.sync(844);
 assert.deepEqual(f.layers(195,422),{glass:'absent',lcd:'intact',backlight:'intact',board:'intact',through:false,exposed:2});
 assert.equal(f.markGunContact(195,422),false);
 assert.equal(c.count,0);
 f.resizeOpenings(600);assert.equal(f.at(195,422),0);
 assert.equal(f.layers(195,300).lcd,'intact');
 const p=box('laser',2,190,200);p.points.forEach(a=>a[1]+=250);p.bounds=[190,250,200,350];
 f.commit('heat',[p]);assert.equal(f.layers(195,300).lcd,'damaged');
 assert.equal(f.markGunContact(195,300),true);
 f.reset();assert.equal(f.at(195,300),0);assert.equal(f.gunMarkCount,0);
});
test('per-sheet union and exact through intersection survive eviction, shrink and overlap',()=>{
 const f=new MaterialField(),c=new ThroughCoverage(f);
 for(let i=0;i<4;i++) f.commit('source'+i,[box('cut',i+2,10*i,100-10*i)]);
 f.commit('source3',[box('cut',5,40,80)]);
 f.commit('source3',[]);
 c.sync(100);
 assert.deepEqual(sheets.map(s=>f.sheets.area(s,100)),[10000,8000,6000,5000]);
 assert.equal(f.layers(35,50).through,true);
 assert.equal(f.layers(29,50).board,'intact');
 assert.equal(f.layers(19,50).backlight,'intact');
 assert.equal(f.layers(9,50).lcd,'damaged');
 assert.equal(c.count,1);assert.ok(Math.abs(c.fraction-50/390)<1e-10);
 f.reset();c.sync(100);assert.equal(c.count,0);
 for(const sheet of sheets)assert.equal(f.sheets.area(sheet,100),0);
});
