import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/game-world.ts';
import { GameClock } from '../src/game-clock.ts';

function fixture() {
  const world = new GameWorld(()=>0, new GameClock());
  const opened=[], births=[];
  const ports = {
    width:780,height:1688,population:{total:2,hidden:0},
    coverage:{count:0,complete:false,fraction:0,outlet:()=>({x:10,y:20,angle:1,size:0})},
    open(x,y,r){opened.push([x,y,r]); this.coverage.count++; this.coverage.fraction=.01;},
    emerge(...args){births.push(args);}
  };
  return {world,opened,births,ports};
}

test('first death uses normalized CSS coordinates, one opening and logical outlet',()=>{
  const {world,opened,births,ports}=fixture();
  world.death(390,422);world.death(5,5);
  world.settle(0,ports);
  assert.equal(world.kills,2);
  assert.equal(opened.length,1);
  assert.deepEqual(opened[0].slice(0,2),[.5,.25]);
  world.settle(.5,ports);
  assert.deepEqual(births.map(b=>b.slice(0,2)),[[20,40]]);
});
test('pause, same-frame breach, cleanup and one-shot completion',()=>{
  const {world,opened,ports}=fixture();
  world.clock.pause(0);
  world.death(4,5);
  ports.coverage.complete=true;
  world.settle(1,ports);assert.equal(world.kills,0);
  world.clock.resume(10);
  world.settle(1,ports);
  assert.equal(world.manualAllowed,false);
  assert.equal(opened.length,0);
  ports.population.total=0;
  assert.deepEqual(world.settle(2,ports),{type:'completed',generation:1,kills:1});
  assert.equal(world.settle(3,ports),undefined);
});
test('NEW invalidates delayed contacts, death and hatch queues',()=>{
  const {world,ports,births}=fixture();
  const delayed=world.guard(world.death);
  delayed(10,20);world.settle(0,ports);
  assert.ok(world.round.pending);
  world.death(20,30);world.brood([{band:0,delay:0}],1);
  assert.equal(world.reset().generation,2);
  ports.coverage.count=0;delayed(10,20);world.settle(100,ports);
  assert.equal(world.kills+world.round.pending+births.length,0);
});
