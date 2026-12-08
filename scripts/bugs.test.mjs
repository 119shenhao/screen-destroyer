import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnBug,advanceBug,hitBug} from '../src/bugs.ts';

test('bug spawns inside mobile viewport and stays inside while crawling',()=>{
 for(let i=0;i<20;i++){
  const b=spawnBug(390,844);
  assert(b.size>=27&&b.size<=40);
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
 const b={x:100,y:100,size:36,angle:0,turn:0,speed:50,phase:0,flee:0};
 assert(hitBug(b,100,100));
 assert(hitBug(b,126,100));
 assert(!hitBug(b,100,128));
 b.angle=Math.PI/2;
 assert(hitBug(b,100,126));
 assert(!hitBug(b,128,100));
 assert(!hitBug(b,200,200));
});
test('a long background pause cannot cause a movement jump',()=>{
 const b={x:100,y:100,size:36,angle:0,turn:0,speed:50,phase:0,flee:.8};
 advanceBug(b,600,390,844);
 assert(Math.hypot(b.x-100,b.y-100)<6);
 assert(b.flee>0);
});
