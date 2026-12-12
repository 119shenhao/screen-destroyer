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
 assert.equal(f.deepest,0); // no failed LCD, UI falls back to cracked glass from hit count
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

import {ExtraState} from '../src/extra-weapons.ts';
import {DrillDamage} from '../src/drill.ts';
import {PenetrationState} from '../src/penetration.ts';
test('resistance splits dose per sheet without charging inherited layers or cooling away cuts',()=>{
 const field=new MaterialField(), acid=new ExtraState(), drill=new DrillDamage(), p=new PenetrationState();
 field.dose.bind([acid,drill,p]);
 drill.contact(100/390,100/844,390,844,.1);
 assert.equal(field.layers(100,100).glass,'damaged');
 const site=field.dose.inspect(100,100);
 assert.ok(Math.abs(site.remaining[0]-.75)<1e-12);
 assert.deepEqual(site.remaining.slice(1),[1,1,1]);
 field.commit('glass',[box('one',2,90,110)]);
 acid.materialAt=()=>2;
 acid.dose('acid',100,100,.07,0);
 assert.equal(site.absorbed.acid[0],0);
 assert.ok(Math.abs(site.remaining[1]-.5)<1e-8);
 acid.reset();
 assert.equal(field.dose.inspect(100,100),site);
 p.hit(100,100,'tesla',3);
 assert.deepEqual(site.remaining.slice(0,2),[0,0]);
 assert.ok(site.remaining[2]<1);
 assert.equal(site.remaining[3],1);
 field.reset();assert.equal(field.dose.inspect(100,100),undefined);
});

import {createMaterialSurface} from '../src/material-surface.ts';
import {Damage} from '../src/damage.ts';
import {SawDamage} from '../src/saw.ts';
test('NEW is synchronous and cannot erase a new opening before first frame',()=>{
 const old=globalThis.document;
 try {
  globalThis.document={createElement:()=>({style:{},setAttribute(){}})};
  const d=new Damage(), game={clientHeight:844,clientWidth:390,append(){}};
  const s=createMaterialSurface(game,d,new DrillDamage(),new SawDamage(),new ExtraState());
  s.sync();s.guarantee(.5,.5,10);assert.equal(s.field.at(195,422),5);
  d.reset();s.progress.reset();s.resetGuarantee();
  assert.equal(s.field.at(195,422),0);
  s.field.replace('fixture',[box('new',5,10,30)]);
  s.sync();assert.equal(s.field.at(15,40),5);
 } finally {globalThis.document=old;}
});
