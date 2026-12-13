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

import {photoBounds,paintPhoto} from '../src/photo-texture.ts';
test('uploaded photos stretch to all four edges without clipping or letterboxing across DPR and orientation',()=>{
 for(const [w,h] of [[390,844],[1170,2532],[1284,2778],[2778,1284],[2048,2732]])for(const [iw,ih] of [[4032,3024],[3024,4032],[1284,2778],[1000,1000],[8000,500]]){
  const b=photoBounds(w,h,iw,ih);
  assert.deepEqual(b,{x:0,y:0,width:w,height:h});
 }
 assert.deepEqual(photoBounds(1170,2532,390,844),{x:0,y:0,width:1170,height:2532});
 assert.throws(()=>photoBounds(0,100,100,100),RangeError);
});
test('photo draw resets the transform to backing-store pixels and never uses desktop coordinates',()=>{
 const calls=[],img={width:1200,height:600};
 const ctx={save(){calls.push(['save']);},restore(){calls.push(['restore']);},setTransform(...args){calls.push(['transform',...args]);},fillRect(...args){calls.push(['fill',...args]);},drawImage(...args){calls.push(['draw',...args]);}};
 paintPhoto(ctx,img,1200,2400);
 assert.deepEqual(calls,[['save'],['transform',1,0,0,1,0,0],['fill',0,0,1200,2400],['draw',img,0,0,1200,2400],['restore']]);
});
