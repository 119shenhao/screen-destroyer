import test from 'node:test';import assert from 'node:assert/strict';
import {MaterialField,impactMaterials,drillMaterials,sawMaterials,extraMaterials,isThermalPatch,thermalRimWidth} from '../src/material-surface.ts';
import {Damage} from '../src/damage.ts';
import {DrillDamage} from '../src/drill.ts';
import {SawDamage} from '../src/saw.ts';
import {ExtraState} from '../src/extra-weapons.ts';
test('blast and hammer cores use irregular local shapes and preserve other areas',()=>{
 const d=new Damage();d.strike(.5,.5,390,844,1,true);
 const f=new MaterialField();f.replace('impact',impactMaterials(d,844));
 assert.equal(f.at(195,422),2);assert.equal(f.at(20,20),0);assert.ok(f.dirty.size>0);
 d.reset();f.replace('impact',impactMaterials(d,844));assert.equal(f.at(195,422),0);
});
test('deepest material wins regardless of weapon update order and reset clears all',()=>{
 const d=new Damage(),drill=new DrillDamage(),saw=new SawDamage(),extra=new ExtraState(),f=new MaterialField();
 d.strike(.5,.5,390,840,1,true);
 for(let i=0;i<17;i++)drill.contact(.5,.5,390,840,.1);
 f.replace('drill',drillMaterials(drill,840));f.replace('impact',impactMaterials(d,840));assert.equal(f.at(195,420),4);
 for(let i=0;i<12;i++)drill.contact(.5,.5,390,840,.1);
 f.replace('drill',drillMaterials(drill,840));assert.equal(f.at(195,420),5);
 saw.contact(.5,.5,.5,.5,390,840,.05,1,true);
 f.replace('saw',sawMaterials(saw,840));extra.dose('laser',195,420,.25,1);f.replace('extra',extraMaterials(extra));
 assert.equal(f.at(195,420),5);assert.equal(f.at(20,20),0);
 d.reset();drill.reset();saw.reset();extra.reset();
 f.replace('impact',impactMaterials(d,840));f.replace('drill',drillMaterials(drill,840));f.replace('saw',sawMaterials(saw,840));f.replace('extra',extraMaterials(extra));assert.equal(f.count,0);assert.equal(f.at(195,420),0);
});
test('laser, thermal and acid each contribute independent material cores',()=>{
 const e=new ExtraState(),f=new MaterialField();e.dose('laser',80,100,.25,0);e.dose('flamethrower',160,200,3,0);e.dose('acid',250,300,1,0);f.replace('extra',extraMaterials(e));
 assert.equal(f.at(80,100),2);assert.equal(f.at(160,200),5);assert.equal(f.at(250,300),5);assert.equal(f.at(340,400),0);
 f.dirty.clear();f.replace('extra',extraMaterials(e));assert.equal(f.dirty.size,0);
});

test('foreign material floors advance drill and saw without restoring missing glass',()=>{
 const drill=new DrillDamage(),saw=new SawDamage();
 assert.ok(drill.contact(.5,.5,390,840,.05,2).depth>=.8);
 assert.ok(drill.contact(.6,.6,390,840,.05,3).depth>=1.10);
 assert.equal(drill.contact(.2,.2,390,840,.05,5),undefined);
 const cut=saw.contact(.5,.5,.5,.5,390,840,.05,1,false,()=>2);assert.ok(cut.every(c=>c.stage>=2));
 assert.equal(saw.contact(.3,.3,.3,.3,390,840,.05,1,false,()=>5).length,0);
});
test('shotgun does not create holes in removed glass, while all pellets still contact bugs',()=>{
 const e=new ExtraState();e.materialAt=()=>2;let hits=0;
 e.start('shotgun',195,300,1,390,840,()=>hits++);assert.equal(e.pelletHoles.length,0);assert.equal(hits,8);
 e.materialAt=()=>0;e.start('shotgun',195,300,2,390,840,()=>hits++);assert.equal(e.pelletHoles.length,8);assert.equal(hits,16);
 e.materialAt=()=>5;const before=e.cells.size;e.dose('flamethrower',80,100,.3,3);assert.equal(e.cells.size,before);
});

test('native weapon material cores progress from display to board to void',()=>{
 const e=new ExtraState(),f=new MaterialField();
 e.dose('laser',100,100,.25,0);f.replace('extra',extraMaterials(e));assert.equal(f.at(100,100),2);
 e.dose('laser',100,100,.45,.1);f.replace('extra',extraMaterials(e));assert.equal(f.at(100,100),3);
 e.dose('laser',100,100,.4,.2);f.replace('extra',extraMaterials(e));assert.equal(f.at(100,100),4);
 e.dose('laser',100,100,.8,.3);f.replace('extra',extraMaterials(e));assert.equal(f.at(100,100),5);
 e.dose('acid',200,200,.3,0);f.replace('extra',extraMaterials(e));assert.equal(f.at(200,200),2);
 e.dose('acid',200,200,.15,.1);f.replace('extra',extraMaterials(e));assert.equal(f.at(200,200),3);
 e.dose('acid',200,200,.2,.2);f.replace('extra',extraMaterials(e));assert.equal(f.at(200,200),4);
 e.dose('acid',200,200,.35,.3);f.replace('extra',extraMaterials(e));assert.equal(f.at(200,200),5);
 const cold=e.cell(300,300);for(let i=0;i<9;i++)e.dose('freeze',300,300,.16,i*.09);
 assert.equal(f.at(300,300),0);assert.ok(cold.ice>.68);
 for(let i=0;i<50;i++)e.dose('freeze',300,300,.16,1+i*.09);
 f.replace('extra',extraMaterials(e));assert.equal(f.at(300,300),5);
 const d=new Damage();for(let i=0;i<7;i++)d.strike(.5,.5,390,840,i);
 f.replace('impact',impactMaterials(d,840));assert.equal(f.at(195,420),5);
});

test('hammer visibly exposes an independent backlight before the circuit board and void',()=>{const d=new Damage(),f=new MaterialField(),stages=[];for(let i=0;i<7;i++){d.strike(.5,.5,390,840,i);f.replace('impact',impactMaterials(d,840));stages.push(f.at(195,420));}assert.deepEqual(stages,[0,0,2,3,4,4,5]);assert.equal(f.deepest,5);d.reset();f.replace('impact',impactMaterials(d,840));assert.equal(f.deepest,0);});
test('cross-weapon contact inherits backlight without jumping immediately to board or void',()=>{const drill=new DrillDamage(),saw=new SawDamage(),extra=new ExtraState(),f=new MaterialField();drill.contact(.5,.5,390,840,.05,3);f.replace('drill',drillMaterials(drill,840));assert.equal(f.at(195,420),3);saw.contact(.5,.5,.5,.5,390,840,.05,0,false,()=>3);f.replace('saw',sawMaterials(saw,840));assert.equal(f.at(195,420),3);extra.materialAt=()=>3;extra.dose('laser',200,420,.1,0);f.replace('extra',extraMaterials(extra));assert.equal(f.at(200,420),3);});

test('thermal cells preserve overlapping physical cores and mark only heat-specific rim geometry',()=>{const e=new ExtraState(),f=new MaterialField();for(const x of [60,70,80]){const c=e.cell(x,100);c.thermalDepth=1.2;}const patches=extraMaterials(e);assert(patches.every(isThermalPatch));assert.equal(patches.filter(p=>p.depth===3).length,3);f.replace('extra',patches);for(let x=60;x<=80;x++)assert.equal(f.at(x,100),3);for(const p of patches){const pad=thermalRimWidth(p.depth);assert(p.bounds[0]<=Math.min(...p.points.map(q=>q[0]))-pad);assert(p.bounds[2]>=Math.max(...p.points.map(q=>q[0]))+pad);}assert.equal(f.at(60,150),0);const c=e.cell(70,100);c.thermalDepth=3.2;f.replace('extra',extraMaterials(e));assert.equal(f.at(70,100),5);assert.equal(f.at(60,100),3);});
