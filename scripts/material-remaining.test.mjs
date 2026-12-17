import test from 'node:test';
import assert from 'node:assert/strict';
import ops from 'polygon-clipping';
import {RemainingTiles,selfTest} from './material-remaining-prototype.mjs';
import {MaterialField,patch} from '../src/material-surface.ts';
import {ThroughCoverage} from '../src/through-coverage.ts';
test('remaining material exact empty, subpixel sliver, island, reset and failed batch',()=>{selfTest(ops);});
test('remaining geometry agrees with production coverage for slit and final cut',()=>{
 const f=new MaterialField(),c=new ThroughCoverage(f),m=new RemainingTiles(ops,390,128);
 const rect=(x,X)=>[[x,0],[X,0],[X,128],[x,128]];
 let id=0;
 for(const cuts of [[rect(0,194.99),rect(195.01,390)],[rect(194.98,195.02)]]){
  f.commit('remaining-test',cuts.map(p=>patch(String(id++),5,p)));c.sync(128);m.apply(cuts);
  assert.equal(m.complete,c.complete);
  assert.ok(Math.abs((1-m.solidArea/(390*128))-c.fraction)<1e-10);
 }
 assert.equal(m.complete,true);
});
