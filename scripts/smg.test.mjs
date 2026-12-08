import test from 'node:test';
import assert from 'node:assert/strict';
import {ShotDamage,shotSamples} from '../src/smg.ts';
test('shot damage clusters nearby hits while preserving distant holes and resets',()=>{
 const d=new ShotDamage(),first=d.impact(.3,.4,390,844);
 assert.equal(first.hits,1);assert.equal(d.holes.length,1);
 for(let j=0;j<3;j++)d.impact(.31,.4,390,844);
 assert.equal(first.hits,4);assert.equal(d.stage,4);
 d.impact(.8,.5,390,844);assert.equal(d.holes.length,2);assert.equal(d.shots,5);
 d.reset();assert.equal(d.holes.length,0);assert.equal(d.shots,0);assert.equal(d.stage,0);
});
test('shot audio is finite bounded and non-silent',()=>{
 const s=shotSamples(44100),other=shotSamples(44100);
 assert(s.every(n=>Number.isFinite(n)&&Math.abs(n)<=1));assert(s.some(n=>Math.abs(n)>.2));assert.notDeepEqual(s,other);
});
