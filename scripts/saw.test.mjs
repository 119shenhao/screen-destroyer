import test from 'node:test';
import assert from 'node:assert/strict';
import {SawDamage,SawStroke,sawStage,sawShake,sawFleck,SAW_SLOW,SAW_FAST,sawMoveSpeed} from '../src/saw.ts';
import {sawSamples} from '../src/saw-audio.ts';
test('fast drag creates a connected shallow trail and revisiting deepens it',()=>{
 const s=new SawDamage();
 s.contact(.2,.4,.8,.4,390,844,.05,1);
 assert(s.count>=45);assert.equal(s.stage,1);
 const cells=[...s.cells.values()].sort((a,b)=>a.x-b.x);for(let i=1;i<cells.length;i++)assert(cells[i].x-cells[i-1].x<=5);
 const x=.5,y=.4;for(let j=0;j<45;j++)s.contact(x,y,x,y,390,844,.05,2+j*.05);
 assert.equal(s.stage,4);assert(s.lines.length>0);assert(cells[0].stage===1);
 const count=s.count;s.contact(x,y,x,y,390,844,.05,5);assert.equal(s.count,count);
 s.reset();assert.equal(s.count,0);assert.equal(s.lines.length,0);assert.equal(s.stage,0);
});
test('saw stages follow local contact time',()=>{
 assert.deepEqual([0,.01,.39,.4,.99,1,1.79,1.8].map(sawStage),[0,1,1,2,2,3,3,4]);
 const d=new SawDamage();for(let i=0;i<9;i++)d.contact(.5,.5,.5,.5,390,844,.05,i*.05);assert.equal(d.stage,2);
 for(let i=0;i<12;i++)d.contact(.5,.5,.5,.5,390,844,.05,1+i*.05);assert.equal(d.stage,3);
 for(let i=0;i<17;i++)d.contact(.5,.5,.5,.5,390,844,.05,2+i*.05);assert.equal(d.stage,4);
});
test('directional glass and sparks reach beyond touch cover and shake increases under load',()=>{
 const a=sawFleck(0,1,false,()=>.5),b=sawFleck(0,1,true,()=>.5);assert(a.vx*.22>45);assert(b.vx>a.vx);assert(a.size>2);
 const j=sawShake(.13,0,3),k=sawShake(.13,1,1),l=sawShake(.13,1,3);assert.equal(j.scale,1);assert(Math.hypot(l.x,l.y)>Math.hypot(k.x,k.y));
});
test('saw motor and contact loops are bounded, non-silent and distinct',()=>{
 const clips=['saw-motor','saw-glass','saw-display','saw-board'].map(k=>{let seed=123;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);return sawSamples(24000,k,rand);});
 for(const v of clips){assert.equal(v.length,19200);assert.equal(v[0],0);assert.equal(v.at(-1),0);assert(v.every(n=>Number.isFinite(n)&&Math.abs(n)<=1));assert(v.some(n=>Math.abs(n)>.02));}
 assert.notDeepEqual(clips[0],clips[1]);assert.notDeepEqual(clips[2],clips[3]);
});

test('ignited saw carries a full depth cut along a slow path, but fast drag exits immediately',()=>{
 const d=new SawDamage(),stroke=new SawStroke(),w=390,h=844;
 let time=0;for(let i=0;i<39;i++){time+=.05;stroke.contact(d,.2,.4,.2,.4,w,h,.05,time,0);}
 assert(stroke.carry);
 let x=.2;for(let i=0;i<30;i++){const nx=x+2.5/w;time+=.05;const cuts=stroke.contact(d,x,.4,nx,.4,w,h,.05,time,50);assert(cuts.every(c=>c.stage===4));x=nx;}
 assert([...d.cells.values()].filter(c=>c.stage===4).length>=15);
 time+=.05;const fast=stroke.contact(d,x,.4,.85,.4,w,h,.05,time,600);
 assert(!stroke.carry);assert(fast.slice(-8).every(c=>c.stage===1));
 time+=.05;const slow=stroke.contact(d,.85,.4,.86,.4,w,h,.05,time,50);
 assert(!stroke.carry);assert(slow.every(c=>c.stage===1),'remote fires cannot reignite the new tip');
 stroke.reset();d.reset();assert(!stroke.carry);assert.equal(d.count,0);
});
test('brief intermediate speed retains carry, sustained overload and release clear it',()=>{
 const d=new SawDamage(),s=new SawStroke();let t=0;
 for(let i=0;i<39;i++){t+=.05;s.contact(d,.2,.4,.2,.4,390,844,.05,t,0);}
 assert(s.carry);let x=.2;
 for(let i=0;i<4;i++){let n=x+15/390;t+=.05;s.contact(d,x,.4,n,.4,390,844,.05,t,300);x=n;if(i<3)assert(s.carry);}
 assert(!s.carry);
 s.reset();assert(!s.carry);
});

test('burning cut travels 3.375x faster than original while fast movement still exits',()=>{
 assert.equal(SAW_SLOW,236.25);assert.equal(SAW_FAST,405);
 const d=new SawDamage(),s=new SawStroke(),w=390,h=844;let t=0,x=.2;
 for(let i=0;i<39;i++){t+=.05;s.contact(d,x,.4,x,.4,w,h,.05,t,0);}
 assert(s.carry);
 for(let i=0;i<20;i++){const n=x+236.25*.05/w;t+=.05;const cuts=s.contact(d,x,.4,n,.4,w,h,.05,t,236.25);assert(s.carry);assert(cuts.every(c=>c.stage===4));x=n;}
 const n=x+406*.05/w;t+=.05;s.contact(d,x,.4,n,.4,w,h,.05,t,406);assert(!s.carry);
});

test('pointer speed uses real event interval across slower mobile frames',()=>{
 for(const elapsed of [1/120,1/60,1/30,.05,.08,.10]){
  const speed=sawMoveSpeed(220*elapsed,elapsed);
  assert(Math.abs(speed-220)<1e-8);assert(speed<SAW_SLOW);
 }
 assert(sawMoveSpeed(45,.10)>SAW_FAST);
 assert.equal(sawMoveSpeed(45,2),450,'A long idle pause cannot mask a quick jump');
 assert(Number.isFinite(sawMoveSpeed(1,0)));
});
