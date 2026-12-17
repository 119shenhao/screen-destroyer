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

import clipping,{setGeometryExperiment,geometryExperimentSnapshot,resilient} from '../src/clip.ts';
import {integerClip} from '../src/material-clip-kernel.ts';
test('real game dispatcher defaults to legacy, routes permanent failures to bounded recovery and can switch back',()=>{
 const box=[[[0,0],[4,0],[4,4],[0,4],[0,0]]],original=clipping.union(box);
 assert.equal(geometryExperimentSnapshot().enabled,false);
 setGeometryExperiment({backend:compact,recover:(kind,first,rest)=>integerClip(kind,first,rest,1e8,false)});
 try{
  for(const r of f)assert.deepEqual(clipping[r.kind](r.first,...r.rest),r.expected);
  assert.deepEqual(clipping.union(box),original);
  const s=geometryExperimentSnapshot();assert.equal(s.calls,5);assert.equal(s.budgetFailures,4);assert.equal(s.recoveries,4);assert.equal(s.legacyEscapes,0);
 }finally{setGeometryExperiment();}
 assert.equal(geometryExperimentSnapshot().enabled,false);assert.deepEqual(clipping.union(box),original);
});
test('oversize and failed recovery preserve the legacy operation and are never treated as empty geometry',()=>{
 const box=[[[0,0],[4,0],[4,4],[0,4],[0,0]]],out=[box];let old=0,attempts=0,recoveries=0;
 const original=resilient(()=>{old++;return out;},'union');
 const bad=()=>{attempts++;throw Error('Geometry input vertex budget exceeded');};
 setGeometryExperiment({backend:{union:bad,intersection:bad,difference:bad},recover:()=>{recoveries++;throw Error('unexpected recovery');}});
 try{assert.equal(original(box),out);assert.equal(old,1);assert.equal(attempts,1);assert.equal(recoveries,0);assert.equal(geometryExperimentSnapshot().oversized,1);assert.equal(geometryExperimentSnapshot().legacyEscapes,1);}
 finally{setGeometryExperiment();}
 const fail=()=>{attempts++;throw Error('Infinite loop when passing sweep line over endpoints (too many sweep line segments).');};
 setGeometryExperiment({backend:{union:fail,intersection:fail,difference:fail},recover:()=>{recoveries++;throw Error('nonzero ring collapsed during integer conversion');}});
 try{assert.equal(original(box),out);assert.equal(old,2);assert.equal(attempts,2);assert.equal(recoveries,1);assert.equal(geometryExperimentSnapshot().recoveryFailures,1);assert.equal(geometryExperimentSnapshot().legacyEscapes,1);}
 finally{setGeometryExperiment();}
});
