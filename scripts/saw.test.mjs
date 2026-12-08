import test from 'node:test';
import assert from 'node:assert/strict';
import {SawDamage,sawStage,sawShake,sawFleck} from '../src/saw.ts';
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
