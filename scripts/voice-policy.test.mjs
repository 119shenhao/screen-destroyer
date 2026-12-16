import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SoundBank} from '../src/sound-bank.ts';
import {Bucket} from '../src/voice-policy.ts';
import {fixture} from './audio-fixture.mjs';
test('hard ceiling including fades, priority, delayed callbacks and tier hysteresis',()=>{
 const f=fixture(),pcm=[new Float32Array(4)];
 const bank=new SoundBank({coin:pcm,shot:pcm,'growth-strain':pcm,'ui-new':pcm},24000);
 bank.play('coin');bank.play('shot');bank.unlock();
 const coin=f.nodes[0];
 bank.loop('motor','shot',1);const late=f.nodes[1].onended;
 bank.stopLoop('motor');bank.loop('motor','shot',1);
 assert.equal(bank.snapshot().fading,1);
 for(let i=0;i<15;i++)bank.play('growth-strain');
 assert.equal(f.active.size,12);
 bank.play('ui-new');bank.play('shot');
 assert.equal(bank.snapshot().counts[4].stolen,2);
 for(let i=0;i<40;i++)bank.play('shot');
 late();assert(bank.isLooping('motor'));
 bank.play('growth-strain');assert(f.active.has(coin));
 bank.play('coin');assert.equal(f.peak,12);
 let t=1;
 for(const limit of [8,6]){
  for(let i=0;i<31;i++)bank.frame(t+=40);
  assert.equal(bank.limit,limit);assert.equal(f.active.size,limit);assert(f.active.has(coin));
 }
 for(let i=0;i<640;i++)bank.frame(t+=16);
 assert.equal(bank.limit,12);
 bank.background();assert.equal(f.active.size,0);bank.foreground();
 bank.play('shot');bank.mute(true);assert.equal(f.active.size,0);
});
test('bounded representatives',()=>{
 const b=new Bucket(3,x=>x);
 for(let i=0;i<500;i++)b.add(i);
 assert.deepEqual(b.items,[499,498,497]);assert.equal(b.count,500);
 b.clear();assert.equal(b.count,0);
});
