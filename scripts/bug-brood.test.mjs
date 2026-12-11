import test from 'node:test';
import assert from 'node:assert/strict';
import {broodPlan,MAX_AUTO_BUGS} from '../src/bug-brood.ts';
import {BugScene,spawnBug,killBug,panicLevel} from '../src/bugs.ts';
const w=390,h=844;
function parent(s,size=48,x=195,y=400){const b=spawnBug(w,h,4,2,{x,y});b.size=size;b.angle=0;b.shape=1;s.bugs.push(b);return b;}
function advance(s,n=25){for(let i=0;i<n;i++)s.advance(.02,w,h);}
test('exact probability boundaries, count ranges, both child bands and cause allowlist',()=>{
 for(const cause of ['hammer','gun','mechanical','blast']){
  assert.equal(broodPlan(48,cause,()=>.6999).length,7);assert.equal(broodPlan(48,cause,()=>.7).length,0);
  assert.equal(broodPlan(39,cause,()=>.3999).length,4);assert.equal(broodPlan(39,cause,()=>.4).length,0);
 }
 for(const cause of ['fire','laser','electric','acid','freeze','unknown',undefined])assert.equal(broodPlan(48,cause,()=>0).length,0);
 for(const size of [17,23,24,30,31,36])assert.equal(broodPlan(size,'hammer',()=>0).length,0);
 for(const [size,min,max] of [[37,3,5],[43,5,8]]){
  let i=0;const plan=broodPlan(size,'gun',()=>i++===0?0:.9999);assert.equal(plan.length,max);assert(plan.every(p=>p.band===1));
  const low=broodPlan(size,'gun',()=>0);assert.equal(low.length,min);assert(low.every(p=>p.band===0));assert(low[0].delay>0);assert.equal(low.at(-1).delay,.30);
 }
});
test('hammer death schedules once, children arrive over .3s, escape radially, no recursion or corpse replay',()=>{
 const s=new BugScene(()=>.1),b=parent(s);assert(s.strike(204,400,()=>.5,13));
 assert.equal(s.squashed,1);assert.equal(s.broodEvents,1);assert.equal(s.broodPending,5);assert.equal(s.bugs.length,0);
 s.strike(195,400,()=>.5);assert.equal(s.broodEvents,1);
 s.advance(.02,w,h);assert.equal(s.bugs.length,0);s.advance(.02,w,h);assert.equal(s.bugs.length,1);
 advance(s,16);assert.equal(s.broodPending,0);assert.equal(s.broodBorn,5);
 assert(s.bugs.every(c=>c.size>=17&&c.size<=23&&c.palette===b.palette&&panicLevel(c)>0&&c.x>=0&&c.x<=w&&c.y>=0&&c.y<=h));
 assert(new Set(s.bugs.map(c=>Math.round((c.escapeAngle??0)*10))).size>=4);
 for(const c of s.bugs){c.deathCause='hammer';killBug(c);c.air=undefined;}advance(s,20);assert.equal(s.broodEvents,1);assert.equal(s.broodBorn,5);
});
test('airborne deaths wait for landing, including a repeated blast, then settle exactly once',()=>{
 const s=new BugScene(()=>.1),b=parent(s);
 s.blast(b.x,b.y,1,()=>.5);assert(b.dead&&b.air);assert.equal(s.broodEvents,0);
 s.advance(.05,w,h);s.blast(b.x,b.y-(b.air?.z??0)*.78,1,()=>.5);
 assert.equal(s.squashed,1);assert.equal(s.broodEvents,0);
 for(let i=0;i<400&&b.air;i++){assert.equal(s.broodBorn,0);s.advance(.02,w,h);}
 assert(!b.air);assert.equal(s.broodEvents,1);advance(s,25);assert.equal(s.broodBorn,5);assert.equal(s.squashed,1);
});
test('actual fatal fire overrides previous mechanical injury; direct thermal, acid and electrical deaths do not spawn',()=>{
 for(const cause of ['fire','laser','acid','electric']){
  const s=new BugScene(()=>0),b=parent(s);b.deathCause='mechanical';
  if(cause==='fire')s.field('flamethrower',b.x,b.y,42,2);
  else if(cause==='electric'){for(let i=0;i<30&&!b.dead;i++)s.electrocute(b.x,b.y);}
  else s.field(cause,b.x,b.y,42,2);
  assert(b.dead);assert.equal(b.deathCause,cause);advance(s,30);assert.equal(s.broodBorn,0);assert.equal(s.broodEvents,0);
 }
 const s=new BugScene(()=>0),b=parent(s);s.field('freeze',b.x,b.y,42,2);advance(s,20);assert(!b.dead);assert.equal(s.broodEvents,0);
});
test('delayed mechanical death uses its actual cause, reset cancels pending births, cap preserves whole brood',()=>{
 const s=new BugScene(()=>0),b=parent(s,39);b.deathCause='mechanical';b.injury={remaining:.01,total:.01,headless:false,steer:0,nextTurn:1};
 s.advance(.02,w,h);assert.equal(s.broodPending,3);assert.equal(s.squashed,1);s.reset();advance(s);assert.equal(s.broodBorn,0);assert.equal(s.bugs.length,0);
 const crowded=new BugScene(()=>0);for(let i=0;i<MAX_AUTO_BUGS-2;i++)parent(crowded,20,30,30);
 const large=parent(crowded);large.deathCause='gun';killBug(large);advance(crowded);assert.equal(crowded.broodEvents,0);assert.equal(crowded.broodBorn,0);
});
