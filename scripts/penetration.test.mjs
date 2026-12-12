import test from 'node:test';
import assert from 'node:assert/strict';
import {PenetrationState} from '../src/penetration.ts';
import {MaterialField,penetrationMaterials,applyBoardBlast,isBlastPatch} from '../src/material-surface.ts';
import {ShotDamage} from '../src/smg.ts';
import {ExtraState} from '../src/extra-weapons.ts';
for(const tool of ['smg','shotgun','tesla'])test(tool+' progresses locally through all layers',()=>{
 const p=new PenetrationState(),f=new MaterialField(),visited=new Set([0]);let prev=0;
 for(let i=0;i<30;i++){
  const result=p.hit(120+(i%2),200,tool);visited.add(result.after);
  assert.ok(result.after>=prev);if(result.before>=2)assert.equal(result.glass,false);
  prev=result.after;
 }
 assert.deepEqual([...visited],tool==='tesla'?[0,1,2,3,4,5]:[0,2,3,4,5]);
 f.replace('penetration',penetrationMaterials(p));assert.equal(f.at(120,200),5);assert.equal(f.at(300,400),0);
 p.reset();f.replace('penetration',penetrationMaterials(p));assert.equal(f.at(120,200),0);assert.equal(p.stage,0);
});
test('repeated blasts deepen quickly and firearms inherit each other and external materials',()=>{
 const p=new PenetrationState();assert.equal(p.hit(100,100,'bomb').after,2);
 assert.equal(p.hit(100,100,'bomb',2).after,3);assert.equal(p.hit(100,100,'bomb',3).after,4);assert.equal(p.hit(100,100,'bomb',4).after,5);
 assert.equal(p.hit(250,100,'smg',4).glass,false);
 for(let i=0;i<4;i++)p.hit(250,100,'shotgun',4);
 assert.equal(p.cells.get('31:13').stage,5);
 const mixed=new PenetrationState();for(let i=0;i<3;i++)mixed.hit(190,200,'smg');
 assert.equal(mixed.hit(190,200,'shotgun').after,5);
 assert.equal(mixed.hit(190,200,'smg').glass,false);
});
test('gun counters distinguish real shots from remaining glass marks and reset',()=>{
 const p=new PenetrationState(),d=new ShotDamage();
 for(let i=0;i<14;i++){const r=p.hit(195,200,'smg');d.impact(.5,.25,390,800,r.glass,r.after);}
 assert.equal(d.shots,14);assert.equal(d.holes.length,1);assert.equal(d.stage,5);
 d.reset();assert.equal(d.holes.length,0);assert.equal(d.shots,0);
});
test('shotgun center pellet shares the same local penetration progression',()=>{
 const p=new PenetrationState(),s=new ExtraState();
 s.pelletImpact=(x,y)=>p.hit(x,y,'shotgun');
 for(let i=0;i<9;i++)s.start('shotgun',195,200,i,390,840,()=>{});
 assert.equal(p.stage,5);assert.equal(s.stage,5);assert.ok(s.pelletHoles.length<72);
});

test('direct bomb on externally exposed board creates a broad void in one hit',()=>{
 const p=new PenetrationState(),r=p.hit(100,200,'bomb',4);assert.equal(r.before,4);assert.equal(r.after,5);assert.equal(r.glass,false);const f=new MaterialField();f.replace('penetration',penetrationMaterials(p));assert.equal(f.at(110,200),5);assert.ok(f.at(124,200)>=2);assert.equal(f.at(150,200),0);
});
test('bomb beside a void breaks surrounding exposed board without damaging distant board',()=>{
 const p=new PenetrationState(),f=new MaterialField();const points=Array.from({length:32},(_,i)=>[100+Math.cos(i*Math.PI/16)*45,200+Math.sin(i*Math.PI/16)*45]);f.replace('board',[{id:'board',depth:4,points,signature:'board',bounds:[55,155,145,245]}]);
 const r=applyBoardBlast(p,f,100,200,840);assert.equal(r.after,5);assert.ok(r.boardContacts.length>1);f.replace('penetration',penetrationMaterials(p));assert.equal(f.at(100,200),5);assert.equal(f.at(110,200),5);assert.equal(f.at(250,200),0);
});

test('blast retains per-core provenance, coherent nested shapes and rim bounds',()=>{const p=new PenetrationState(),f=new MaterialField();p.hit(100,200,'bomb');p.hit(100,200,'bomb',2);p.hit(118,200,'bomb');p.hit(118,200,'bomb',2);const patches=penetrationMaterials(p);assert(patches.every(isBlastPatch));f.replace('penetration',patches);for(let x=100;x<=118;x++)assert.equal(f.at(x,200),3);assert.equal(f.at(100,240),0);for(const q of patches){assert(q.bounds[0]<=Math.min(...q.points.map(v=>v[0]))-2.6);assert.equal(q.points.length,36);}p.hit(280,200,'smg');for(let i=0;i<4;i++)p.hit(280,200,'smg');assert(penetrationMaterials(p).some(q=>!isBlastPatch(q)));});

test('Real material at the edge of a spent cell can still be hit',()=>{
 const penetration=new PenetrationState();
 assert.equal(penetration.hit(48,48,'bomb',4,true).after,5);
 assert.equal(penetration.hit(54,48,'shotgun',5,true).after,5);
 assert.equal(penetration.hit(54,48,'shotgun',4,true).after,5);
 assert.equal(penetration.hit(54,48,'bomb',5,true).after,5);
 assert.equal(penetration.cells.size,2);
});


test('gun pits on exposed LCD, film and board do not manufacture physical depth or holes',()=>{
 const p=new PenetrationState(),f=new MaterialField();
 const fire=(tool,x=100,y=200)=>{const depth=f.at(x,y);f.markGunContact(x,y);const r=p.hit(x,y,tool,depth,true);f.replace('penetration',penetrationMaterials(p));if(r.after>r.before&&r.after>=2&&r.after<5&&r.site)f.markGunContact(r.site.x,r.site.y);return r;};
 for(const tool of ['smg','shotgun']){
  p.reset();f.replace('penetration',[]);f.clearGunMarks();const visited=new Set();
  for(let i=0;i<25;i++){
   const r=fire(tool);visited.add(r.after);assert.equal(f.at(100,200),r.after<2?0:r.after);
   if(r.after>=2&&r.after<5){const m=[...f.gunMarksInTile('1:3')].find(m=>m.depth===r.after);assert(m);assert(f.gunMarkRadius(m)>=.65);}
  }
  assert.deepEqual([...visited],[2,3,4,5]);assert(f.gunMarkCount>=3);assert.equal(f.at(100,200),5);assert.equal(f.markGunContact(100,200),false);
  for(const m of f.gunMarksInTile('1:3'))assert.equal(f.gunMarkRadius(m),0);
  assert.equal(f.at(300,400),0);p.reset();f.replace('penetration',[]);f.clearGunMarks();assert.equal(f.gunMarkCount,0);assert.equal(f.count,0);
 }
});
test('gun pits stay within foreign material geometry and never modify coverage, including tile seams',()=>{
 const f=new MaterialField(),rect=(id,depth,x,y,X,Y)=>({id,depth,points:[[x,y],[X,y],[X,Y],[x,Y]],signature:id,bounds:[x,y,X,Y]});
 f.replace('foreign',[rect('film',3,59,59,75,75)]);f.dirty.clear();f.throughDirty.clear();const count=f.count;
 assert(f.markGunContact(63,63));const m=[...f.gunMarksInTile('0:0')][0];assert([...f.gunMarksInTile('1:1')].includes(m));assert(f.gunMarkRadius(m)<=4);assert(f.dirty.has('1:1'));
 assert(f.markGunContact(63,63));assert(f.markGunContact(63,63));assert.equal(f.markGunContact(63,63),false);
 assert.equal(f.count,count);assert.equal(f.deepest,3);assert.equal(f.throughDirty.size,0);assert.equal(f.at(58,63),0);assert.equal(f.markGunContact(58,63),false);
 assert.equal(f.markGunContact(59.2,63),false); // too close to the true material edge
 f.replace('later',[rect('hole',5,60,60,67,67)]);assert.equal(f.at(63,63),5);assert.equal(f.gunMarkRadius(m),0);assert.equal(f.markGunContact(63,63),false);
 f.clearGunMarks();assert.equal(f.gunMarkCount,0);assert.equal(f.at(63,63),5);
});

for(const first of ['smg','shotgun'])test(first+' first shot breaks LCD, four direct contacts open a real outlet',()=>{
 const p=new PenetrationState(),f=new MaterialField();
 f.dose.bind([p]);
 const hit=(tool,x=64)=>{
  const r=p.hit(x,128,tool,f.at(x,128),true);
  f.replace('penetration',penetrationMaterials(p));
  return r;
 };
 const other=first==='smg'?'shotgun':'smg';
 const stages=[];
 for(const tool of [first,other,first,other]){
  const result=hit(tool),state=f.layers(64,128);
  stages.push(result.after);
  assert.equal(result.glass,stages.length===1);
  assert.equal(state.exposed,stages.length+1);
  assert.equal(state.lcd,stages.length===1?'damaged':'absent');
  assert.equal(state.through,stages.length===4);
 }
 assert.deepEqual(stages,[2,3,4,5]);
 assert.equal(hit(first).after,5);
 assert.equal(hit(first,100).after,2);
 assert.equal(f.layers(100,128).through,false);
});
