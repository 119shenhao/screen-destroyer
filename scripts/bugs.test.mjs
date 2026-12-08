import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnBug,advanceBug,hitBug,BugScene,palettes,makeSquash} from '../src/bugs.ts';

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
 const scene=new BugScene();const b=scene.place(100,200,390,844);b.size=22;scene.place(300,650,390,844);
 assert.equal(scene.strike(100,200),true);assert.equal(scene.bugs.length,1);assert(!scene.bugs.includes(b));
 assert.equal(scene.squashed,1);assert.equal(scene.marks.length,1);
 assert.equal(scene.strike(5,5),false);assert.equal(scene.bugs.length,1);
 for(let j=0;j<400;j++)scene.advance(.016,390,844);
 assert.equal(scene.bugs.length,1);assert.equal(scene.marks.length,0);scene.reset();
 assert.equal(scene.bugs.length,0);assert.equal(scene.squashed,0);
});

import {squashSamples} from '../src/squash-audio.ts';
test('squash effects vary, always spray and sometimes scatter shell fragments',()=>{
 const b=spawnBug(390,844),patterns=new Set(),signatures=new Set();
 let fragments=0,noFragments=0;
 for(let j=0;j<120;j++){
  const mark=makeSquash(b);patterns.add(mark.pattern);signatures.add(JSON.stringify(mark.spray));
  assert(mark.spray.filter(p=>p.kind==='drop').length>=8);
  assert(mark.spray.every(p=>p.distance>0&&p.duration>0&&Number.isFinite(p.angle)));
  if(mark.spray.some(p=>p.kind!=='drop'))fragments++;else noFragments++;
 }
 assert(patterns.size>=3);assert(signatures.size>110);assert(fragments>0&&noFragments>0);
});
test('impact spray is persistent during flight and cleared by repair',()=>{
 const scene=new BugScene();scene.place(180,200,390,844);scene.strike(180,200);
 const spray=JSON.stringify(scene.marks[0].spray);scene.advance(.15,390,844);
 assert.equal(JSON.stringify(scene.marks[0].spray),spray);
 scene.reset();assert.equal(scene.marks.length,0);
});
test('wet impact audio is bounded, non-silent, decays, and varies per strike',()=>{
 const a=squashSamples(44100),b=squashSamples(44100);
 assert(a.length>=10584&&a.length<=13451);
 assert(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
 const rms=s=>Math.sqrt(s.reduce((n,x)=>n+x*x,0)/s.length);
 assert(rms(a.slice(0,2205))>.045);
 assert(rms(a.slice(-2205))<rms(a.slice(0,2205))*.35);
 assert.notDeepEqual(a,b);
});

test('large roach survives first strike, runs headless and stops after a second hit',()=>{
 const scene=new BugScene(),b=scene.place(195,420,390,844);b.size=46;
 assert(scene.strike(195,420,()=>.2));assert.equal(scene.bugs.length,1);
 assert.equal(b.injury.headless,true);assert.equal(scene.marks[0].body,'head');assert.equal(scene.squashed,0);
 const x=b.x,y=b.y;for(let n=0;n<15;n++)scene.advance(.016,390,844);
 assert(Math.hypot(b.x-x,b.y-y)>5);
 assert(scene.strike(b.x,b.y));assert.equal(scene.bugs.length,0);assert.equal(scene.squashed,1);
 assert.equal(scene.marks[1].headless,true);
});
test('large roach can remain headed and gradually collapse without a replacement',()=>{
 const scene=new BugScene(),b=scene.place(195,420,390,844);b.size=39;
 scene.strike(195,420,()=>.9);assert.equal(b.injury.headless,false);assert.equal(scene.marks[0].body,'stain');
 for(let n=0;n<300;n++){scene.advance(.016,390,844);assert(b.x>=0&&b.x<=390&&b.y>=0&&b.y<=844);}
 assert.equal(scene.bugs.length,0);assert.equal(scene.squashed,1);assert(scene.marks.some(m=>m.body==='collapse'));
});

test('startup seeds exactly one large and one small roach once; repair never reseeds',()=>{
 const scene=new BugScene();scene.start(390,844);
 assert.equal(scene.bugs.length,2);
 assert(scene.bugs[0].size>=43&&scene.bugs[0].size<=49);
 assert(scene.bugs[1].size>=17&&scene.bugs[1].size<=23);
 assert.notEqual(scene.bugs[0].palette,scene.bugs[1].palette);
 assert(scene.bugs.every(b=>b.x>0&&b.x<390&&b.y>0&&b.y<844));
 scene.start(390,844);assert.equal(scene.bugs.length,2);
 scene.reset();scene.start(390,844);assert.equal(scene.bugs.length,0);
 for(let j=0;j<400;j++)scene.advance(.016,390,844);
 assert.equal(scene.bugs.length,0);
 scene.place(195,420,390,844);assert.equal(scene.bugs.length,1);
});
