import test from 'node:test';
import assert from 'node:assert/strict';
import {DEATH_KINDS,chooseDeath,deathPose,deathLimb,advanceDeath} from '../src/bug-death.ts';
import {BugScene,killBug} from '../src/bugs.ts';
test('all six outcomes appear with seeded draws, have bounded times and stop moving',()=>{
 const found=new Set();
 for(let i=0;i<60;i++){
  const a=chooseDeath('unknown',()=> (i+.5)/60);found.add(a.kind);
  assert(a.duration>=.3&&a.duration<=3);
  assert(deathPose(a,0).activity>0);
  assert.equal(deathPose(a,a.duration+.1).activity,0);
  for(let k=3;k<=10;k++){const l=deathLimb(a,a.duration+.1,k);assert.equal(Math.abs(l.swing),0);assert.equal(Math.abs(l.flex),0);}
 }
 assert.deepEqual([...found].sort(),[...DEATH_KINDS].sort());
});
test('limbs have distinct phases, frozen poses stay still, ground motion ends and is bounded',()=>{
 const a=chooseDeath('fire',()=>.12);assert.equal(a.kind,'flip');
 assert(new Set(Array.from({length:6},(_,i)=>deathLimb(a,.2,i+3).swing)).size>4);
 assert(Math.cos(deathPose(a,a.duration).roll)<0);
 const frozen=chooseDeath('fire',()=>.5,true);assert.equal(deathPose(frozen,0).activity,0);assert.equal(deathPose(frozen,0).roll,0);
 for(const kind of DEATH_KINDS){
  const m={x:389,y:843,angle:0,size:36,age:0,death:{...a,kind}};
  for(let i=0;i<80;i++){const prev=m.age;m.age+=.05;advanceDeath(m,prev,390,844);}
  const end=[m.x,m.y,m.angle];m.age+=.05;advanceDeath(m,m.age-.05,390,844);assert.deepEqual([m.x,m.y,m.angle],end);
  assert(m.x>=0&&m.x<=390&&m.y>=0&&m.y<=844);
 }
});
test('grounded thermal death creates one animation and transfers remaining fire; hammer stays crushed',()=>{
 const s=new BugScene(),b=s.place(100,200,390,844);s.field('flamethrower',100,200,42,.12);b.thermal=1.39;s.advance(.05,390,844);
 assert(b.dead);assert.equal(s.squashed,1);const m=s.marks[0];assert(m.death);assert.equal(m.burn,b.burn);
 const choice=m.death;for(let i=0;i<20;i++)s.advance(.05,390,844);assert.equal(m.death,choice);assert.equal(s.squashed,1);
 s.reset();const c=s.place(100,200,390,844);c.size=20;s.strike(100,200,()=>.5);assert.equal(s.marks[0].body,'full');assert.equal(s.marks[0].death,undefined);
});
test('airborne death starts ground animation only after landing',()=>{
 const s=new BugScene(()=>1),b=s.place(200,400,390,844);b.air={z:40,vz:40,vx:0,vy:0,spin:0,roll:0,bounces:0,blast:true};b.deathCause='blast';killBug(b);s.advance(.05,390,844);assert.equal(s.marks.length,0);
 for(let i=0;i<200&&s.bugs.length;i++)s.advance(.016,390,844);
 assert.equal(s.bugs.length,0);assert(s.marks[0].death);assert.equal(s.marks[0].age,0);
});
