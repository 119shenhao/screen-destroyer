import test from 'node:test';
import assert from 'node:assert/strict';
import {muzzleFlashAlpha,paintMuzzleFlash} from '../src/muzzle-flash.ts';
test('shared flash is short, fades smoothly and never draws before discharge',()=>{
 assert.equal(muzzleFlashAlpha(-.001),0);assert.equal(muzzleFlashAlpha(0),1);
 assert.equal(muzzleFlashAlpha(.065),0);assert.equal(muzzleFlashAlpha(.035,.07),.5);
 assert.equal(muzzleFlashAlpha(.07,.07),0);
 paintMuzzleFlash(null,.08,.5,1.18,.07);
});
test('shared flash paints the original burst and bright core, with a stable seed',()=>{
 const trace=()=>{const ops=[];const ctx=new Proxy({}, {get:(_,key)=>(...args)=>ops.push([key,...args]),set:(_,key,value)=>{ops.push([key,value]);return true;}});paintMuzzleFlash(ctx,.01,.5,1.18,.07);return ops;};
 const a=trace();assert.deepEqual(a,trace());assert.equal(a.filter(op=>op[0]==='fill').length,2);
 assert(a.some(op=>op[0]==='fillStyle'&&op[1]==='#ffb33d'));
 assert(a.some(op=>op[0]==='fillStyle'&&op[1]==='#fff8cb'));
 assert(a.some(op=>op[0]==='scale'&&op[1]===1.18));assert.equal(a[0][0],'save');assert.equal(a.at(-1)[0],'restore');
});

test('shotgun fan is distinct, forward-only, deterministic and short-lived',async()=>{
 const {shotgunFlashRays,paintShotgunFlash,SHOTGUN_FLASH_DURATION}=await import('../src/muzzle-flash.ts');
 const rays=shotgunFlashRays(.42);assert.deepEqual(rays,shotgunFlashRays(.42));assert.notDeepEqual(rays,shotgunFlashRays(.65));
 assert.equal(rays.length,9);assert.ok(rays.every(r=>Math.cos(r.angle)>0&&r.length>0&&r.width>0));
 assert.ok(rays[0].angle<0&&rays.at(-1).angle>0);assert.equal(muzzleFlashAlpha(SHOTGUN_FLASH_DURATION,SHOTGUN_FLASH_DURATION),0);
 paintShotgunFlash(null,.09,.42);
 const ops=[],ctx=new Proxy({}, {get:(_,key)=>key==='createLinearGradient'?()=>({addColorStop(){}}):(...args)=>ops.push([key,...args]),set:(_,key,v)=>{ops.push([key,v]);return true;}});
 paintShotgunFlash(ctx,.015,.42);assert.equal(ops.filter(x=>x[0]==='fill').length,10);
 assert(ops.filter(x=>x[0]==='quadraticCurveTo'||x[0]==='bezierCurveTo'||x[0]==='moveTo').every(x=>x.slice(1).every((v,i)=>i%2||v>=0)));
});

test('approved native SMG flash uses bounded, seeded forward plumes, fading edges and sparks',async()=>{
 const {muzzle}=await import('../src/engine-native/weapon-fx.ts');
 const trace=(age,angle=0,mirror=1,seed=.42,shotgun=false)=>{
  const ops=[],f={shapes:{radialPolygon:(...args)=>ops.push(['radialPolygon',...args]),gradientPolygon:()=>ops.push(['gradientPolygon'])},lines:{path:(...args)=>ops.push(['path',...args])},ellipse:()=>ops.push(['ellipse']),flush:()=>ops.push(['flush'])};
  muzzle(f,100,200,angle,1,mirror,age,seed,shotgun);
  return ops;
 };
 const a=trace(0);assert.deepEqual(a,trace(0));assert.notDeepEqual(a,trace(0,0,1,.65));
 const plumes=a.filter(o=>o[0]==='radialPolygon');assert.equal(plumes.length,9);
 for(const [,x,y,points,stops] of plumes.slice(1,8)){
  assert(x>100);assert(points.every(p=>p[0]>=99));assert(stops[0][1][3]>0);assert.equal(stops.at(-1)[1][3],0);
 }
 const sparks=a.filter(o=>o[0]==='path');assert.equal(sparks.length,7);assert(sparks.every(o=>o[1].every(p=>p[0]>100)));
 assert.equal(a.at(-1)[0],'flush');assert.deepEqual(trace(-.01),[]);assert.deepEqual(trace(.065),[]);
 assert(trace(.04).filter(o=>o[0]==='radialPolygon')[0][4][0][1][3]<plumes[0][4][0][1][3]);
 const b=trace(0,Math.PI,-1).filter(o=>o[0]==='path');assert(b.every(o=>o[1].every(p=>p[0]<100)));
 const shotgun=trace(0,0,1,.42,true),fan=shotgun.filter(o=>o[0]==='radialPolygon');
 assert.equal(fan.length,11);assert.equal(shotgun.filter(o=>o[0]==='path').length,5);
 assert(fan.every(o=>o[4].at(-1)[1][3]===0));
 assert(fan.slice(1,10).every(o=>o[3].every(p=>p[0]>=100)));
 assert(Math.max(...fan[0][3].map(p=>Math.abs(p[1]-200)))>Math.max(...plumes[0][3].map(p=>Math.abs(p[1]-200))));
 assert.deepEqual(trace(.085,0,1,.42,true),[]);assert.notDeepEqual(shotgun,a);
 const halo=fan[0][3];assert(Math.max(...halo.map(p=>p[0]-100))>=68);assert(Math.max(...halo.map(p=>Math.abs(p[1]-200)))>=31);
 const core=fan.at(-1)[3];assert(Math.max(...core.map(p=>p[0]-100))>=47);
});
