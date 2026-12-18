// Real browser WebGL2 soak. Only run from the owner-authorized L3 workflow.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SCREEN_DESTROYER_PLAYWRIGHT??process.env.RUNNER_TEMP+'/native-engine-test/node_modules/playwright');
const out='native-game-results/shotgun-soak';
fs.mkdirSync(out,{recursive:true});
const base=process.env.SCREEN_DESTROYER_DEV_URL??'http://127.0.0.1:4174';
const log=(name,data)=>{const line=name+' '+JSON.stringify(data);console.log(line);fs.appendFileSync(out+'/events.jsonl',line+'\n');};
const limit=600;
let a=42;
const rnd=()=>((a=(Math.imul(a,1664525)+1013904223)>>>0)/4294967296);
const aims=Array.from({length:limit},(_,i)=>{
 // Cluster each four shots around a shared center to build overlapping edges.
 if(i%4===0)globalThis.center=[40+rnd()*310,65+rnd()*650];
 const [x,y]=globalThis.center;return [Math.round(x+(rnd()-.5)*18),Math.round(y+(rnd()-.5)*18)];
});
const cases=[{name:'remaining-200',population:200},{name:'remaining-200-repeat',population:200},{name:'remaining-0-start',population:0}];
const summary=[];
const timeout=(p,ms,label)=>{let t;return Promise.race([p,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error(label+' timeout '+ms+'ms')),ms);})]).finally(()=>clearTimeout(t));};
async function run(config){
 const browser=await chromium.launch({executablePath:process.env.SCREEN_DESTROYER_CHROMIUM,timeout:20000,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
 let page,shot=0,completed=0,last=null,latestClip=null,peakClip=0,failed=null,peakFrame=0,peakPatches=0,peakHoles=0,renderErrors=[],shotTimes=[],lastActual=0;
 let caseStart=Date.now(),previousOver1000=0;
 const name=config.name,dir=out+'/'+name;fs.mkdirSync(dir,{recursive:true});
 const fail=reason=>{renderErrors.push(reason);log('BROWSER_FAULT',{name,shot,reason});};
 try{
  page=await browser.newPage({viewport:{width:428,height:926},deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'en-US'});
  page.on('crash',()=>fail('renderer crashed'));
  page.on('pageerror',e=>fail(e.message));
  page.on('console',m=>{
   const line=m.text();
   if(line.startsWith('SOAK_CLIP_BEGIN ')){
    try{latestClip=JSON.parse(line.slice(16));fs.writeFileSync(dir+'/last-clip.json',JSON.stringify({shot,...latestClip}));}catch(e){fail('clip trace: '+e.message);}
   }else if(line.startsWith('SOAK_CLIP_END ')){
    try{const d=JSON.parse(line.slice(14));if(d.ms>peakClip){peakClip=d.ms;if(latestClip?.id===d.id)fs.writeFileSync(dir+'/peak-clip.json',JSON.stringify({shot,...latestClip,ms:d.ms}));}
      if(d.ms>100)log('BROWSER_SLOW_CLIP',{name,shot,...d});
    }catch(e){fail('clip end: '+e.message);}
   }else if(line.startsWith('SOAK_FAULT '))fail(line);
  });
  await page.route('https://idcenter.nbn369.com/api/time',r=>r.fulfill({status:200,contentType:'text/plain',headers:{'access-control-allow-origin':'*'},body:'1800000000000'}));
  // Avoid external support/commerce traffic while leaving actual audio/rendering enabled.
  await page.goto(base+'/?infestation-test',{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForSelector('#game[data-ready=true]',{timeout:20000});
  const settings=async()=>{if(!await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();if(!await page.locator('#settings-panel').isVisible())await page.locator('#settings').click();};
  await settings();await page.locator('#developer-unlock-all').click();
  assert.equal(await page.locator('#developer-coverage-experiment').count(),0);
  await page.locator('#developer-performance').click();await page.locator('#settings-close').click();
  if(!await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
  await page.locator('#shotgun').click();
  assert.equal(await page.locator('#game').getAttribute('data-mode'),'shotgun');
  // The input handler closes an open tool menu instead of shooting.
  if(await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
  const info=await page.evaluate(async config=>{
   let seed=42;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const f=window.infestationTest,s=f.getScene(),cv=document.querySelector('#screen'),gl=cv.getContext('webgl2'),info=gl.getExtension('WEBGL_debug_renderer_info');
   s.reset();
   const {w,h}=f.size();for(let i=0;i<config.population;i++)s.place(w*(.08+.84*((i*37%199)/199)),h*(.1+.72*((i*67%199)/199)),w,h);
   window.__soakFrames={count:0,max:0,over50:0,over250:0,over1000:0,prev:0};
   window.__soakSteady={count:0,max:0,over50:0,over250:0,over1000:0};
   window.__soakLongTasks={count:0,max:0,total:0};
   try{new PerformanceObserver(list=>{for(const e of list.getEntries()){const r=window.__soakLongTasks;r.count++;r.max=Math.max(r.max,e.duration);r.total+=e.duration;}}).observe({type:'longtask',buffered:true});}catch{}
   function tick(t){const r=window.__soakFrames;if(r.prev){const d=t-r.prev;r.count++;r.max=Math.max(r.max,d);r.over50+=Number(d>50);r.over250+=Number(d>250);r.over1000+=Number(d>1000);if(Number(document.querySelector('#extra-overlay').dataset.shotgunCaseEmitted||0)>5){const q=window.__soakSteady;q.count++;q.max=Math.max(q.max,d);q.over50+=Number(d>50);q.over250+=Number(d>250);q.over1000+=Number(d>1000);}}r.prev=t;requestAnimationFrame(tick);}
   requestAnimationFrame(tick);
   cv.addEventListener('webglcontextlost',()=>console.log('SOAK_FAULT context-lost'));
   const {setClipTrace}=await import('/src/clip.ts');let seq=0,active=0;
   setClipTrace((phase,kind,first,rest,ms)=>{
    if(phase==='begin'){
     // Trace all nontrivial operations before synchronous geometry, including
     // the exact operands. Store only the most recent and peak outside renderer.
     const n=[first,...rest].flat(Infinity).length/2;
     active=n>=150||rest.length>=7?++seq:0;
     if(active)console.debug('SOAK_CLIP_BEGIN '+JSON.stringify({id:active,kind,vertices:n,first,rest}));
    }else if(active){
     console.debug('SOAK_CLIP_END '+JSON.stringify({id:active,kind,ms}));active=0;
    }
   });
   return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),version:gl.getParameter(gl.VERSION),dpr:devicePixelRatio,canvas:[cv.width,cv.height],size:f.size(),mode:cv.dataset.coverageExperiment,clipEngine:f.clipEngine(),alive:s.bugs.filter(b=>!b.dead).length};
  },config);
  log('BROWSER_CASE_START',{name,config,info,sha:process.env.GITHUB_SHA});
  assert.equal(info.mode,'remaining');assert.equal(info.alive,config.population);assert.equal(info.clipEngine.engine,'bounded-hybrid');
  // A stalled touch may never deliver the next in-page counter. Only
  // attach the debugger after 10 seconds, well beyond a normal volley.
  // The original wall clock watchdog stays in force during collection.
  const cdp=await page.context().newCDPSession(page);
  cdp.on('Debugger.paused',event=>{
   const frames=event.callFrames.slice(0,20).map(f=>[f.functionName,f.url,f.location.lineNumber+1]);
   void cdp.send('Debugger.resume').catch(()=>{});
   log('BROWSER_STALL_STACK',{name,shot,frames});
  });
  const sampleStall=async n=>{
   log('BROWSER_TOUCH_PENDING',{name,shot:n});
   try{
    await cdp.send('Debugger.enable');
    if(shot===n&&completed<n)await cdp.send('Debugger.pause');
   }catch(e){log('BROWSER_STACK_UNAVAILABLE',{name,shot:n,error:String(e)});}
  };
  const read=(checkGL=false)=>page.evaluate(checkGL=>{
   const g=document.querySelector('#game'),s=document.querySelector('#screen'),mat=document.querySelector('#material-cores'),extra=document.querySelector('#extra-overlay'),gl=s.getContext('webgl2'),f=window.infestationTest;
   return {hits:Number(g.dataset.hits),actual:Number(extra.dataset.shotgunCaseEmitted||0),patches:Number(mat.dataset.cores||0),holes:Number(g.dataset.outlets||0),alive:f.getScene().bugs.filter(b=>!b.dead).length,marks:f.getScene().marks.length,frames:{...window.__soakFrames},heap:performance.memory?.usedJSHeapSize,upload:Number(s.dataset.nativeStaticUpload||0),logic:f.timing.logic,draw:f.timing.draw,steady:{...window.__soakSteady},longTasks:{...window.__soakLongTasks},boardBuildMs:Number(s.dataset.nativeBoardBuildMs||0),boardUploadMs:Number(s.dataset.nativeBoardUploadMs||0),boardBuilds:Number(s.dataset.nativeBoardBuilds||0),boardBytes:Number(s.dataset.nativeBoardBytes||0),glError:checkGL?gl.getError():null,lost:gl.isContextLost(),ready:g.dataset.ready,geometryEngine:f.clipEngine(),frameErrors:Number(g.dataset.frameErrors||0),hud:document.querySelector('#performance-hud')?.textContent};
  },checkGL);
  // Bounded per-case wall clock; incomplete coverage is explicitly reported.
  caseStart=Date.now();
  for(shot=1;shot<=limit&&Date.now()-caseStart<125000;shot++){
   const [x,y]=aims[shot-1],px=x*428/390,py=y*926/844;
   log('BROWSER_SHOT_BEGIN',{name,shot,x:px,y:py,lastActual,patches:last?.patches,holes:last?.holes});
   const t=performance.now();
   const probe=setTimeout(sampleStall,10000,shot);
   try{await timeout(page.touchscreen.tap(px,py),20000,'touch');}
   finally{clearTimeout(probe);}
   await timeout(page.waitForFunction(prev=>Number(document.querySelector('#extra-overlay').dataset.shotgunCaseEmitted||0)>prev,lastActual,{timeout:15000}),20000,'actual volley');
   last=await timeout(read(),20000,'read state');
   assert.equal(last.actual,lastActual+1,'must execute exactly one volley per tap');lastActual=last.actual;
   const ms=performance.now()-t;shotTimes.push(ms);completed++;
   peakFrame=Math.max(peakFrame,last.frames.max);peakPatches=Math.max(peakPatches,last.patches);peakHoles=Math.max(peakHoles,last.holes);
   log('BROWSER_SHOT_END',{name,shot,wallMs:ms,...last});
   if(last.lost||last.glError||last.ready!=='true'||renderErrors.length||last.frameErrors||last.geometryEngine.oversized||last.geometryEngine.recoveryFailures||last.geometryEngine.unhandled||last.geometryEngine.maxOperationMs>=1000)throw Error('renderer/game fault');
   if(last.frames.over1000>previousOver1000||ms>=1000){log('BROWSER_STALL',{name,shot,wallMs:ms,newLongFrames:last.frames.over1000-previousOver1000,frame:last.frames.max});}previousOver1000=last.frames.over1000;
   if(shot%50===0)await timeout(page.screenshot({path:dir+'/shot-'+shot+'.png',timeout:12000}),15000,'screenshot');
   if(config.population&&shot%20===0)await timeout(page.evaluate(config=>{
    const f=window.infestationTest,s=f.getScene(),{w,h}=f.size();let n=s.bugs.filter(b=>!b.dead).length;
    while(n++<config.population)s.place(w*(.08+.84*((n*37%199)/199)),h*(.1+.72*((n*67%199)/199)),w,h);
   },config),15000,'replenish');
   if(shot===1)assert.equal(last.actual,1);
  }
  const checkpoint=await timeout(read(true),20000,'final GL checkpoint');
  log('BROWSER_GL_CHECKPOINT',{name,shot:completed,...checkpoint});
  if(checkpoint.glError||checkpoint.lost)throw Error('renderer fault at final checkpoint');
  await timeout(page.screenshot({path:dir+'/final.png',timeout:12000}),15000,'final screenshot');
 }catch(e){failed=String(e);log('BROWSER_CASE_FAILURE',{name,shot,error:failed,last,latestClip:latestClip&&{id:latestClip.id,kind:latestClip.kind,vertices:latestClip.vertices}});}
 finally{
  const result={name,completed,requested:limit,coverage:completed===limit?'complete':'time-limited',wallSeconds:(Date.now()-caseStart)/1000,peakFrame,peakClip,peakPatches,peakHoles,peakShotWall:Math.max(0,...shotTimes),renderErrors,failed,last};
  summary.push(result);fs.writeFileSync(out+'/summary.json',JSON.stringify(summary,null,2));log('BROWSER_CASE_SUMMARY',result);
  try{await timeout(browser.close(),5000,'close browser');}catch(e){log('BROWSER_CLOSE_FAILURE',{name,error:String(e)});}
 }
}
const hard=setTimeout(()=>{log('BROWSER_HARD_TIMEOUT',{summary});process.exit(1);},510000);
try{for(const config of cases)await run(config);}finally{clearTimeout(hard);}
assert(summary.every(x=>!x.failed&&!x.renderErrors.length&&x.completed>0&&x.last?.geometryEngine?.engine==='bounded-hybrid'&&x.last.geometryEngine.maxOperationMs<1000),'A real-browser case failed or had a second-scale clipping operation; inspect evidence');
// Time-limited coverage is still reported explicitly, never claimed as 600 complete.
