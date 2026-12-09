import test from 'node:test';
import assert from 'node:assert/strict';
import {scrollGeometry,hintOffset,arrowTarget,HINT_DISTANCE,HINT_DURATION} from '../src/weapon-scroll.ts';
test('overflow arrows and thumb reflect actual native scroll position',()=>{
 const a=scrollGeometry(390,1224,0),b=scrollGeometry(390,1224,400),c=scrollGeometry(390,1224,834);
 assert.equal(a.previous,false);assert.equal(a.next,true);assert.equal(a.left,0);
 assert.equal(b.previous,true);assert.equal(b.next,true);assert.ok(b.left>a.left);
 assert.equal(c.next,false);assert.equal(c.previous,true);assert.ok(Math.abs(c.left+c.width-1)<1e-10);
 assert.equal(scrollGeometry(1300,1224,0).overflow,false);
 assert.equal(scrollGeometry(0,1224,0).overflow,false);
 assert.equal(scrollGeometry(390,1224,-20).x,0);assert.equal(scrollGeometry(390,1224,900).x,834);
});
test('arrows move a bounded distance and clamp to edges',()=>{
 assert.equal(arrowTarget(390,1224,0,1),224);assert.equal(arrowTarget(390,1224,50,-1),0);
 assert.equal(arrowTarget(390,1224,800,1),834);assert.equal(arrowTarget(1300,1224,0,1),0);
});
test('first-use hint moves 44px at most and returns to the origin',()=>{
 assert.equal(hintOffset(0,1000),0);
 assert.equal(hintOffset(HINT_DURATION/2,1000),HINT_DISTANCE);
 assert.ok(hintOffset(HINT_DURATION,1000)<1e-10);
 assert.ok(hintOffset(HINT_DURATION/2,12)<=12);
 assert.equal(hintOffset(100,0),0);
});
