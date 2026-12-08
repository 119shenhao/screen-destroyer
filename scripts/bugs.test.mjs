import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnBug,advanceBug,hitBug,initialBugs,palettes} from '../src/bugs.ts';

test('bug spawns inside mobile viewport and stays inside while crawling',()=>{
 for(let i=0;i<20;i++){
  const b=spawnBug(390,844);
  assert(b.size>=17&&b.size<=49);
  const x=b.x,y=b.y;
  for(let j=0;j<600;j++){
   advanceBug(b,.016,390,844);
   assert(b.x>=0&&b.x<=390&&b.y>=0&&b.y<=844);
   assert(Number.isFinite(b.angle));
  }
  assert(Math.hypot(b.x-x,b.y-y)>0.01);
 }
});
test('hit detection rotates with the bug and rejects distant taps',()=>{
 const b={x:100,y:100,size:36,angle:0,turn:0,speed:50,phase:0,flee:0,palette:0,pause:0,untilPause:3,shape:1,antenna:1};
 assert(hitBug(b,100,100));
 assert(hitBug(b,126,100));
 assert(!hitBug(b,100,128));
 b.angle=Math.PI/2;
 assert(hitBug(b,100,126));
 assert(!hitBug(b,128,100));
 assert(!hitBug(b,200,200));
});
test('a long background pause cannot cause a movement jump',()=>{
 const b={x:100,y:100,size:36,angle:0,turn:0,speed:50,phase:0,flee:.8,palette:0,pause:0,untilPause:3,shape:1,antenna:1};
 advanceBug(b,600,390,844);
 assert(Math.hypot(b.x-100,b.y-100)<6);
 assert(b.flee>0);
});

test('every initial group has five distinct natural shell colors and size bands',()=>{
 for(let i=0;i<30;i++){
  const bugs=initialBugs(390,844);
  assert.equal(new Set(bugs.map(b=>b.palette)).size,5);
  assert.equal(new Set(palettes.map(p=>p.mid)).size,5);
  assert(bugs[0].size<=23&&bugs[4].size>=43);
  for(let j=1;j<bugs.length;j++)assert(bugs[j].size>bugs[j-1].size);
 }
});
test('replacement insects enter from a screen edge',()=>{
 for(let i=0;i<40;i++){
  const b=spawnBug(390,844,undefined,undefined,true),m=b.size*.65;
  assert(Math.min(b.x,390-b.x,b.y,844-b.y)<=m+1e-6);
  const oldX=b.x,oldY=b.y;
  advanceBug(b,.016,390,844);
  assert(Math.hypot(b.x-oldX,b.y-oldY)>0);
 }
});
