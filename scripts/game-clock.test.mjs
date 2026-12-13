import test from 'node:test';
import assert from 'node:assert/strict';
import {GameClock,portraitBlocked,tabletPortrait} from '../src/game-clock.ts';
test('portrait pause excludes wall time, including repeated events',()=>{
 const c=new GameClock();assert.equal(c.now(100),100);c.pause(120);c.pause(150);
 assert.equal(c.now(5000),120);c.resume(5120);assert.equal(c.now(5120),120);
 assert.equal(c.now(5220),220);c.resume(6000);assert.equal(c.now(6000),1000);
 c.pause(6100);c.resume(7100);assert.equal(c.now(7100),1100);
});
test('restart confirmation composes with background and portrait pauses',()=>{
 const c=new GameClock();c.pause(100,'restart');c.pause(200,'background');c.pause(300,'portrait');
 c.resume(400,'portrait');assert(c.paused);assert.equal(c.now(500),100);
 c.resume(600,'restart');assert(c.paused);c.resume(800,'background');assert(!c.paused);assert.equal(c.now(900),200);
 c.pause(1000,'restart');c.resume(1500,'restart');assert.equal(c.now(1600),400);
});
test('phone, tablet and landscape use separate viewport policies',()=>{
 assert(!portraitBlocked(390,844));assert(portraitBlocked(844,390));assert(!tabletPortrait(430,932));
 assert(tabletPortrait(820,1180));assert(!tabletPortrait(1180,820));
});
