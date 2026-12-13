import test from 'node:test';
import assert from 'node:assert/strict';
import {broodPlan} from '../src/bug-brood.ts';
import {BugScene,spawnBug,killBug} from '../src/bugs.ts';
const w=390,h=844;
function parent(s,size=48,x=195,y=400){const b=spawnBug(w,h,4,2,{x,y});b.size=size;b.angle=0;b.shape=1;s.bugs.push(b);return b;}
function advance(s,n=25){for(let i=0;i<n;i++)s.advance(.02,w,h);}
test('exact probability boundaries, count ranges, both child bands and cause allowlist',()=>{
 for(const cause of ['hammer','gun','mechanical','blast']){
  for(const size of [43,48,49])for(const roll of [0,.8499,.85,.999999]){
   const plan=broodPlan(size,cause,()=>roll);
   assert(plan.length>=5&&plan.length<=8);
  }
  assert.equal(broodPlan(39,cause,()=>.6999).length,5);assert.equal(broodPlan(39,cause,()=>.70).length,0);
 }
 for(const cause of ['fire','laser','electric','acid','freeze','unknown',undefined])assert.equal(broodPlan(48,cause,()=>0).length,0);
 for(const size of [17,23,24,30,31,36])assert.equal(broodPlan(size,'hammer',()=>0).length,0);
 for(const [size,min,max] of [[37,3,5],[43,5,8]]){
  let i=0;const plan=broodPlan(size,'gun',()=>i++===0?0:.9999);assert.equal(plan.length,max);assert(plan.every(p=>p.band===1));
  const low=broodPlan(size,'gun',()=>0);assert.equal(low.length,min);assert(low.every(p=>p.band===0));assert(low.every(p=>!('delay' in p)));
 }
});
function observe(random=()=>.1) {
 const deaths=[], broods=[];
 const scene=new BugScene(random,{death:(x,y)=>deaths.push({x,y}),brood:(children,palette,x,y,parentSize)=>broods.push({children,palette,x,y,parentSize})});
 return {scene,deaths,broods};
}
test('hammer classifies the death once; corpse replay and child deaths do not schedule a second brood',()=>{
 const {scene:s,deaths,broods}=observe(),b=parent(s);
 assert(s.strike(204,400,()=>.5,13));
 assert.equal(deaths.length,1);assert.equal(broods.length,1);
 assert.equal(broods[0].children.length,5);assert.equal(broods[0].palette,b.palette);
 s.strike(195,400,()=>.5);assert.equal(broods.length,1);
 for (const child of broods[0].children) {
  const bug=spawnBug(w,h,child.band,b.palette);s.bugs.push(bug);
  bug.deathCause='hammer';killBug(bug);
 }
 advance(s);
 assert.equal(deaths.length,6);assert.equal(broods.length,1);
});
test('airborne deaths count at the lethal hit; mechanical brood eligibility waits for landing',()=>{
 const {scene:s,deaths,broods}=observe(),b=parent(s);
 s.blast(b.x,b.y,1,()=>.5);assert(b.dead&&b.air);assert.equal(broods.length,0);assert.equal(deaths.length,1);
 s.advance(.05,w,h);s.blast(b.x,b.y-(b.air?.z??0)*.78,1,()=>.5);
 for(let i=0;i<400&&b.air;i++){assert.equal(broods.length,0);s.advance(.02,w,h);}
 assert(!b.air);assert.equal(broods.length,1);assert.equal(broods[0].children.length,5);assert.equal(deaths.length,1);
});
test('actual fatal fire overrides an earlier mechanical injury; other nonmechanical deaths cannot trigger broods',()=>{
 for(const cause of ['fire','laser','acid','electric']){
  const {scene:s,deaths,broods}=observe(()=>0),b=parent(s);b.deathCause='mechanical';
  if(cause==='fire')s.field('flamethrower',b.x,b.y,42,2);
  else if(cause==='electric'){for(let i=0;i<30&&!b.dead;i++)s.electrocute(b.x,b.y);}
  else s.field(cause,b.x,b.y,42,2);
  assert(b.dead);assert.equal(b.deathCause,cause);advance(s,30);assert.equal(deaths.length,1);assert.equal(broods.length,0);
 }
 const {scene:s,deaths,broods}=observe(()=>0),b=parent(s);s.field('freeze',b.x,b.y,42,2);advance(s,20);
 assert(!b.dead);assert.equal(deaths.length,0);assert.equal(broods.length,0);
});
test('delayed mechanical death requests a surface burst at the actual death position',()=>{
 const {scene:s,broods}=observe(()=>0),b=parent(s,39);b.deathCause='mechanical';b.injury={remaining:.01,total:.01,headless:false,steer:0,nextTurn:1};
 s.advance(.02,w,h);assert.equal(broods.length,1);assert.equal(s.squashed,1);
 const {children,palette,x,y,parentSize}=broods[0];
 assert.equal(x,b.x);assert.equal(y,b.y);assert.equal(parentSize,39);
 assert.equal(s.burstBrood(w,h,children,palette,x,y,parentSize),3);
 assert.equal(s.bugs.length,3);
 assert(s.bugs.every(c=>c.birth==='brood'&&!c.emergence&&!c.escape&&c.flee>0&&c.palette===palette&&Math.hypot(c.x-x,c.y-y)<parentSize*.3));
 assert.equal(new Set(s.bugs.map(c=>c.angle)).size,3);
 const before=s.bugs.map(c=>Math.hypot(c.x-x,c.y-y));
 s.advance(.02,w,h);
 assert(s.bugs.every((c,i)=>Math.hypot(c.x-x,c.y-y)>before[i]));
 // Even an artificially enlarged offspring cannot trigger recursive broods.
 const child=s.bugs[0];child.size=48;child.deathCause='hammer';killBug(child);s.advance(.02,w,h);
 assert.equal(broods.length,1);
 s.reset();assert.equal(s.bugs.length,0);
});
