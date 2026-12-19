// Authorized L3. Identical fixture and real render loop on the user's version
// and current sources. No timers, visual quality, weapon rules or caps changed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.RUNNER_TEMP+'/native-engine-test/node_modules/playwright');
const label=process.argv[2];
assert(['baseline','bbde91d','106c0db','candidate'].includes(label));
const out='native-game-results/late-round';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const limit=setTimeout(()=>{console.error('Late round timed out',label);process.exit(1);},255000);
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:428,height:926},deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'zh-CN'});
 page.on('crash',()=>errors.push('crash'));page.on('pageerror',e=>errors.push(String(e)));
 await page.route('https://idcenter.nbn369.com/api/time',r=>r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},body:'1800000000000'}));
 await page.goto('http://127.0.0.1:4174/?infestation-test');
 await page.waitForSelector('#game[data-ready=true]');
 page.on('framenavigated',f=>{if(f===page.mainFrame())errors.push('reload');});
 const select=async id=>{
  if(!await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
  await page.locator('#'+id).click();
 };
 await select('settings');
 await page.locator('#developer-unlock-all').click();
 await page.locator('#developer-performance').click();
 await page.locator('#settings-close').click();
 await select('bomb');
 if(await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
 // Compare the new batched path to single-mark rendering in the same
 // context. Readbacks are outside the timed sections, including fade.
 if(label==='candidate'){
  const pixels=await page.evaluate(async()=>{
   const {BugDraw,makeSquash,spawnBug}=await import('/src/bugs.ts');
   const {nativeScene}=await import('/src/engine-native/scene.ts');
   const roster=[...(await import('/src/creatures.ts')).species.values()];
   const cv=document.querySelector('#screen'),host=nativeScene(cv),gl=host.gl;
   const oldRandom=Math.random;let seed=4242;
   Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const marks=Array.from({length:92},(_,i)=>{
    const b=spawnBug(428,926,i%5,i%5,{x:110+(i%10)*22,y:345+Math.floor(i/10)*21},roster[i%roster.length]);
    return makeSquash(b,['full','head','collapse','stain'][i%4],1,undefined,2);
   });
   Math.random=oldRandom;
   const draw=new BugDraw(host),empty={bugs:[],electricSmoke:{puffs:[]}};
   const composite=new BugDraw(host);
   const base={revision:1,paint(image){
    if(image)host.blit(image,false,false);
    else gl.clear(gl.COLOR_BUFFER_BIT);
   }};
   function paint(groups,useBase=false){
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cv.width,cv.height);
    gl.disable(gl.SCISSOR_TEST);gl.clearColor(.1,.2,.3,1);gl.clear(gl.COLOR_BUFFER_BIT);
    for(const marks of groups){
     if(useBase)composite.draw({...empty,marks},428,0,base);
     else draw.draw({...empty,marks},428,0);
    }
    const bytes=new Uint8Array(1024*960*4);
    gl.readPixels(100,900,1024,960,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    return bytes;
   }
   const results=[];
   for(const age of [.07,1.3,3.1,4.45]){
    for(const m of marks)m.age=age;
    const ref=paint(marks.map(m=>[m])),batch=paint([marks]),again=paint([marks]);
    let diff=0,ink=0,max=0;
    for(let i=0;i<ref.length;i++){
     if(ref[i]!==ref[i%4])ink++;
     const d=Math.max(Math.abs(ref[i]-batch[i]),Math.abs(ref[i]-again[i]));
     if(d)diff++;max=Math.max(max,d);
    }
    results.push({age,diff,ink,max,bytes:draw.markBytes,cached:draw.cachedMarks});
   }
   // Compare the actual opaque FBO, first bake and reuse, against the
   // independent direct renderer. Keep the same one-channel tolerance.
   for(const m of marks)m.age=3.1;
   paint([marks],true);
   const compare=stage=>{
    const ref=paint(marks.map(m=>[m])),bytes=paint([marks],true);
    let max=0,ink=0;
    for(let i=0;i<ref.length;i++){
     max=Math.max(max,Math.abs(bytes[i]-ref[i]));
     if(ref[i]!==ref[i%4])ink++;
    }
    results.push({stage,max,ink,reused:composite.composite.reused,baked:composite.composite.baked});
   };
   compare('bake');compare('hit');
   base.revision++;base.regions=[{x:120,y:320,w:64,h:64}];
   compare('partial');
   if(!composite.composite.tiles.retained)throw Error('No local tile repair');
   marks.at(-1).age=.03;
   compare('impact');
   for(let i=0;i<6;i++)paint([marks],true);
   marks.at(-1).age=.09;
   compare('motion');
   marks[0].age=4.3;compare('fade');
   // Force overlapping, different fade ages on the resident path.
   marks.forEach((m,i)=>m.age=i<20?.08:i<53?3.7+.02*i:3.1);
   compare('different ages');
   const {NativeShapes,ink}=await import('/src/engine-native/shapes.ts');
   const {BlastFlash}=await import('/src/engine-native/blast-flash.ts');
   const flash=new BlastFlash(gl),shapes=new NativeShapes(gl),h=cv.height/cv.width*390;
   const flashes=fast=>{
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cv.width,cv.height);
    gl.disable(gl.SCISSOR_TEST);gl.clearColor(.2,.1,.4,1);gl.clear(gl.COLOR_BUFFER_BIT);
    for(let i=0;i<6;i++){
     const x=140+i*20,y=350+i*22,a=i*.021,k=1-a/.13;
     if(fast)flash.draw(x,y,a,h);
     else{
      shapes.rect(0,0,390,h,ink(0xfff6cf,k*.16));
      shapes.radial(x,y,45+a*600,[[0,ink(0xfffff5,k)],[.3,ink(0xffd166,k*.85)],[1,ink(0xff7216,0)]]);
      shapes.draw(390,h,host.emptyBoard);
     }
    }
    const pixels=new Uint8Array(1024*960*4);
    gl.readPixels(100,900,1024,960,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    return pixels;
   };
   const reference=flashes(false),actual=flashes(true);
   let max=0,inked=0;
   for(let i=0;i<actual.length;i++){
    max=Math.max(max,Math.abs(reference[i]-actual[i]));
    if(reference[i]!==reference[i%4])inked++;
   }
   results.push({stage:'six flashes',max,ink:inked});
   draw.resetRemains();composite.resetRemains();return results;
  });
  console.log('LATE_PIXELS',JSON.stringify(pixels));
  assert(pixels.every(p=>p.ink>10000&&p.max<=1));
  assert.equal(pixels[2].bytes,0);
  assert.equal(pixels.find(p=>p.stage==='bake').baked,92);
  assert.equal(pixels.find(p=>p.stage==='hit').reused,92);
  assert.equal(pixels.find(p=>p.stage==='impact').reused,0);
  assert.equal(pixels.find(p=>p.stage==='motion').reused,91);
  assert.equal(pixels.find(p=>p.stage==='fade').reused,0);
 }
 const result=await page.evaluate(async()=>{
  const {spawnBug,makeSquash}=await import('/src/bugs.ts');
  const {patch}=await import('/src/material-surface.ts');
  const roster=[...(await import('/src/creatures.ts')).species.values()];
  const f=window.infestationTest,s=f.getScene(),{w,h,H}=f.size();
  const cv=document.querySelector('#screen'),gl=cv.getContext('webgl2'),bomb=document.querySelector('#bomb-overlay').dataset;
  const game=document.querySelector('#game').dataset;
  let seed=42,loss=0,calls=0,bytes=0;
  cv.addEventListener('webglcontextlost',()=>loss++);
  Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const rect=(id,d,x,y,X,Y)=>patch(id,d,[[x,y],[X,y],[X,Y],[x,Y]]);
  // Four openings and 17,593 historical pieces approximate the HUD, not
  // a claim that the screenshot contains these exact individual contours.
  const cuts=[rect('middle',5,9,19,381,H-22)];
  for(let i=0;i<3;i++)cuts.push(rect('rim'+i,5,40+i*90,3,50+i*90,12));
  for(let i=0;i<17589;i++){
   const x=11+Math.random()*360,y=22+Math.random()*(H-63);
   cuts.push(rect('history'+i,2+i%3,x,y,x+2+Math.random()*6,y+2+Math.random()*4));
  }
  s.reset();
  for(let i=0;i<96;i++)s.spawn(w,h,{source:'scene',species:roster[i%roster.length],team:'late',band:i%5,point:{x:34+i%10*39,y:59+Math.floor(i/10)*82}});
  f.setMaterial(cuts);
  for(const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','bufferSubData','texSubImage2D','uniform4fv']){
   const fn=gl[key].bind(gl);
   gl[key]=(...args)=>{
    if(key==='bufferSubData')bytes+=(args[4]??args[2].length)*args[2].BYTES_PER_ELEMENT;
    else if(key==='texSubImage2D'){
     if(args[6]===gl.RGBA&&args[7]===gl.FLOAT)bytes+=args[4]*args[5]*16;
    }else if(key==='uniform4fv')bytes+=args[1].length*4;
    else calls++;
    return fn(...args);
   };
  }
  const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const rows=[];
  let last=await next();
  const sample=async phase=>{
   calls=bytes=0;
   const now=await next();
   if(phase.startsWith('fuse-')&&+bomb.blasts>0)phase=phase.replace('fuse-','blast-');
   rows.push({phase,ms:now-last,calls,bytes,logic:f.timing.logic,submit:f.timing.draw,
    writes:+cv.dataset.remainsWrites||0,retained:+cv.dataset.remainsTiles||0,
    composite:+cv.dataset.remainsComposite||0,baked:+cv.dataset.remainsBaked||0,
    geom:+cv.dataset.remainsBytes||0,living:s.population.total,marks:s.marks.length,pending:+bomb.pending,blasts:+bomb.blasts,
    exploded:+bomb.explosions,cached:+cv.dataset.settled||0,passes:+cv.dataset.remainsPasses||0,
    skipped:+cv.dataset.nativeVoidTiles||0,deferred:+cv.dataset.deferredLcd||0,staticBytes:+cv.dataset.nativeStaticUpload});
   last=now;
  };
  const frames=async(name,n)=>{for(let i=0;i<n;i++)await sample(name);};
  await frames('warm',6);
  const initial={patches:f.materialField().count,holes:f.coverage().count,through:f.coverage().fraction,w,h,dpr:devicePixelRatio};
  await frames('live-only',24);
  // Recreate the same initial remains before each sample so the 24-bomb
  // group cannot accidentally measure an empty scene after natural fading.
  const seedRemains=(n=200)=>{
   s.marks.length=0;
   seed=177;
   for(let i=0;i<n;i++){
    const b=spawnBug(w,h,i%5,i%5,{x:18+Math.random()*(w-36),y:55+Math.random()*(h-132)},roster[i%roster.length]);
    const m=makeSquash(b,i%2?'collapse':'stain',1,undefined,3);
    m.age=.8+Math.random()*.25;
    s.marks.push(m);
   }
  };
  seedRemains();
  await frames('remains-no-bombs',24);
  seedRemains();
  for(let i=0;i<s.marks.length;i++)s.marks[i].age=(i%50)*.075;
  await frames('mixed-ages',24);
  seedRemains();
  for(const m of s.marks)m.age=3.04;
  await frames('resting',10);
  // Do not count time waiting for the next frame as time spent placing a bomb.
  for(const count of [3,24,5,6]){
   if(count===5||count===6){
    seedRemains(209);
    s.marks.forEach((m,i)=>m.age=i<38?.03:i<96?3.65+.01*(i-38):1.9);
   }else seedRemains();
   const start=+bomb.explosions;
   for(let i=0;i<count;i++)f.placeBomb(w*(.20+(i%6)*.115),h*(.35+Math.floor(i/6)*.1));
   const deadline=performance.now()+65000;
   do{if(performance.now()>deadline)throw Error('Unfinished blast '+JSON.stringify(rows.slice(-1)));
    await sample(+bomb.explosions===start?'fuse-'+count:'blast-'+count);}
   while(+bomb.explosions<start+count||+bomb.blasts>0);
   await frames('after-'+count,5);
   if(count===24)await frames('recovery',18);
  }
  await frames('mixed-recovery',18);
  return {initial,rows,errors:+game.frameErrors||0,ready:game.ready,loss,gl:gl.getError(),clip:f.clipEngine(),exploded:+bomb.explosions};
 });
 fs.writeFileSync(out+'/'+label+'.json',JSON.stringify(result,null,2));
 console.log('LATE_SETUP',label,JSON.stringify({...result,rows:undefined}));
 assert.equal(result.initial.patches,17593);assert.equal(result.initial.holes,4);
 assert.equal(result.exploded,38);assert.equal(result.gl+result.loss+result.errors,0);
 for(const count of [3,24,5,6])assert(result.rows.some(r=>r.phase==='blast-'+count&&r.blasts>=count));
 assert.equal(result.ready,'true');assert.equal(result.clip.recoveryFailures+result.clip.unhandled,0);
 assert(result.rows.some(r=>r.phase==='remains-no-bombs'&&r.marks>=200&&r.pending===0&&r.blasts===0));
 if(label==='candidate'){
  assert(result.rows.some(r=>r.cached>0&&r.skipped>0));
  assert(result.rows.some(r=>r.phase==='resting'&&r.cached>=200&&r.geom===0));
 }
 for(const phase of new Set(result.rows.map(r=>r.phase))){
  const rows=result.rows.filter(r=>r.phase===phase);
  const q=(k,p=.5)=>+rows.map(r=>r[k]).sort((a,b)=>a-b)[Math.ceil(p*rows.length)-1].toFixed(2);
  console.log('LATE_RESULT '+JSON.stringify({label,phase,frames:rows.length,ms:q('ms'),p95:q('ms',.95),max:q('ms',1),calls:q('calls'),bytes:q('bytes'),logic:q('logic'),submit:q('submit'),marks:q('marks'),living:q('living'),cached:q('cached'),composite:q('composite'),hits:rows.filter(r=>r.composite>0).length,builds:rows.filter(r=>r.baked>0).length,passes:q('passes'),geom:q('geom'),rowsWritten:q('writes'),retained:q('retained',1),skipped:q('skipped'),deferred:q('deferred',1),staticMax:q('staticBytes',1)}));
 }
 await select('repair');await page.locator('#restart-accept').click();
 await page.waitForFunction(()=>window.infestationTest.getScene().marks.length===0&&window.infestationTest.materialField().count===0&&document.querySelector('#game').dataset.round==='initial');
 assert.deepEqual(errors,[]);
 console.log('LATE_OK',label,process.env.GITHUB_SHA);
}finally{clearTimeout(limit);await browser.close();}
