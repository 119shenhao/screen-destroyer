import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BugMixer,bugSamples,family,profiles} from '../src/bug-audio.ts';
import {SoundBank} from '../src/sound-bank.ts';
import {BugScene,spawnBug} from '../src/bugs.ts';
import {species} from '../src/creatures.ts';
import '../src/fauna.ts';
import {fixture} from './audio-fixture.mjs';

const samples=bugSamples(24000);
test('species, weapon profiles and two-copy memory budget',()=>{
 assert(species.size>=23);
 assert.equal(new Set([...species.values()].map(family)).size,6);
 assert.equal(family(),1);
 assert.equal(Object.keys(samples).length,Object.keys(profiles).length*6);
 for(const rate of [24000,48000]){
  const pcm=rate===24000?samples:bugSamples(rate);
  let bytes=0;
  for(const [a] of Object.values(pcm)){
   assert(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
   assert(a.some(v=>Math.abs(v)>.1));
   bytes+=a.byteLength;
  }
  assert(bytes*2<=8*1024*1024);
 }
});
function setup(){
 const events=[];
 const s=new BugScene(()=>0,{death(){},brood(){}});
 const b=spawnBug(390,844,0,0,{x:100,y:100});
 Object.assign(b,{id:1,angle:0,size:18});
 s.bugs=[b];s.feedback=(b,outcome,source,strength,origin)=>events.push({outcome,source,strength,id:origin?.id});
 return {b,s,events};
}
for(const source of ['smg','shotgun','saw','drill','hammer','bomb','laser','tesla','acid','freeze','flamethrower']){
 test(source+' contact is sourced once from the actual attack',()=>{
  const {s,events}=setup();
  const r=s.damageEngine.resolve({source,x:100,y:100,radius:35,amount:3},1,()=>.5);
  assert.equal(events.length,1);
  assert.equal(events[0].source,source);assert.equal(events[0].id,r.id);
  assert.equal(events[0].outcome,r.deaths.length?'death':'hit');
  if(source==='freeze')assert.equal(r.deaths.length,0);
 });
}
test('actual brood and debris never repeat the lethal event',()=>{
 const {b,s,events}=setup();b.size=47;
 s.damageEngine.resolve({source:'hammer',x:100,y:100},4,()=>.5);
 s.damageEngine.resolve({source:'smg',x:100,y:100});
 assert.deepEqual(events.map(e=>e.outcome),['death','brood','remnant']);
});
test('delayed death retains the original source after switching',()=>{
 const {b,s,events}=setup();
 b.fatalOrigin={source:'saw',generation:1,id:8,time:0};b.deathCause='mechanical';
 b.injury={remaining:.03,total:1,steer:0,nextTurn:1};
 s.damageEngine.resolve({source:'hammer',x:350,y:600});
 assert.equal(events.length,0);
 s.advance(.05,390,844);s.advance(.05,390,844);
 assert.deepEqual(events,[{outcome:'death',source:'saw',strength:1,id:8}]);
});
test('500 simultaneous deaths, admission under weapon pressure and restart',()=>{
 const f=fixture(),bank=new SoundBank({...samples,shot:samples['bug-smg-0'],coin:samples['bug-hammer-0']},24000);
 const m=new BugMixer(bank);bank.unlock();
 for(let i=0;i<500;i++)m.feedback({size:17+i%32},'death','bomb',1);
 assert.equal(m.snapshot().candidates,3);
 m.frame(performance.now()+70);
 assert.equal(m.snapshot().merged[0],497);assert.equal(f.active.size,3);
 for(let j=0;j<12;j++)bank.play('shot');
 assert.equal(bank.snapshot().counts[2].stolen,3);
 bank.play('coin');assert.equal(f.peak,12);
 m.feedback({size:20},'hit','acid',.4);bank.resetRound();
 assert.equal(m.snapshot().candidates,0);assert.equal(f.active.size,1);
 bank.background();assert.equal(f.active.size,0);
 bank.foreground();m.feedback({size:25},'hit','laser',.1);
 bank.mute(true);assert.equal(m.snapshot().candidates,0);
});
test('light and serious injury, logical size and frozen rates',()=>{
 const f=fixture(),bank=new SoundBank(samples,24000),m=new BugMixer(bank);
 bank.unlock();
 for(const [size,strength,cold,source] of [[18,.1,0,'saw'],[48,1,0,'drill'],[48,1,1,'smg']]){
  m.feedback({size,cold},'hit',source,strength);
  m.frame(performance.now()+55);
 }
 assert(f.nodes[0].playbackRate.value>f.nodes[1].playbackRate.value);
 assert(f.nodes[2].playbackRate.value>f.nodes[1].playbackRate.value);
});
test('continued burning and residual acid deliver only the real death cue',()=>{
 for(const source of ['acid','flamethrower']){
  const {b,s,events}=setup();
  s.damageEngine.resolve({source,x:100,y:100,radius:30,amount:.1});
  if(source==='acid')b.acidDamage=1.399;
  else b.thermal=1.399;
  assert.equal(b.dead,undefined);
  s.advance(.05,390,844);s.advance(.05,390,844);
  assert.deepEqual(events.map(e=>[e.outcome,e.source]),[['hit',source],['death',source]]);
 }
});
test('one shared ambient slot yields to contacts and is disabled after a downgrade',()=>{
 const f=fixture(),bank=new SoundBank(samples,24000),m=new BugMixer(bank);bank.unlock();
 m.ambient(false);m.ambientAt=1;m.ambient(true);m.ambient(false);
 assert.equal(bank.snapshot().counts[5].played,1);
 for(let k=0;k<33;k++)bank.frame(1+k*41);
 m.ambientAt=1;m.ambient(false);
 assert.equal(bank.limit,8);assert.equal(f.active.size,0);
});
test('same species, different severity changes gain, limb data and size change tone',()=>{
 const levels=[];
 const bank={ready:true,limit:12,frame(){},contact(...args){levels.push(args);}};
 const m=new BugMixer(bank);
 const b={size:36,species:species.get('roach')};
 const now=performance.now();
 for(const [i,strength] of [.12,.95,.95].entries()){
  m.feedback(b,'hit','hammer',strength,undefined,i===2?[0,0,0,.9]:[0,.6,0,0]);
  m.frame(now+60+i*90);
 }
 assert.equal(levels.length,3);assert(levels[1][1]>levels[0][1]);
 assert.notEqual(levels[2][0],levels[0][0]);
});
