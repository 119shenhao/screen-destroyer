import test from 'node:test';
import assert from 'node:assert/strict';
import {MaterialStateField} from '../src/material-state-field.ts';
import {MaterialField,patch} from '../src/material-surface.ts';
import {sheets} from '../src/physical-layers.ts';
import {fixture} from './material-mask-prototype.mjs';
const box=(id,d,x,y,X,Y,clearLCD=false)=>({...patch(id,d,[[x,y],[X,y],[X,Y],[x,Y]]),clearLCD});
test('state field preserves aperture, LCD damage, irreversible layers and reset',()=>{
 const f=new MaterialStateField(64,64);
 f.stamp(box('clear',2,0,0,32,32,true));
 assert.equal(f.layers(12,12).lcd,'intact');assert.equal(f.at(12,12),2);
 f.stamp(box('lcd',2,0,0,32,32));assert.equal(f.layers(12,12).lcd,'damaged');
 f.stamp(box('backlight',3,8,8,24,24));assert.equal(f.at(12,12),3);
 f.stamp(box('board',4,8,8,24,24));assert.equal(f.at(12,12),4);
 f.stamp(box('void',5,8,8,24,24));assert.equal(f.throughArea,256);
 f.stamp(box('shallower',2,8,8,24,24));assert.equal(f.at(12,12),5);
 assert.equal(f.at(16,16),5);assert.equal(f.at(32,12),0);
 assert.ok(f.takeDirty().length);assert.deepEqual(f.takeDirty(),[]);
 f.reset();assert.equal(f.throughArea,0);assert.equal(f.at(12,12),0);assert.ok(f.takeDirty().length);
});
test('exact boundary keeps 0.02 slit and enclosed island across tile seams',()=>{
 const f=new MaterialStateField(64,64);
 f.stamp(box('left',5,0,0,31.99,64));f.stamp(box('right',5,32.01,0,64,64));
 assert.equal(f.at(32,25),0);assert.equal(f.at(31.98,25),5);assert.equal(f.at(32.02,25),5);
 assert.ok(Math.abs(f.throughArea-4094.72)<1e-7);
 f.stamp(box('top',5,31.98,0,32.02,30));f.stamp(box('bottom',5,31.98,34,32.02,64));
 assert.equal(f.at(32,32),0);assert.equal(f.at(32,20),5);assert.ok(Math.abs(f.throughArea-4095.92)<1e-7);
 f.stamp(box('last',5,31.98,29,32.02,35));assert.equal(f.throughArea,4096);assert.equal(f.snapshot().boundaryChannels,0);
});
test('same accepted real-shaped cuts match legacy point and four sheet area oracles',()=>{
 const f=new MaterialStateField(390,844),old=new MaterialField();
 const cuts=fixture(12).flat().map(p=>patch(p.id,p.depth,p.points));
 const start=performance.now();for(const p of cuts)f.stamp(p);const stampMs=performance.now()-start;
 old.commit('oracle',cuts);
 for(let y=350.137;y<490;y+=1.27)for(let x=125.193;x<265;x+=1.31)
  assert.deepEqual(f.layers(x,y),old.layers(x,y),x+','+y);
 for(let i=0;i<4;i++)assert.ok(Math.abs(f.removedArea(i)-old.sheets.area(sheets[i],844))<1e-5,sheets[i]);
 console.log('STATE_FIELD_ORACLE',JSON.stringify({cuts:cuts.length,stampMs,...f.snapshot()}));
});
test('50000 redundant hits on proven full material have no extra clipping, geometry or dirty tiles',()=>{
 const f=new MaterialStateField(64,64);
 f.stamp(box('all',5,-1,-1,65,65));f.takeDirty();
 const before=f.snapshot(),cut=box('repeat',5,20,20,21,21);
 const start=performance.now();for(let i=0;i<50000;i++)f.stamp(cut);
 const elapsed=performance.now()-start,after=f.snapshot();
 assert.equal(after.clipCalls,before.clipCalls);
 assert.equal(after.vertices,0);assert.equal(after.tiles,before.tiles);assert.equal(after.fullSkips-before.fullSkips,50000);
 assert.deepEqual(f.takeDirty(),[]);assert.equal(f.throughArea,4096);
 console.log('STATE_FIELD_SATURATED',JSON.stringify({stamps:50000,elapsedMs:elapsed,...after}));
});
test('repeated partial overlap does not accumulate historical contours',()=>{
 const f=new MaterialStateField(32,32),cut=box('p',4,3,3,10,10);
 f.stamp(cut);f.takeDirty();const before=f.snapshot();
 for(let i=0;i<200;i++)assert.equal(f.stamp(cut),0);
 assert.equal(f.snapshot().vertices,before.vertices);assert.equal(f.at(5,5),4);assert.deepEqual(f.takeDirty(),[]);
});

import {MaterialShadow} from '../src/material-shadow.ts';
test('16px mirror matches replacements, archive, dose, tile seams, resize and NEW',()=>{
 const f=new MaterialField(),shadow=new MaterialShadow();
 function check(height=84){
  shadow.sync(f,height);
  for(let x=0;x<100;x+=2)for(let y=0;y<height;y+=2)assert.deepEqual(shadow.layers(x,y),f.layers(x,y));
  for(let i=0;i<4;i++)assert.ok(Math.abs(shadow.state.removedArea(i)-f.sheets.area(sheets[i],height))<1e-5);
 }
 f.commit('blast',[box('a',5,4,4,42,62),box('b',4,16,7,64,46)]);
 f.upsert('glass',box('open',2,29,0,61,88,true));
 check();
 f.commit('blast',[box('a',5,26,6,56,60)]);
 f.replace('glass',[box('open',2,14,22,30,48,true)]);
 assert.throws(()=>shadow.layers(20,20),/stale/);
 check();
 f.replace('blast',[]);check();check(32);check(92);
 f.reset();check();
 f.dose.apply(10,10,'acid',0,.1,10);check();
 assert.equal(shadow.state.snapshot().tiles,0);
});
test('failed multi-cut revision keeps prior areas and dirty set unchanged',()=>{
 const f=new MaterialStateField(390,100,16,undefined,true);
 const old=new Set([box('first',5,0,0,32,32)]);
 f.revise(old,new Set());f.takeDirty();
 const bad=box('bad',5,0,0,24,24);bad.points[0][0]=NaN;
 assert.throws(()=>f.revise(new Set([box('ok',4,0,0,42,42),bad]),old),/invalid cut/);
 assert.equal(f.throughArea,1024);assert.deepEqual(f.takeDirty(),[]);
});
test('cached continuous weapon samples preserve exclusions and invalidate on every bin mutation',()=>{
 const f=new MaterialField();
 f.upsert('acid',box('acid:1',3,0,0,7,7));
 for(let i=0;i<3;i++){
  assert.equal(f.at(5,5),3);assert.equal(f.at(10,10),0);
  assert.equal(f.at(5,5,'acid'),0);assert.equal(f.at(6.995,5),3);
 }
 f.upsert('bomb',box('blast',5,3,3,20,20));
 assert.equal(f.at(5,5),5);assert.equal(f.at(10,10),5);
 f.replace('bomb',[]);assert.equal(f.at(5,5),3);assert.equal(f.at(10,10),0);
 f.reset();assert.equal(f.at(5,5),0);
});
