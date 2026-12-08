import test from 'node:test';
import assert from 'node:assert/strict';
import {renderRatio,renderSize} from '../src/resolution.ts';
test('Retina desktop keeps native pixel detail on 428x926 phone',()=>{
 assert.deepEqual(renderSize(428,926,'detail',3),{ratio:3,width:1284,height:2778});
 assert.equal(renderRatio(428,926,'motion',3),Math.sqrt(1500000/(428*926)));
 assert.equal(renderRatio(428,926,'soft',3),1.5);
});
test('never oversample DPR 1 or 2, enforce tablet budgets',()=>{
 for(const quality of ['detail','model','motion','soft']){
  assert.equal(renderRatio(390,844,quality,1),1);
  assert.ok(renderRatio(1024,1366,quality,3)<=3);
 }
 assert.equal(renderRatio(428,926,'detail',2),2);
 const big=renderSize(1024,1366,'detail',3);
 assert.ok(big.width*big.height<=3605000);
 assert.ok(big.width<=4096&&big.height<=4096);
});
