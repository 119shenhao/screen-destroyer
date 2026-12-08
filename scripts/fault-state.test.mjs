import test from 'node:test';
import assert from 'node:assert/strict';
import {FaultState} from '../src/fault-state.ts';
function seeded(seed=123){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
test('first three hits create no fault, fourth cyan, fifth thick green and magenta row',()=>{
 const f=new FaultState(seeded());
 const hit=n=>f.onImpact(1,n,.46,.43,390,844);
 for(let n=1;n<=3;n++)hit(n);
 assert.equal(f.lines.length,0);
 hit(4);assert.equal(f.lines.length,1);const first=f.lines[0];
 assert.equal(first.color,'#29eaff');assert.equal(first.orientation,'vertical');assert(first.width>=1.35&&first.width<=1.75);
 hit(5);assert.equal(f.lines.length,3);
 assert.strictEqual(f.lines[0],first);assert.equal(f.lines[1].color,'#60ff19');assert(f.lines[1].width>first.width);
 assert.equal(f.lines[2].orientation,'horizontal');assert.equal(f.lines[2].color,'#f326d9');
});
test('continues growing after eighth local hit, preserves old objects, favors vertical',()=>{
 const f=new FaultState(seeded(392));
 for(let n=1;n<=8;n++)f.onImpact(1,n,.5,.5,390,844);
 const old=[...f.lines];const oldJson=JSON.stringify(old);
 for(let n=9;n<=40;n++)f.onImpact(1,n,.5,.5,390,844);
 assert(f.lines.length>old.length);
 assert.equal(JSON.stringify(f.lines.slice(0,old.length)),oldJson);
 assert(f.lines.filter(l=>l.orientation==='vertical').length>f.lines.filter(l=>l.orientation==='horizontal').length);
 assert(f.lines.every(l=>l.position>0&&l.position<1&&l.width>0&&l.width<=3.3));
 const before=f.lines.length;for(let n=1;n<=3;n++)f.onImpact(2,n,.1,.2,390,844);assert.equal(f.lines.length,before);
 f.clear();assert.equal(f.lines.length,0);
});
test('old lines persist even if new impact regions are created',()=>{
 const f=new FaultState(seeded(8));
 f.onImpact(1,4,.5,.5,390,844);const first=f.lines[0];
 for(let i=2;i<30;i++)f.onImpact(i,4,.05+(i%8)*.12,.2,390,844);
 assert.strictEqual(f.lines[0],first);
});

test('each blast creates at most three lines, first vertical, later mostly vertical',()=>{
 const counts=new Set();let vertical=0,horizontal=0;
 const rng=seeded(392);
 for(let i=0;i<2000;i++){
  const f=new FaultState(rng);
  f.onBlast(1,.5,.5,390,844);
  counts.add(f.lines.length);
  assert(f.lines.length<=3);
  if(f.lines.length)assert.equal(f.lines[0].orientation,'vertical');
  vertical+=f.lines.filter(l=>l.orientation==='vertical').length;
  horizontal+=f.lines.filter(l=>l.orientation==='horizontal').length;
 }
 assert.deepEqual([...counts].sort(),[0,1,2,3]);
 assert(vertical>horizontal*5);
 assert(horizontal>0);
});
test('blast adds no more than three new lines and preserves previous lines',()=>{
 const f=new FaultState(seeded(62));
 f.onImpact(1,4,.5,.5,390,844);
 const first=f.lines[0];
 for(let i=2;i<60;i++){
  const before=f.lines.length;
  f.onBlast(i,.5,.5,390,844);
  assert(f.lines.length-before<=3);
  assert.strictEqual(f.lines[0],first);
 }
});
