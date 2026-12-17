import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {prepareBoundedFloat} from './prepare-bounded-clip.mjs';
import {experimentalClipper} from '../src/material-clip-kernel.ts';
const f=JSON.parse(fs.readFileSync(new URL('fixtures/material-clip-pathology.json',import.meta.url),'utf8'));
const bounded=(await import(prepareBoundedFloat())).default;
const clip=experimentalClipper('hybrid',bounded);
test('four permanent real pathology fixtures retain original recovery geometry',()=>{
 assert.equal(f.length,4);
 for(const r of f){assert.equal(r.index,36528);const t=performance.now();assert.deepEqual(clip[r.kind](r.first,...r.rest),r.expected);assert.ok(performance.now()-t<500,'isolated regression exceeded watchdog');}
});
const polys=n=>Array.from({length:n},(_,i)=>[[[i*3,0],[i*3+1,0],[i*3+1,1],[i*3,1],[i*3,0]]]);
test('adaptive budget admits legitimate inputs beyond 512 endpoints',()=>assert.equal(bounded.union(polys(150)).length,150));
test('admission budget rejects oversized input before sweep',()=>assert.throws(()=>bounded.union(polys(4100)),/input vertex budget/));
