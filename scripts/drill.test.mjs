import test from 'node:test';
import assert from 'node:assert/strict';
import {DrillDamage,drillStage} from '../src/drill.ts';
import {drillSamples} from '../src/drill-audio.ts';
test('drill accumulates four stages, revisiting retains depth and reset clears',()=>{
 const d=new DrillDamage();for(let j=0;j<6;j++)d.contact(.3,.4,390,844,.05);assert.equal(d.stage,2);
 for(let j=0;j<12;j++)d.contact(.3,.4,390,844,.05);assert.equal(d.stage,3);
 for(let j=0;j<15;j++)d.contact(.3,.4,390,844,.05);assert.equal(d.stage,4);assert.equal(d.holes.length,1);
 const depth=d.holes[0].depth;d.contact(.7,.4,390,844,.05);assert.equal(d.holes.length,2);assert.equal(d.holes[0].depth,depth);d.reset();assert.equal(d.stage,0);assert.equal(d.holes.length,0);
});
test('material loops are bounded and distinct',()=>{const a=['drill-motor','drill-glass','drill-board','drill-bug'].map(k=>drillSamples(24000,k,()=>.7));for(const v of a){assert(v.every(n=>Number.isFinite(n)&&Math.abs(n)<=1));assert(v.some(n=>Math.abs(n)>.06));assert.equal(v[0],0);assert.equal(v.at(-1),0);}assert.notDeepEqual(a[0],a[1]);assert.equal(drillStage(0),0);});
