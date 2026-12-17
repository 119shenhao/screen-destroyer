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

const compact=(await import(prepareBoundedFloat(true))).default;
const compactClip=experimentalClipper('hybrid',compact);
test('compact rounder lifecycle preserves the four real failures and recovery after an exception',()=>{
 for(const r of f){
  assert.deepEqual(compactClip[r.kind](r.first,...r.rest),r.expected);
  assert.deepEqual(compactClip.union([[[0,0],[1,0],[1,1],[0,1],[0,0]]]),[[[[0,0],[1,0],[1,1],[0,1],[0,0]]]]);
 }
 assert.throws(()=>compactClip.union(polys(4100)),/input vertex budget/);
 assert.equal(compactClip.union(polys(150)).length,150);
});
test('compact legal complex input: 1500 disjoint rectangles and their overlap with a large mask',()=>{
 const a=polys(1500),u=compactClip.union(a);
 assert.equal(u.length,1500);
 const mask=[[[0,-1],[2998,-1],[2998,2],[0,2],[0,-1]]];
 const i=compactClip.intersection(u,mask);
 assert.equal(i.length,1000);
});

import clipping,{geometryStatsSnapshot,resetGeometryStats,resilient} from '../src/clip.ts';
test('sole game kernel recovers all four real pathologies without any second float attempt',()=>{
 resetGeometryStats();
 for(const r of f)assert.deepEqual(clipping[r.kind](r.first,...r.rest),r.expected);
 const s=geometryStatsSnapshot();assert.equal(s.engine,'bounded-hybrid');assert.equal(s.calls,4);assert.equal(s.budgetFailures,4);assert.equal(s.recoveries,4);assert.equal(s.recoveryFailures,0);assert.ok(s.maxOperationMs<100);
});
test('oversized and unknown operations propagate without fabricated empty result or old sweep',()=>{
 resetGeometryStats();
 assert.throws(()=>clipping.union(polys(4100)),/input vertex budget/);
 assert.equal(geometryStatsSnapshot().oversized,1);
 let calls=0;const box=[[[0,0],[4,0],[4,4],[0,4],[0,0]]];
 assert.throws(()=>resilient(()=>{calls++;throw Error('invalid vertex')},'union')(box),/invalid vertex/);
 assert.equal(calls,1);assert.equal(geometryStatsSnapshot().unhandled,1);
 assert.equal(geometryStatsSnapshot().recoveries,0);
 assert.deepEqual(clipping.union(box),[box]);
});
