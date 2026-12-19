import test from 'node:test';
import assert from 'node:assert/strict';
import {BugDraw,makeSquash,spawnBug} from '../src/bugs.ts';
import {MaterialField,patch} from '../src/material-surface.ts';
import {ThroughCoverage} from '../src/through-coverage.ts';
import {NativeScene} from '../src/engine-native/scene.ts';
import {NativeShapes} from '../src/engine-native/shapes.ts';
import {NativeLines} from '../src/engine-native/lines.ts';
import {DropBatch} from '../src/engine-native/drops.ts';
import {RemainsBatch,RemainsList} from '../src/engine-native/remains.ts';

const fake=()=>{
 const totals={calls:0,bytes:0,disposed:0};
 const gl=new Proxy({
  drawArrays(){totals.calls++;},drawArraysInstanced(){totals.calls++;},
  uniform4fv(_,a){totals.bytes+=a.byteLength;},
  texSubImage2D(t,level,x,y,w,h,format,type){
   if(type==='FLOAT')totals.bytes+=w*h*16;
  },
  bufferSubData(t,off,a,start,n){totals.bytes+=(n??a.length)*a.BYTES_PER_ELEMENT;},
  deleteBuffer(){totals.disposed++;},
 },{get:(o,k)=>o[k]??(typeof k==='string'&&k.toUpperCase()===k?k:()=>({}))});
 const host=new NativeScene({width:1284,height:2778,dataset:{},getContext:()=>gl});
 return {host,totals};
};
test('overlapping translucent passes keep painter order, disjoint drops join the first batch',()=>{
 const batch=new RemainsBatch(),list=new RemainsList(),color=[1,0,0,.7];
 const box=[[8,8],[12,8],[12,12],[8,12]];
 const {host}=fake(),shapes=new NativeShapes(host.gl),lines=new NativeLines(host.gl),drops=new DropBatch(host.gl);
 const fill=()=>{shapes.polygon(10,10,box,color);list.boundary(0,shapes.packedCount);list.capture(0,shapes);};
 const drop=x=>{drops.add(x,x,1,0,3,2,color,1);list.capture(2,drops);};
 list.begin();
 fill();
 lines.path(box,1,color);list.boundary(1,lines.packedCount);list.capture(1,lines);
 drop(10);fill();drop(300);
 list.end();
 batch.begin(390,844,.3);batch.enqueue(list);
 assert.deepEqual(batch.passes.flat().map(c=>c.kind),[0,1,2,2,0]);
 assert.deepEqual(batch.passes[2].map(d=>d.data[0]),[10,300]);
});
test('200 remains retain all visible geometry, reuse settled poses, invalidate on impact, fade, resize and NEW',()=>{
 const {host,totals}=fake(),draw=new BugDraw(host),saved=Math.random;
 let seed=42;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 try{
  const marks=Array.from({length:200},(_,i)=>{
   const b=spawnBug(428,926,i%5,i%5,{x:110+(i%15)*14,y:130+Math.floor(i/15)*49});
   const m=makeSquash(b,i%2?'collapse':'stain',1,undefined,2);m.age=3.2;return m;
  });
  const run=(list,w=428)=>{
   totals.calls=totals.bytes=0;
   for(const marks of list)draw.draw({marks,bugs:[],electricSmoke:{puffs:[]}},w,2000);
   return {calls:totals.calls,bytes:totals.bytes};
  };
  const single=run(marks.map(m=>[m])),combined=run([marks]);
  console.log('REMAINS_SUBMISSION',JSON.stringify({single,combined}));
  assert(combined.calls<single.calls*.5);
  assert(combined.bytes>0&&combined.bytes<single.bytes/2);
  assert.equal(draw.markBytes,combined.bytes);
  assert.equal(draw.markWrites,200);
  // The reference packed stream is retained as the exact fallback.
  const legacy=new RemainsBatch();
  totals.bytes=0;
  legacy.render(host.gl,390,390*2778/1284,390/1284,marks.map(m=>draw.settled.get(m).list),host.modelAtlas,host.emptyBoard);
  assert.equal(totals.bytes,single.bytes);
  legacy.dispose();
  assert.deepEqual(run([marks]),{calls:combined.calls,bytes:0});
  assert.equal(draw.cachedMarks,200);
  marks[1].age=0;marks[1].body='stain';marks[1].death=undefined;
  marks[3].age=4.2;
  run([marks]);assert.equal(draw.cachedMarks,199);
  marks[1].age=3.2;run([marks]);
  const beforeFade=run([marks]);assert.equal(beforeFade.bytes,0);
  marks[3].age=4.5;
  assert.equal(run([marks]).bytes,1024);assert.equal(draw.markWrites,0);
  assert.equal(draw.cachedMarks,200);
  run([marks],390);assert.equal(draw.cachedMarks,0);
  assert.deepEqual(run([[]]),{calls:0,bytes:0});assert.equal(draw.cachedMarks,0);
 }finally{Math.random=saved;}
});
test('fully open tiles discard meshes and uploads, then recover on replacement and reset',()=>{
 const {host,totals}=fake(),field=new MaterialField(),coverage=new ThroughCoverage(field);
 host.w=390;host.h=844;host.setMaterial(field);
 host.fullyOpen=(...args)=>coverage.fullyOpen(...args);
 const block=(x)=>patch('black',5,[[x,0],[129,0],[129,129],[x,129]]);
 const paint=()=>{coverage.sync(844);host.updateMaterial();};
 const key='1:1';
 field.replace('cut',[block(65)]);paint();assert(host.materialTiles.has(key));
 field.replace('cut',[block(0)]);paint();
 assert(host.voidTiles.has(key)&&!host.materialTiles.has(key));assert(totals.disposed>0);
 const lower=Array.from({length:1000},(_,i)=>patch('under'+i,2,[[78,78],[90,78],[90,90],[78,90]]));
 totals.bytes=0;field.replace('lower',lower);paint();
 assert.equal(totals.bytes,0);assert.equal(field.count,1001);
 assert(host.openPixels(65,65,125,125,1));
 field.replace('cut',[block(64.000001)]);paint();
 assert(host.materialTiles.has(key)&&!host.voidTiles.has(key));assert(totals.bytes>0);
 field.reset();paint();assert.equal(host.voidTiles.size+host.materialTiles.size,0);
});
test('packed fade affects only alpha, never mutates the saved run or its neighbors',()=>{
 const {host}=fake();
 for(const [stream,stride,alpha] of [[new NativeShapes(host.gl),7,5],[new NativeLines(host.gl),9,7],[new DropBatch(host.gl),10,9]]){
  const data=Float32Array.from({length:stride*2},(_,i)=>(i+1)/32),copy=data.slice();
  stream.appendPacked(data,1);
  stream.appendPacked(data,.25);
  stream.appendPacked(data,1);
  const packed=stream.takePacked();
  assert.deepEqual(data,copy);
  assert.deepEqual(packed.slice(0,stride*2),copy);
  assert.deepEqual(packed.slice(stride*2,stride*4),copy.map((v,i)=>i%stride===alpha?v*.25:v));
  assert.deepEqual(packed.slice(stride*4),copy);
  assert.equal(stream.packedCount,0);
 }
});

test('200 settled marks replace their draws with the base blit, keeping new motion, invalidating fade, damage, resize and NEW',()=>{
 const {host,totals}=fake(),gl=host.gl,draw=new BugDraw(host);
 let targets=0,deleted=0;
 gl.checkFramebufferStatus=()=>gl.FRAMEBUFFER_COMPLETE;
 gl.texStorage2D=(t,n,f,w,h)=>{if(f===gl.RGBA32F){assert.equal(w*h*16,4194304);return;}targets++;assert.equal(f,gl.RGBA8);assert.equal(w,1284);assert.equal(h,2778);};
 gl.deleteTexture=t=>{if(t===draw.composite.image)deleted++;};
 gl.isContextLost=()=>false;
 const saved=Math.random;
 let seed=177;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 try{
  const marks=Array.from({length:200},(_,i)=>{
   const b=spawnBug(428,926,i%5,i%5,{x:110+(i%15)*14,y:130+Math.floor(i/15)*49});
   const m=makeSquash(b,i%2?'collapse':'stain',1,undefined,2);m.age=3.1;return m;
  });
  const scene={marks,bugs:[],electricSmoke:{puffs:[]}};
  host.w=1284;host.h=2778;host.dirty=false;
  host.setBugs(base=>draw.draw(scene,428,1000,base));
  const frame=()=>{
   totals.calls=totals.bytes=0;host.present();
   return {passes:draw.markPasses,calls:totals.calls,bytes:totals.bytes,reused:draw.composite.reused,baked:draw.composite.baked};
  };
  const cold=frame(),build=frame(),hit=frame();
  console.log('REMAINS_COMPOSITE',JSON.stringify({cold,build,hit}));
  assert(cold.passes>100);assert.equal(build.baked,200);
  assert.deepEqual(hit,{passes:0,calls:1,bytes:0,reused:200,baked:0});
  const tail=makeSquash(spawnBug(428,926,1,0,{x:140,y:150}),'stain');
  marks.push(tail);tail.age=.03;
  const mixed=frame();
  assert.equal(mixed.reused,200);assert(mixed.passes>0&&mixed.bytes>0&&mixed.bytes<cold.bytes/10);
  marks[160].age=4.05;assert.equal(frame().reused,0);
  for(let i=0;i<6;i++)frame();
  assert(frame().reused>100);
  marks[121].body='stain';marks[121].age=0;
  assert.equal(frame().reused,0);
  for(let i=0;i<6;i++)frame();
  assert(frame().reused>100);
  host.staticBuilds++;assert.equal(frame().reused,0);
  for(let i=0;i<6;i++)frame();
  assert(frame().reused>100);
  host.setLiquid(()=>{});assert.equal(frame().reused,0);
  host.setLiquid(undefined);host.setEffects(()=>{});assert.equal(frame().reused,0);
  host.setEffects(undefined);for(let i=0;i<6;i++)frame();
  assert(frame().reused>100);assert.equal(targets,1);
  host.canvas.height=2700;assert.equal(frame().reused,0);assert.equal(deleted,1);
  host.canvas.height=2778;for(let i=0;i<6;i++)frame();
  assert(frame().reused>100);
  draw.resetRemains();assert.equal(deleted,2);assert.equal(draw.composite.reused,0);
  marks.length=0;assert.equal(frame().calls,1);
 }finally{Math.random=saved;}
});

import {RemainsComposite} from '../src/engine-native/remains-composite.ts';
test('deferred overlap propagates, an earlier moving fragment invalidates later cached pixels, failed FBO falls back',()=>{
 const {host}=fake(),gl=host.gl;
 gl.checkFramebufferStatus=()=>gl.FRAMEBUFFER_COMPLETE;
 const list=(cacheable,...xs)=>{
  const a=new RemainsList();a.cacheable=cacheable;
  for(const x of xs)a.commands.push({kind:0,x,y:10,X:x+12,Y:24});
  return a;
 };
 const dynamic=list(false,10),overlapping=list(true,24,150),chain=list(true,35);
 const lists=[dynamic,overlapping,chain,...Array.from({length:40},()=>list(true,260))];
 const base={revision:1,paint:()=>{}};
 let cache=new RemainsComposite(gl);
 const frame=(w=1284,h=2778)=>{
  const parts=[];
  cache.draw(base,lists,w,h,part=>parts.push(part.flatMap(l=>l.commands.map(c=>c.x))));
  return parts;
 };
 frame();const [layer,live]=frame();
 assert.deepEqual(live,[10,24,35]);assert.equal(layer.length,41);assert.equal(layer[0],150);
 assert.deepEqual(frame(),[live]);assert.equal(cache.reused,41);
 dynamic.commands[0].x=145;dynamic.commands[0].X=157;
 assert.equal(frame()[0].length,44);assert.equal(cache.reused,0);
 cache.dispose();cache=new RemainsComposite(gl);
 assert.equal(frame(3000,3000)[0].length,44);assert.equal(cache.baked,0);
 let checked=0;gl.checkFramebufferStatus=()=>{checked++;return gl.FRAMEBUFFER_INCOMPLETE_ATTACHMENT;};
 for(let i=0;i<10;i++){assert.equal(frame()[0].length,44);assert.equal(cache.reused,0);}
 assert.equal(checked,1);
});

test('rapidly interleaved motion skips cache construction, then promotes the settled group',()=>{
 const {host}=fake(),gl=host.gl;
 let targets=0;
 gl.checkFramebufferStatus=()=>{targets++;return gl.FRAMEBUFFER_COMPLETE;};
 const cache=new RemainsComposite(gl),base={revision:1,paint:()=>{}};
 const lists=Array.from({length:200},(_,i)=>{
  const list=new RemainsList();
  list.commands.push({kind:0,x:12,y:4,X:22,Y:15});
  list.cacheable=i%3===0;
  return list;
 });
 for(let k=0;k<10;k++)cache.draw(base,lists,1284,2778,part=>assert.equal(part.length,200));
 assert.equal(targets,0);
 for(const list of lists)list.cacheable=true;
 cache.draw(base,lists,1284,2778,()=>{});
 assert.equal(cache.baked,200);
 lists[0].fade(.95);lists[0].cacheable=false;lists[0].stationary=true;
 for(let k=0;k<8;k++)cache.draw(base,lists,1284,2778,part=>assert.equal(part.length,200));
 assert.equal(cache.reused,0);assert.equal(targets,1);
});

test('local material edits redraw only intersecting cached commands, with full fallback for a revision gap',()=>{
 const {host}=fake(),gl=host.gl,rects=[];
 gl.checkFramebufferStatus=()=>gl.FRAMEBUFFER_COMPLETE;
 gl.scissor=(...rect)=>rects.push(rect);
 const cache=new RemainsComposite(gl);
 const marks=Array.from({length:40},(_,i)=>{
  const m=new RemainsList();m.cacheable=true;
  const x=i<8?25:260;
  m.commands.push({kind:0,x,X:x+3,y:22,Y:24,version:1});
  return m;
 });
 const base={revision:1,paint:()=>{}};
 const frame=()=>{
  const parts=[];cache.draw(base,marks,1170,2532,lists=>parts.push(lists.length));
  return parts;
 };
 frame();frame();assert.deepEqual(frame(),[]);assert.equal(cache.reused,40);
 base.regions=[{x:15,y:12,w:30,h:36}];base.revision++;
 assert.deepEqual(frame(),[8]);assert.deepEqual(rects,[[0,2340,192,192]]);
 assert.equal(cache.tiles.retained,97);assert.equal(cache.tiles.updated,1);
 assert.deepEqual(frame(),[]);
 base.revision+=2;assert.deepEqual(frame(),[40]);assert.equal(cache.reused,0);
 assert.equal(rects.length,1);
});

import {RemainsTiles} from '../src/engine-native/remains-tiles.ts';
test('tile snapshots invalidate both sides of a movement, local paint order and same-object mutations',()=>{
 const cache=new RemainsTiles(),base={revision:5},list=new RemainsList();
 const a={kind:0,x:12,X:20,y:10,Y:20,version:1},b={...a};
 list.commands.push(a,b);
 const plan=()=>cache.plan(base,[list],1170,2532);
 assert.equal(plan(),undefined);assert.deepEqual(plan(),[]);
 list.commands.reverse();assert.equal(plan().length,1);
 b.x=270;b.X=278;b.version++;
 assert.deepEqual(plan().map(p=>p.rect.x),[0,256]);
 a.version++;assert.deepEqual(plan().map(p=>p.rect.x),[0]);
 list.commands.length=0;assert(plan().every(p=>p.lists.length===0));
});

test('209 marks with 38 moving and 58 fading rewrite only moving rows, retain all fan edges, recycle and reset',()=>{
 const {host}=fake(),draw=new BugDraw(host),gl=host.gl;
 let seed=177;const random=Math.random;
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const rows=new Map();let ages;
 gl.texSubImage2D=(t,l,x,y,w,h,f,type,data)=>rows.set(y,data.slice(0,w*4));
 gl.uniform4fv=(_,v)=>ages=v.slice();
 try{
  const marks=Array.from({length:209},(_,i)=>{
   const b=spawnBug(428,926,i%5,i%5,{x:18+Math.random()*392,y:55+Math.random()*794});
   const m=makeSquash(b,i%2?'collapse':'stain',1,undefined,3);
   m.age=i<38?.03:i<96?4.1:3.1;return m;
  });
  const run=()=>draw.draw({marks,bugs:[],electricSmoke:{puffs:[]}},428,100);
  run();assert.equal(draw.markWrites,209);
  for(const m of marks){
   const list=draw.settled.get(m).list;
   for(const c of list.commands){
    const row=c.address>>10,start=(c.address&1023)*4,d=rows.get(row),a=c.data;
    assert.equal(ages[row],m.age>3.6?Math.fround(m.age):0);
    if(c.kind===0){
     assert.deepEqual(d.slice(start,start+6),a.slice(0,6));
     assert.equal(d[start+6],a.length/21);
     for(let j=0;j<a.length/21;j++){
      assert.equal(d[start+8+2*j],a[j*21+7]);assert.equal(d[start+9+2*j],a[j*21+8]);
     }
    }else{
     const stride=c.kind===1?9:10;
     for(let j=0;j<a.length/stride;j++)assert.deepEqual(d.slice(start+12*j,start+12*j+stride),a.slice(j*stride,(j+1)*stride));
    }
   }
  }
  for(const m of marks)m.age+=.016;
  rows.clear();run();
  console.log('MIXED_209',JSON.stringify({bytes:draw.markBytes,rows:draw.markWrites,cached:draw.cachedMarks}));
  assert.equal(rows.size,38);assert.equal(draw.cachedMarks,171);
  assert(draw.markBytes<250*1024);
  for(const m of marks)m.age=4.2;
  run();rows.clear();for(const m of marks)m.age=4.25;
  run();assert.equal(rows.size,0);assert.equal(draw.markBytes,1024);
  const expired=marks.shift(),slot=draw.settled.get(expired).list.commands[0].address>>10;
  marks.push({...expired,age:3.1});run();
  assert.deepEqual([...rows.keys()],[slot]);assert.equal(ages[slot],0);
  draw.resetRemains();run();assert.equal(draw.markWrites,209);
 }finally{Math.random=random;}
});

import {GpuSampler} from '../src/engine-native/gpu-sampler.ts';
test('GPU samples respect phase, cap pending work, skip unavailable/disjoint timers and release queries',()=>{
 const absent=new GpuSampler({getExtension:()=>null});absent.start(0);absent.end();assert(!absent.supported);
 let available=false,disjoint=false,created=0,deleted=0,reads=0;
 const gl={getExtension:()=>({TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2}),isContextLost:()=>false,
  createQuery:()=>({i:++created}),deleteQuery:()=>deleted++,beginQuery(){},endQuery(){},
  QUERY_RESULT_AVAILABLE:5,QUERY_RESULT:6,getParameter:()=>disjoint,
  getQueryParameter(q,key){if(key===5)return available;assert(available&&!disjoint);reads++;return q.i*2500000;}};
 const timer=new GpuSampler(gl);
 const frames=(phase,n)=>{for(let i=0;i<n;i++){timer.start(phase);timer.end();}};
 frames(1,64);assert.equal(created,3);assert.equal(reads,0);
 available=true;frames(2,8);assert.deepEqual(timer.maxima,[0,2.5,0]);
 disjoint=true;frames(0,8);assert.equal(reads,1);assert.equal(deleted,4);
 timer.reset();assert.equal(created,deleted);assert.deepEqual(timer.maxima,[0,0,0]);
});
