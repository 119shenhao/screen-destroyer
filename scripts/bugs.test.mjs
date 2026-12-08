import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnBug,advanceBug,hitBug,BugScene,palettes} from '../src/bugs.ts';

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

test('starts empty and each placement adds exactly one insect at the requested point',()=>{
 const scene=new BugScene();assert.equal(scene.bugs.length,0);
 for(let j=0;j<5;j++){const b=scene.place(80+j*50,300,390,844);assert.equal(b.x,80+j*50);assert.equal(b.y,300);assert.equal(scene.bugs.length,j+1);}
 assert.equal(new Set(scene.bugs.map(b=>b.palette)).size,5);
 assert.equal(new Set(palettes.map(p=>p.mid)).size,5);
 assert(Math.min(...scene.bugs.map(b=>b.size))<=23&&Math.max(...scene.bugs.map(b=>b.size))>=43);
});
test('a strike removes only the nearest hit, never respawns, and reset clears everything',()=>{
 const scene=new BugScene();const b=scene.place(100,200,390,844);scene.place(300,650,390,844);
 assert.equal(scene.strike(100,200),true);assert.equal(scene.bugs.length,1);assert(!scene.bugs.includes(b));
 assert.equal(scene.squashed,1);assert.equal(scene.marks.length,1);
 assert.equal(scene.strike(5,5),false);assert.equal(scene.bugs.length,1);
 for(let j=0;j<400;j++)scene.advance(.016,390,844);
 assert.equal(scene.bugs.length,1);assert.equal(scene.marks.length,0);scene.reset();
 assert.equal(scene.bugs.length,0);assert.equal(scene.squashed,0);
});
