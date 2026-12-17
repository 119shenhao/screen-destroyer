import test from 'node:test';
import assert from 'node:assert/strict';
import {RasterMaterialMask} from './material-mask-prototype.mjs';
import {ExactMaskGuard} from './material-mask-gpu.mjs';
import {MaterialField,patch} from '../src/material-surface.ts';
import {ThroughCoverage} from '../src/through-coverage.ts';
function rect(id,x,y,w,h){return patch(id,5,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);}
test('exact coverage rejects raster false completion and false connected hole',()=>{
 const mask=new RasterMaterialMask(390,128),field=new MaterialField(),coverage=new ThroughCoverage(field),guard=new ExactMaskGuard(mask,field,coverage);
 const cuts=[rect('a',0,0,194.99,128),rect('b',195.01,0,194.99,128)];
 for(const p of cuts)mask.stamp(p);
 field.commit('test',cuts);
 assert.equal(mask.fraction,1);
 assert.equal(guard.complete(),false);
 assert.ok(guard.fraction()<1);
 assert.equal(guard.solidAt(195,64),true);
 assert.equal(guard.mouthAt(195,64),undefined);
 const left=guard.mouthAt(100,64),right=guard.mouthAt(290,64);
 assert.ok(left&&right);assert.notEqual(left.id,right.id);
 const last=rect('last',194.98,0,.04,128);mask.stamp(last);field.commit('test',[last]);
 assert.equal(guard.complete(),true);
 field.reset();mask.reset();assert.equal(guard.complete(),false);
});
