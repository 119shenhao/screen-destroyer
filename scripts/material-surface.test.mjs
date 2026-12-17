import test from 'node:test';import assert from 'node:assert/strict';
import {MaterialField,impactMaterials,drillMaterials,sawMaterials,extraMaterials,isThermalPatch,thermalRimWidth} from '../src/material-surface.ts';
import {Damage,HAMMER_SPREAD,hammerSpreadWeight} from '../src/damage.ts';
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
 for(let i=0;i<9;i++)drill.contact(.5,.5,390,840,.1);
 f.replace('drill',drillMaterials(drill,840));f.replace('impact',impactMaterials(d,840));assert.equal(f.at(195,420),4);
 for(let i=0;i<6;i++)drill.contact(.5,.5,390,840,.1);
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

test('center void is not a dead zone: continued heat consumes the real surrounding material',()=>{
 const e=new ExtraState(),f=new MaterialField();e.materialAt=(x,y)=>f.at(x,y);e.materialFootprint=(x,y,h)=>f.remainingFootprint(x,y,h);
 e.dose('flamethrower',100,100,2.65,0);f.commit('extra',extraMaterials(e));e.materialDirty.clear();
 assert.equal(f.at(100,100),5);assert.notEqual(f.remainingFootprint(100,100,5),5);
 const rev=e.materialRevision;e.dose('flamethrower',100,100,1,1);assert(e.materialRevision>rev);
 f.commit('extra',extraMaterials(e,true));assert.equal(f.remainingFootprint(100,100,5),5);
 const depth=e.cells.get('10:10').thermalDepth;e.dose('flamethrower',100,100,1,2);assert.equal(e.cells.get('10:10').thermalDepth,depth);
});
test('saturated field weapons cover grid seams with stable nested physical cores',()=>{
 for(const [mode,property,limit] of [['flamethrower','thermalDepth',3.2],['laser','laserDepth',2.25],['acid','acid',1],['freeze','coldDepth',5.2]]){
  const e=new ExtraState(),f=new MaterialField();
  for(const y of [0,10,20,30])for(const x of [0,10,20,30]){const c=e.cell(x,y);c[property]=limit;}
  f.commit('extra',extraMaterials(e));
  for(let y=0;y<=26;y+=.5)for(let x=0;x<=26;x+=.5)assert.equal(f.at(x,y),5,`${mode} gap at ${x},${y}`);
  assert.equal(f.remainingFootprint(10,10,5),5);
 }
});
test('thermal cells preserve overlapping physical cores and mark only heat-specific rim geometry',()=>{
 // The randomized board rim may just cover x=60. Exercise both geometries
 // deterministically without changing the production contours or layer rules.
 for(const [offset,neighbor] of [[0,3],[.23,4]]){
 const e=new ExtraState(),f=new MaterialField();for(const x of [60,70,80]){const c=e.cell(x,100);c.seed=(x-60)/10+offset;c.thermalDepth=1.2;}const patches=extraMaterials(e);assert(patches.every(isThermalPatch));assert.equal(patches.filter(p=>p.depth===3).length,3);f.replace('extra',patches);for(let x=60;x<=80;x++)assert.equal(f.at(x,100),3);for(const p of patches){const pad=thermalRimWidth(p.depth);assert(p.bounds[0]<=Math.min(...p.points.map(q=>q[0]))-pad);assert(p.bounds[2]>=Math.max(...p.points.map(q=>q[0]))+pad);}assert.equal(f.at(60,150),0);const c=e.cell(70,100);c.thermalDepth=3.2;f.replace('extra',extraMaterials(e));assert.equal(f.at(70,100),5);assert.equal(f.at(60,100),neighbor);
 }
});

// Reproduce the reported defect: a point inside the old 48px merge radius
// must be able to punch its own hole without moving the first one.
test('nearby hammer contact independently inherits visible depth and punches through',()=>{for(const [w,h] of [[390,840],[780,1680],[320,700]]){const d=new Damage(),f=new MaterialField(),H=h/w*390;let tick=0;const hit=(x,y)=>{const before=f.at(x,y);if(before!==5)d.strike(x/390,y/H,w,h,tick++,false,before,before<2);f.replace('impact',impactMaterials(d,H));return f.at(x,y);};for(let i=0;i<7;i++)hit(140,250);assert.equal(f.at(140,250),5);for(const x of [153,165,180]){for(let i=0;i<7;i++)hit(x,250);assert.equal(f.at(x,250),5);assert.equal(f.at(140,250),5);}assert.equal(d.records.size,4);}});
test('more than sixteen permanent impacts retain their cores, stable identities and reset',()=>{const d=new Damage(),f=new MaterialField(),H=840;const points=Array.from({length:24},(_,i)=>[25+i%6*65,80+Math.floor(i/6)*145]);for(const [x,y] of points){for(let j=0;j<7;j++)d.strike(x/390,y/H,390,H,j,false,0,j<3);}f.replace('impact',impactMaterials(d,H));assert.equal(d.count,24);for(const [x,y] of points)assert.equal(f.at(x,y),5);const ids=[...d.records.keys()];for(const p of d.records.values())assert(p.strength>=7);f.dirty.clear();const old=impactMaterials(d,H).find(p=>p.id==='impact-void:'+ids[0]);const last=d.records.get(ids.at(-1));d.strike(last.x,last.y,390,H,100,false,4,false);for(const p of impactMaterials(d,H).filter(p=>p.id.endsWith(':'+last.id)))f.upsert('impact',p);assert.equal(f.at(points[0][0],points[0][1]),5);assert.equal([...f.all()].find(p=>p.id===old.id).signature,old.signature);assert(f.dirty.size<10);d.reset();f.replace('impact',impactMaterials(d,H));assert.equal(d.count,0);assert.equal(f.count,0);});
test('small aim jitter is stable but adjacent actual sites never redirect damage to a blast',()=>{const d=new Damage(),H=840;d.strike(100/390,200/H,390,H,0,true);d.strike(100/390,200/H,390,H,1,false,2,false);d.strike(101/390,201/H,390,H,2,false,3,false);assert.equal(d.count,2);assert.equal([...d.records.values()].find(p=>!p.blast).strength,5);assert.equal(d.glassSites.length,1);});

test('layer-specific hammer energy spreads across realistic finger jitter without moving cores',()=>{
 assert.deepEqual(HAMMER_SPREAD,[22,16,12,8]);assert.equal(hammerSpreadWeight(0,22),1);assert.equal(hammerSpreadWeight(16,22),1);assert.equal(hammerSpreadWeight(22,22),0);
 for(const [w,h] of [[390,840],[428,926],[780,1680]]){
  const d=new Damage(),field=new MaterialField(),H=h/w*390;let time=0;
  const hit=(x,y)=>{const before=field.at(x,y);if(before<5)d.strike(x/390,y/H,w,h,time++,false,before,before<2);field.replace('impact',impactMaterials(d,H));return field.at(x,y);};
  assert.equal(hit(100,240),0);assert.equal(hit(109,240),0);
  assert.equal(hit(115,240),2); // three real hits, not three hits at exactly one pixel
  assert.equal(d.records.size,3);assert.equal([...d.records.values()][2].x*390,115);
  assert.equal(hit(115,240),3);assert.equal(hit(115,240),4);
  assert.equal(hit(115,240),4);assert.equal(hit(115,240),5);
  for(let i=0;i<7;i++)hit(130,240);
  assert.equal(field.at(130,240),5);assert.equal(field.at(115,240),5);assert.equal(field.at(350,700),0);
 }
});
test('board fatigue shares nearby real strikes but cannot chain inherited doses',()=>{
 const d=new Damage(),H=840,hit=(x,depth)=>d.strike(x/390,300/H,390,H,1,false,depth,depth<2);
 assert.equal(hit(100,4),6);assert.equal(hit(106,4),7);
 assert.equal(hit(125,4),6);assert.equal(hit(125,4),7);
 const e=new Damage();const glass=x=>e.strike(x/390,300/H,390,H,1,false,0,true);
 glass(50);glass(55);assert.equal(glass(60),3);
 assert.equal(glass(79),1); // inherited glass damage is not itself a new dose
 assert.equal(glass(150),1);
 assert.equal(e.records.size,5);
});

test('saw material uses stable jagged directional kerfs rather than rounded rectangles',()=>{
 const saw=new SawDamage();const cut={ix:20,iy:40,x:100,y:200,depth:2.4,stage:4,angle:.5,seed:.37};saw.cells.set('20,40',cut);
 const first=sawMaterials(saw,saw.H),again=sawMaterials(saw,saw.H);
 assert.deepEqual(first,again);assert.equal(first.length,4);assert(first.every(p=>p.points.length===24));
 const f=new MaterialField();f.replace('saw',first);assert.equal(f.at(100,200),5);assert.equal(f.at(120,220),0);
 for(const p of first){const radii=p.points.map(([x,y])=>Math.hypot(x-100,y-200));assert(new Set(radii.map(r=>r.toFixed(2))).size>16);}
 assert.deepEqual(sawMaterials(saw,saw.H*2)[0].points,first[0].points.map(([x,y])=>[x,y*2]));
});
