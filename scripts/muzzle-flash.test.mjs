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
