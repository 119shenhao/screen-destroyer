import test from 'node:test';
import assert from 'node:assert/strict';
import {igniteBody,advanceBodyBurn,extinguishBody,bodyFirePower,bodySmokePower,renderBodyFlame,BODY_HEAT_RATE} from '../src/bug-burn.ts';
import {BugScene} from '../src/bugs.ts';
test('body flame lasts 1–2 seconds, then smoke persists separately and no heat is added',()=>{
 const b=igniteBody(undefined,()=>.5);assert.equal(b.remaining,1.5);assert.equal(b.smokeDuration,1.5);
 assert.equal(advanceBodyBurn(b,.75),.75*BODY_HEAT_RATE);assert.ok(bodyFirePower(b)>0&&bodySmokePower(b)>0);
 assert.equal(advanceBodyBurn(b,.75),.75*BODY_HEAT_RATE);assert.equal(bodyFirePower(b),0);assert.equal(b.smoke,1.5);
 assert.equal(advanceBodyBurn(b,.6),0);assert.ok(bodySmokePower(b)>0);advanceBodyBurn(b,1);assert.equal(bodySmokePower(b),0);
 assert.equal(igniteBody(undefined,()=>0).duration,1);assert.equal(igniteBody(undefined,()=>1).duration,2);
});
test('recontact refreshes without stacking independent fire timers and cold extinguishes',()=>{
 const b=igniteBody(undefined,()=>.6);advanceBodyBurn(b,.5);assert.equal(igniteBody(b,()=>0),b);assert.equal(b.remaining,1.6);
 extinguishBody(b);assert.equal(bodyFirePower(b),0);assert.ok(bodySmokePower(b)>0);assert.equal(advanceBodyBurn(b,.1),0);
});
test('direct spray or real fire contact ignites a moving insect, causes residual heat, then ends',()=>{
 for(const kind of ['flamethrower','fire']){
  const s=new BugScene(),b=s.place(100,200,390,844);
  if(kind==='fire')s.burnSources([{x:100,y:200,radius:20,strength:1}],.085);else s.field(kind,100,200,42,.12);
  assert.ok(b.burn&&bodyFirePower(b.burn)>0);const before=b.thermal;
  b.x=300;b.y=600;
  for(let i=0;i<12;i++)s.advance(.05,390,844);
  assert.ok(b.thermal>before);assert.ok(s.electricSmoke.puffs.length>0);assert.ok(b.burn.remaining>0);
  for(let i=0;i<30;i++)s.advance(.05,390,844);
  assert.equal(bodyFirePower(b.burn),0);assert.ok(!b.dead);const heat=b.thermal;
  for(let i=0;i<80;i++)s.advance(.05,390,844);
  assert.equal(bodySmokePower(b.burn),0);assert.ok(b.thermal<=heat);assert.equal(s.electricSmoke.puffs.length,0);
  s.reset();assert.equal(s.bugs.length,0);assert.equal(s.electricSmoke.puffs.length,0);
 }
});
test('fire death counted once; exact remaining burn timer moves to corpse',()=>{
 const s=new BugScene(),b=s.place(100,200,390,844);s.field('flamethrower',100,200,42,.12);b.thermal=1.39;
 const remaining=b.burn.remaining;s.advance(.05,390,844);assert.ok(b.dead);assert.equal(s.squashed,1);
 assert.equal(s.bugs.length,0);const corpse=s.marks[0];assert.equal(corpse.burn,b.burn);assert.ok(Math.abs(corpse.burn.remaining-(remaining-.05))<1e-8);
 for(let i=0;i<100;i++)s.advance(.05,390,844);assert.equal(s.squashed,1);assert.equal(s.marks.length,0);
});
test('laser-only heat and harmless smoke do not ignite; freezing puts out body fire',()=>{
 const s=new BugScene(),b=s.place(100,200,390,844);
 s.field('laser',100,200,8,.22);assert.equal(b.burn,undefined);
 s.burnSources([{x:100,y:200,radius:20,strength:0}],.085);assert.equal(b.burn,undefined);
 s.field('flamethrower',100,200,42,.12);s.field('freeze',100,200,32,.12);
 assert.equal(bodyFirePower(b.burn),0);assert.ok(bodySmokePower(b.burn)>0);
});
test('cached flame raster varies over time and fades to transparent edges',()=>{
 const a=new Uint8ClampedArray(48*64*4),b=new Uint8ClampedArray(a.length);
 renderBodyFlame(a,0);renderBodyFlame(b,6);assert.notDeepEqual(a,b);
 assert(a.some((v,i)=>i%4===3&&v>150));
 for(let y=0;y<64;y++){assert.equal(a[(y*48)*4+3],0);assert.equal(a[(y*48+47)*4+3],0);}
});
