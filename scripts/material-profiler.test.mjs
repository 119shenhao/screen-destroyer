import test from 'node:test';
import assert from 'node:assert/strict';
import {MaterialProfiler} from '../src/material-profiler.ts';
test('opt-in profiler preserves result and isolates slowest volley inclusive children',()=>{
 let now=0,reads=0;const p=new MaterialProfiler(()=>{reads++;return now;});
 const fn=()=>{now+=100;return 42;};
 assert.equal(p.run('shotgun',fn,undefined,true),42);
 assert.equal(reads,0);
 p.setEnabled(true);
 p.run('shotgun',()=>{
  p.run('hit',()=>{p.run('exposed-clip',()=>{now+=80;},()=> 'poly 100 verts 900');now+=20;},undefined,true);
  p.run('hit',()=>{now+=10;},undefined,true);
 },()=> 'patches 300',true);
 p.run('shotgun',()=>{now+=5;},undefined,true);
 const s=p.snapshot();
 assert.equal(s.peaks.shotgun.duration,110);
 assert.equal(s.peaks.shotgun.metrics.hit.calls,2);
 assert.equal(s.peaks.shotgun.metrics.hit.total,110);
 assert.equal(s.peaks.shotgun.metrics['exposed-clip'].detail,'poly 100 verts 900');
 assert.equal(s.metrics.shotgun.calls,2);
 assert.equal(s.metrics.hit.max,100);
 s.metrics.hit.max=999;
 assert.equal(p.snapshot().metrics.hit.max,100);
 p.reset();assert.deepEqual(p.snapshot(),{metrics:{},peaks:{}});
});
test('profiling failure preserves error and releases root for next input',()=>{
 let now=0;const p=new MaterialProfiler(()=>now);p.setEnabled(true);
 const error=new Error('original');
 assert.throws(()=>p.run('hit',()=>{now+=3;throw error;},()=>{throw Error('diagnostic');},true),e=>e===error);
 p.run('query',()=>{now+=8;}); // unscoped rendering is excluded
 p.run('sync',()=>{now+=2;},undefined,true);
 const s=p.snapshot();
 assert.equal(s.metrics.hit.max,3);assert.equal(s.metrics.query,undefined);assert.equal(s.peaks.sync.duration,2);
 p.setEnabled(false);assert.deepEqual(p.snapshot(),{metrics:{},peaks:{}});
});
