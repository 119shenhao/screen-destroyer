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

import {readFileSync} from 'node:fs';
import {subtractCuts} from '../src/through-coverage.ts';
import bounded,{geometryStatsSnapshot} from '../src/clip.ts';
test('shot 529: all 43 fragments, including tiny rings, survive the bounded sweep without failed recovery',()=>{
 const {first,rest}=JSON.parse(readFileSync(new URL('./fixtures/remaining-529.json',import.meta.url)));
 const before=geometryStatsSnapshot(),remaining=subtractCuts(first,rest);
 const single=rest.reduce((g,p)=>bounded.difference(g,p),first);
 assert.equal(rest.length,43);
 assert.ok(remaining.length);
 assert.equal(geometryStatsSnapshot().recoveries,before.recoveries);
 const area=g=>g.reduce((total,p)=>total+p.reduce((a,r,i)=>a+(i?-1:1)*Math.abs(r.slice(1).reduce((n,[x,y],j)=>n+x*r[j][1]-y*r[j][0],0))/2,0),0);
 assert.ok(Math.abs(area(single)-area(remaining))<1e-8);
 const inside=(g,x,y)=>g.some(p=>p.reduce((v,r)=>r.slice(1).reduce((bit,[X,Y],j)=>{
  const [a,b]=r[j];
  return (b>y)!==(Y>y)&&x<a+(y-b)*(X-a)/(Y-b)?!bit:bit;
 },v),false));
 for(let x=64.013;x<75;x+=.21)for(let y=36.01;y<52;y+=.17)
  assert.equal(inside(remaining,x,y),inside(single,x,y));
});
