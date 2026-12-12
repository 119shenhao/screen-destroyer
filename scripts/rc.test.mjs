import assert from 'node:assert/strict';
import test from 'node:test';
import '../src/fauna.ts';
import {species} from '../src/creatures.ts';
import {BugScene,spawnBug,hitBug,impactCoverage} from '../src/bugs.ts';
import {igniteBody} from '../src/bug-burn.ts';
import {responses} from '../src/attack.ts';

test('all eleven tools x registered species: real hits, finite state, no duplicate death',()=>{
 let n=0;
 for(const def of [...species.values(),species.get('termite').soldier])for(const source of Object.keys(responses)){
  if(['creature','fire'].includes(source))continue;
  const deaths=[],scene=new BugScene(()=>.99,{death:(x,y,e)=>deaths.push(e),brood:()=>{}});
  const b=scene.spawn(390,844,{source:'scene',band:2,species:def,role:def.role,point:{x:120,y:220}});
  b.angle=0;
  const attack={source,x:120,y:220,radius:18,amount:3};
  const r=scene.damageEngine.resolve(attack,1,()=>.5);
  assert.equal(r.affected,1,def.id+'/'+source);
  if(source==='freeze')assert.ok(b.cold>.9&&!b.dead);
  for(let i=0;i<30;i++)scene.advance(.05,390,844);
  assert.ok(Number.isFinite(b.x+b.y+b.phase));
  assert.equal(deaths.length,Number(!!b.dead));n++;
 }
 assert.equal(n,264);
});
test('hit pruning agrees with exact anatomical sampling, including antennae',()=>{
 for(const def of species.values()){
  const b=spawnBug(390,844,4,0,{x:150,y:200},def);
  for(let i=0;i<120;i++){
   const x=150+Math.cos(i)*i,y=200+Math.sin(i)*i;
   assert.equal(hitBug(b,x,y,5),impactCoverage(b,x,y,5).some(v=>v>0));
  }
 }
});
test('spatial contact crosses bin boundaries and does not ignite distant or hidden insects',()=>{
 const scene=new BugScene();
 for(let i=0;i<40;i++){
  const b=scene.place(10+(i%2)*3,50+Math.floor(i/2)*36,390,844);
  b.size=15;if(i%4===0)b.burn=igniteBody(undefined,()=>.5);
 }
 scene.bugs[5].escape={state:'hidden',remaining:8};
 scene.advance(.01,390,844);
 assert.equal(scene.fireTransfers,9);
 assert.ok(!scene.bugs[5].burn&&!scene.bugs[3].burn);
});
test('600 simulated seconds: registered species, predation, replacement and reset',()=>{
 let seed=81723,deaths=0;
 const original=Math.random;
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 try{
  const s=new BugScene(Math.random,{death:()=>{deaths++;},brood:()=>{}});
  const list=[...species.values()];
  let i=0,peak=0;
  for(let frame=0;frame<12000;frame++){
   while(s.bugs.length<90)s.spawn(390,844,{source:'scene',species:list[i++%list.length],band:i%5});
   s.advance(.05,390,844);peak=Math.max(peak,s.marks.length);
   if(frame%100===0)for(const b of s.bugs)assert.ok(Number.isFinite(b.x+b.y+b.angle+b.phase));
  }
  assert.equal(s.created,s.population.total+deaths);
  assert.ok(s.ecology.attacks>0&&deaths>0&&peak<500);
  console.log('RC_STATS',JSON.stringify({seconds:600,created:s.created,attacks:s.ecology.attacks,deaths,peak}));
  s.reset();assert.equal(s.created+s.bugs.length+s.marks.length+s.ecology.attacks,0);
 }finally{Math.random=original;}
});
test('H5 storage and vibration dispatch for Android and iOS mocks',async()=>{
 const calls=[];
 globalThis.window={};
 try{
  const {AppBridge}=await import('../src/app-bridge.ts');
  window.jsbridge_android={getKeyValue:k=>k,vibrate:n=>calls.push(n)};
  assert.equal(await AppBridge.getKeyValue('A'),'A');AppBridge.vibrate(11);
  delete window.jsbridge_android;
  window.jsbridge_ios={storage:async(op,k)=>op+k,vibrate:n=>calls.push(n)};
  assert.equal(await AppBridge.getKeyValue('B'),'getKeyValueB');AppBridge.vibrate(12);
  assert.deepEqual(calls,[11,12]);
 }finally{delete globalThis.window;}
});
