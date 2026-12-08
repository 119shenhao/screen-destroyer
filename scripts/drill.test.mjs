import test from 'node:test';
import assert from 'node:assert/strict';
import {DrillDamage,drillStage,drillHeat,drillShake} from '../src/drill.ts';
import {fireParticle,advanceFire,fireEnvelope,fireColor} from '../src/fire-particles.ts';
import {drillSamples} from '../src/drill-audio.ts';
test('drill accumulates four stages, revisiting retains depth and reset clears',()=>{
 const d=new DrillDamage();for(let j=0;j<6;j++)d.contact(.3,.4,390,844,.05);assert.equal(d.stage,2);
 for(let j=0;j<12;j++)d.contact(.3,.4,390,844,.05);assert.equal(d.stage,3);
 for(let j=0;j<15;j++)d.contact(.3,.4,390,844,.05);assert.equal(d.stage,4);assert.equal(d.holes.length,1);
 const depth=d.holes[0].depth;d.contact(.7,.4,390,844,.05);assert.equal(d.holes.length,2);assert.equal(d.holes[0].depth,depth);d.reset();assert.equal(d.stage,0);assert.equal(d.holes.length,0);
});
test('material loops are bounded and distinct',()=>{const a=['drill-motor','drill-glass','drill-board','drill-bug'].map(k=>drillSamples(24000,k,()=>.7));for(const v of a){assert(v.every(n=>Number.isFinite(n)&&Math.abs(n)<=1));assert(v.some(n=>Math.abs(n)>.06));assert.equal(v[0],0);assert.equal(v.at(-1),0);}assert.notDeepEqual(a[0],a[1]);assert.equal(drillStage(0),0);});

test('board contact smokes first, only prolonged boring ignites, heat thresholds are ordered',()=>{
 assert.equal(drillHeat(1.49),'none');assert.equal(drillHeat(1.5),'smoke');assert.equal(drillHeat(2.64),'smoke');assert.equal(drillHeat(2.65),'fire');
 const d=new DrillDamage();for(let j=0;j<31;j++)d.contact(.5,.5,390,844,.05);assert.equal(drillHeat(d.holes[0].depth),'smoke');
 for(let j=0;j<24;j++)d.contact(.5,.5,390,844,.05);assert.equal(drillHeat(d.holes[0].depth),'fire');
});
test('drill shake follows motor speed and board resistance',()=>{
 const a=drillShake(.123,0,4),b=drillShake(.123,1,2),c=drillShake(.123,1,4);
 assert.equal(Math.hypot(a.x,a.y),0);assert.equal(a.scale,1);assert(Math.hypot(c.x,c.y)>Math.hypot(b.x,b.y));assert(c.scale<1.03);
});

test('fire particles rise, cool and expire with smooth opacity',()=>{
 const p=fireParticle(150,390,1,()=>.5),y=p.y;assert(p.vy<0);assert(advanceFire(p,.1));assert(p.y<y);
 assert.equal(fireEnvelope(0),0);assert(fireEnvelope(.2)>.8);assert(fireEnvelope(.8)<.4);assert.equal(fireEnvelope(1),0);
 assert.equal(advanceFire(p,p.life),false);
});

test('combustion color cools continuously from pale hot core to dark red edge',()=>{const cold=fireColor(0),hot=fireColor(1),mid=fireColor(.5);assert(hot[1]>mid[1]&&mid[1]>cold[1]);assert(hot[2]>mid[2]&&mid[2]>cold[2]);assert(fireColor(.501).every((v,i)=>Math.abs(v-mid[i])<=2));});
