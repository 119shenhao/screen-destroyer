import test from 'node:test';
import assert from 'node:assert/strict';
import {STATIC_DAMAGE_ORDER as order,SCENE_LAYERS as z,VIEWPORT_LAYERS as v,applySceneLayers} from '../src/scene-layers.ts';
const materials=['screen','fracture-overlay','internal-board','shot-damage','drill-damage','saw-damage','display-faults','tesla-damage','extra-damage','shotgun-damage','material-cores'];
const objects=['extra-flames','bug-overlay','impact-overlay','smg-overlay','drill-overlay','saw-overlay','tesla-overlay','extra-overlay','bomb-overlay'];
test('all persistent screen damage stays below every live object and effect',()=>{
 assert.equal(Object.keys(z).length,materials.length+objects.length);
 for(const id of materials)for(const obj of objects)assert.ok(z[id]<z[obj],id+' must not occlude '+obj);
 for(const id of materials.filter(id=>id!=='material-cores'))assert.ok(z[id]<z['material-cores']);
 assert.ok(z['bomb-overlay']>z['extra-overlay']);
 assert.ok(z['impact-overlay']>z['bug-overlay']);
 assert.ok(v.scene<v.shards&&v.shards<v.dock);
});
test('explicit z order overrides legacy inline values, independent of DOM creation order',()=>{
 const layers=Object.keys(z).reverse().map(id=>({id,style:{zIndex:'0',pointerEvents:id==='screen'?'auto':'auto'}}));
 const game={style:{},querySelectorAll:()=>layers};
 const shards={style:{}},dock={style:{}};
 const old=globalThis.document;
 globalThis.document={querySelector:id=>id==='#glass-shards'?shards:id==='#tool-dock'?dock:null};
 try{applySceneLayers(game);}finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
 for(const layer of layers){assert.equal(layer.style.zIndex,String(z[layer.id]));assert.equal(layer.style.pointerEvents,layer.id==='screen'?'auto':'none');}
 assert.equal(game.style.isolation,'isolate');assert.equal(game.style.zIndex,'0');
 assert.equal(shards.style.zIndex,String(v.shards));assert.equal(dock.style.zIndex,String(v.dock));
});

test('both LCD fault sources precede every weapon mark; frost coats the deepest material',()=>{
 assert.deepEqual(order.slice(0,2),['display-faults','saw-faults']);
 for(const id of ['fracture-overlay','internal-board','shot-damage','shotgun-damage','drill-damage','saw-damage','tesla-damage','extra-damage']){assert(order.indexOf(id)>1);assert(order.indexOf(id)<order.indexOf('material-cores'));assert(z['display-faults']<z[id]);}
 assert.equal(order.at(-2),'material-cores');assert.equal(order.at(-1),'surface-frost');
 assert.equal(new Set(order).size,order.length);
});
