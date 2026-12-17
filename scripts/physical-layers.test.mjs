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

import {penetrationMaterials} from '../src/material-surface.ts';
test('Offset hits inherit only the exposed parent, including at a tile seam',()=>{
 const f=new MaterialField(),p=new PenetrationState(),c=new ThroughCoverage(f);
 const hit=(x,tool)=>{
  const r=p.hit(x,50,tool,f.at(x,50),true);
  f.commit('penetration',penetrationMaterials(p,f));
  return r.after;
 };
 assert.equal(hit(56,'smg'),2);
 const before=Array.from({length:200},(_,i)=>f.at(i/2,50));
 assert.equal(hit(64,'shotgun'),3);
 assert.equal(f.at(64,50),3);
 assert.equal(f.at(70,50),0);
 assert.equal(hit(64,'smg'),4);
 assert.equal(hit(64,'shotgun'),5);
 for(let i=0;i<before.length;i++)if(!before[i])assert.equal(f.at(i/2,50),0);
 c.sync(100);
 assert.equal(c.count,1);
 const through=c.fraction;
 f.commit('new damage',[box('wider',2,65,89)]);
 f.commit('penetration',penetrationMaterials(p,f));
 c.sync(100);
 assert.equal(c.fraction,through);
 assert.equal(f.at(70,50),2);
});
test('Inherited cut preserves a remaining island and matches coverage in every sheet',()=>{
 const f=new MaterialField(),p=new PenetrationState(),c=new ThroughCoverage(f);
 const rect=(id,x,y,X,Y)=>({id,depth:4,points:[[x,y],[X,y],[X,Y],[x,Y]],signature:id,bounds:[x,y,X,Y]});
 f.commit('external',[rect('left',45,40,51,60),rect('right',52,40,60,60),
  rect('top',51,40,52,49),rect('bottom',51,51,52,60)]);
 p.hit(50,50,'smg',4,true);
 f.commit('penetration',penetrationMaterials(p,f));c.sync(100);
 assert.equal(f.at(50,50),5);
 assert.equal(f.at(51.5,50),0);
 assert.equal(f.at(53,50),5);
 assert(Math.abs(c.fraction*390*100-f.sheets.area('board',100))<1e-6);
});

import {resilient} from '../src/clip.ts';
import clipping from 'polygon-clipping';
test('known sweep failure recovers directly, preserves holes and does not retry',()=>{
 const box=[[[0,0],[7.123456789,0],[7.123456789,9],[0,9],[0,0]]];
 const cut=[[[[1,1],[3,1],[3,4],[1,4],[1,1]]]];
 let count=0;
 const retry=resilient((...args)=>{
  if(!count++)throw Error('Unable to pop() left SweepEvent');
  return clipping.difference(...args);
 },'difference');
 const result=retry(box,cut);
 assert.equal(count,1);assert.equal(result[0].length,2);
 // The established integer recovery uses the global 1e8 grid.
 const rounded=[[[0,0],[7.12345679,0],[7.12345679,9],[0,9],[0,0]]];
 assert.deepEqual(clipping.xor(result,clipping.difference(rounded,cut)),[]);
 assert.throws(()=>resilient(()=>{throw Error('invalid')})(box),/invalid/);
});
