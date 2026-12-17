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
