// Owner-authorized L3 Chrome/WebGL2 acid runoff diagnosis. Real touch input,
// real weapon, simulation, scene and GPU; no artificial pool injection.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SCREEN_DESTROYER_PLAYWRIGHT??process.env.RUNNER_TEMP+'/native-engine-test/node_modules/playwright');
const out='native-game-results/acid-soak',url='http://127.0.0.1:4174/?infestation-test';
fs.mkdirSync(out,{recursive:true});
const log=(tag,data)=>{const s=tag+' '+JSON.stringify(data);console.log(s);fs.appendFileSync(out+'/events.jsonl',s+'\n');};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const timed=(p,ms,name)=>{let id;return Promise.race([p,new Promise((_,reject)=>{id=setTimeout(()=>reject(Error(name+' timeout')),ms);})]).finally(()=>clearTimeout(id));};
const configs=[{name:'initial-0',population:0,profile:false},{name:'initial-200',population:200,profile:false},{name:'initial-200-profile',population:200,profile:true}];
const results=[];
function stats(values){const a=values.slice().sort((a,b)=>a-b),q=p=>a.length?a[Math.ceil(a.length*p)-1]:null;return {n:a.length,p50:q(.5),p95:q(.95),p99:q(.99),max:a.at(-1)??null,over33:a.filter(v=>v>33.3).length,over50:a.filter(v=>v>50).length,over100:a.filter(v=>v>100).length,over1000:a.filter(v=>v>=1000).length};}
async function run(config){
 let browser,page,cdp,touch=false,failed=null,errors=[],phases=[],info=null;
 const dir=out+'/'+config.name;fs.mkdirSync(dir,{recursive:true});
 const fault=reason=>{errors.push(String(reason));log('ACID_FAULT',{name:config.name,reason:String(reason)});};
 try{
  browser=await chromium.launch({timeout:20000,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
  page=await browser.newPage({viewport:{width:428,height:926},deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'en-US'});
  page.setDefaultTimeout(20000);page.on('crash',()=>fault('renderer crashed'));page.on('pageerror',fault);
  await page.route('https://idcenter.nbn369.com/api/time',r=>r.fulfill({status:200,contentType:'text/plain',headers:{'access-control-allow-origin':'*'},body:'1800000000000'}));
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});await page.waitForSelector('#game[data-ready=true]');
  if(!await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
  if(!await page.locator('#settings-panel').isVisible())await page.locator('#settings').click();
  await page.locator('#developer-unlock-all').click();await page.locator('#settings-close').click();
  if(!await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
  await page.locator('#acid').click();assert.equal(await page.locator('#game').getAttribute('data-mode'),'acid');
  if(await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
  info=await page.evaluate(async cfg=>{
   let seed=42;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const f=window.infestationTest,s=f.getScene(),cv=document.querySelector('#screen'),gl=cv.getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info'),effect=document.querySelector('#extra-overlay'),damage=document.querySelector('#extra-damage');
   s.reset();const {w,h}=f.size();for(let i=0;i<cfg.population;i++)s.place(w*(.08+.84*((i*37%199)/199)),h*(.1+.72*((i*67%199)/199)),w,h);
   const {materialProfiler:mp}=await import('/src/material-profiler.ts');mp.setEnabled(cfg.profile);
   const observed=[];let phase=null,previous=0,longObserver;
   try{longObserver=new PerformanceObserver(list=>{if(phase)for(const e of list.getEntries())if(e.startTime>=phase.start&&phase.tasks.length<2000)phase.tasks.push(e.duration);});longObserver.observe({type:'longtask'});}catch{}
   cv.addEventListener('webglcontextlost',()=>console.error('ACID_GL_LOST'));
   function snapshot(){return {...f.acidState(),draws:Number(effect.dataset.acidDraws||0),renderer:effect.dataset.acidRenderer,instances:Number(cv.dataset.nativeLiquidInstances||0),fieldBytes:Number(cv.dataset.nativeLiquidFieldBytes||0),regionPixels:Number(cv.dataset.nativeLiquidRegionPixels||0),paintCells:Number(damage.dataset.paintCells||0),particles:Number(effect.dataset.particles||0),logic:f.timing.logic,draw:f.timing.draw,upload:Number(cv.dataset.nativeStaticUpload||0),heap:performance.memory?.usedJSHeapSize??null};}
   function tick(t){if(phase){if(previous&&phase.frames.length<12000){const q=snapshot();phase.frames.push({ms:t-previous,...q});}previous=t;}else previous=0;requestAnimationFrame(tick);}
   requestAnimationFrame(tick);
   window.__acidProbe={
    begin(name){mp.reset();phase={name,start:performance.now(),gameStart:f.time(),before:snapshot(),clipBefore:f.clipEngine(),frames:[],tasks:[]};previous=0;},
    end(){const p=phase;phase=null;if(longObserver)for(const e of longObserver.takeRecords())if(e.startTime>=p.start)p.tasks.push(e.duration);return {...p,wallMs:performance.now()-p.start,gameSeconds:f.time()-p.gameStart,after:snapshot(),clipAfter:f.clipEngine(),profile:mp.snapshot(),frameErrors:Number(document.querySelector('#game').dataset.frameErrors||0),lost:gl.isContextLost()};},
    sampleCount(){return phase?.frames.length??0;},
    peak(){return {pools:Math.max(0,...(phase?.frames??[]).map(f=>f.pools)),falling:Math.max(0,...(phase?.frames??[]).map(f=>f.falling))};},
    checkpoint(){return {error:gl.getError(),lost:gl.isContextLost(),state:snapshot(),clip:f.clipEngine()};}
   };
   return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),version:gl.getParameter(gl.VERSION),dpr:devicePixelRatio,canvas:[cv.width,cv.height],state:f.acidState(),engine:f.clipEngine().engine};
  },config);
  assert.equal(info.engine,'bounded-hybrid');assert.equal(info.state.alive,config.population);log('ACID_START',{config,info,sha:process.env.GITHUB_SHA});
  cdp=await page.context().newCDPSession(page);
  const rect=await page.locator('#screen').boundingBox();assert.ok(rect);
  const point=(u,v)=>({x:Math.round(rect.x+rect.width*u),y:Math.round(rect.y+rect.height*v),id:1,radiusX:3,radiusY:3,force:1});
  const send=(type,points)=>timed(cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points}),10000,'touch '+type);
  const begin=name=>timed(page.evaluate(n=>window.__acidProbe.begin(n),name),10000,'begin '+name);
  async function end(name){
   const p=await timed(page.evaluate(()=>window.__acidProbe.end()),15000,'end '+name);
   fs.writeFileSync(dir+'/'+name+'.json',JSON.stringify(p));
   const max=k=>Math.max(0,...p.frames.map(f=>f[k]??0)),select=f=>f.falling>0;
   const row={name,wallMs:p.wallMs,gameSeconds:p.gameSeconds,frames:stats(p.frames.map(f=>f.ms)),flowingFrames:stats(p.frames.filter(select).map(f=>f.ms)),logic:stats(p.frames.map(f=>f.logic)),draw:stats(p.frames.map(f=>f.draw)),longTasks:stats(p.tasks),peakPools:max('pools'),peakFalling:max('falling'),peakDraws:max('draws'),peakInstances:max('instances'),peakFieldBytes:max('fieldBytes'),peakRegionPixels:max('regionPixels'),peakCells:max('cells'),peakPatches:max('patches'),peakPaintCells:max('paintCells'),peakHeapBytes:max('heap'),before:p.before,after:p.after,clipBefore:p.clipBefore,clipAfter:p.clipAfter,frameErrors:p.frameErrors,lost:p.lost,profile:p.profile.metrics,slowest:p.frames.slice().sort((a,b)=>b.ms-a.ms).slice(0,5)};
   phases.push(row);log('ACID_PHASE',{case:config.name,...row});
   if(p.lost||p.frameErrors||errors.length)throw Error('game/render fault during '+name);
   return row;
  }
  page.on('console',m=>{if(m.text()==='ACID_GL_LOST')fault('context lost');});
  await begin('idle');await pause(2500);await timed(page.waitForFunction(()=>window.__acidProbe.sampleCount()>=8,{},{timeout:25000}),28000,'idle RAF samples');await end('idle');
  // Hold and sweep upper half for 22 wall seconds, varying row and direction.
  // Preserve wall time and the existing 26-pool limit.
  await begin('spray');touch=true;await send('touchStart',[point(.12,.16)]);
  const t=Date.now();let moves=0,lastPoint=point(.12,.16);
  while(Date.now()-t<45000){const elapsed=(Date.now()-t)/1000,cycle=elapsed/2.8,frac=cycle%1,u=.12+.76*(Math.floor(cycle)%2?1-frac:frac),v=.15+.19*((Math.floor(cycle)%3)/2);lastPoint=point(u,v);await send('touchMove',[lastPoint]);moves++;await pause(50);if(elapsed>=22&&moves%3===0){const p=await timed(page.evaluate(()=>window.__acidProbe.peak()),10000,'peak coverage');if(p.pools>=18&&p.falling>=8)break;}}
  // Keep the full sweep. Also hold at the final point so a slow software
  // GPU can exercise many live streams without constantly opening new rows.
  // No injected drops, timer changes, population reduction or lower DPR.
  const sweep=await page.evaluate(()=>window.__acidProbe.peak());
  log('ACID_SWEEP',{case:config.name,...sweep});
  const hold=Date.now();
  do{
   await pause(4000);
   const peak=await timed(page.evaluate(()=>window.__acidProbe.peak()),10000,'stationary coverage');
   if(peak.pools>=18&&peak.falling>=8)break;
  }while(Date.now()-hold<24000);
  // Pulsed fire is a second real input pattern. Do not let a release
  // erase a fault or a dropped hold in the continuous sweep.
  const continuous=await page.evaluate(()=>({...window.__acidProbe.peak(),held:window.infestationTest.acidState().held}));
  log('ACID_CONTINUOUS',{case:config.name,...continuous});
  assert.equal(continuous.held,true);
  for(let i=0;i<24;i++){
   await send('touchEnd',[]);touch=false;
   await send('touchStart',[lastPoint]);touch=true;
   await pause(65);
  }
  await pause(700);
  const spraying=await end('spray');log('ACID_INPUT',{case:config.name,moves,held:spraying.after.held});
  await timed(page.screenshot({path:dir+'/active-viscous.png',timeout:40000}),43000,'active liquid screenshot');
  await begin('release-flow');await send('touchEnd',[]);touch=false;
  await pause(7500);const runoff=await end('release-flow');
  await begin('settled');await pause(2500);await timed(page.waitForFunction(()=>window.__acidProbe.sampleCount()>=8,{},{timeout:25000}),28000,'settled RAF samples');await end('settled');
  const gl=await timed(page.evaluate(()=>window.__acidProbe.checkpoint()),15000,'final GL');log('ACID_GL',{case:config.name,...gl});
  assert.equal(gl.error,0);assert.equal(gl.lost,false);assert.equal(spraying.after.held,true);assert.equal(runoff.after.held,false);
  assert.equal(spraying.after.renderer,'viscous-gpu');assert.ok(spraying.peakInstances>0&&spraying.peakFieldBytes>0,'new renderer must really draw');
  assert.ok(spraying.peakPools>=18&&spraying.peakFalling>=8,'insufficient dense natural runoff; not a passing reproduction');
  assert.ok(runoff.flowingFrames.n>0,'release runoff not exercised');
  assert.ok(phases.every(p=>p.frames.n>0),'no RAF observations');
  await timed(page.screenshot({path:dir+'/final.png',timeout:40000}),43000,'screenshot');
 }catch(e){failed=String(e);log('ACID_CASE_FAILURE',{name:config.name,failed});}
 finally{
  if(touch&&cdp)try{await timed(cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}),2000,'release');}catch{}
  const r={config,info,phases,errors,failed};results.push(r);fs.writeFileSync(out+'/summary.json',JSON.stringify(results,null,2));log('ACID_CASE_SUMMARY',{name:config.name,failed,errors,phases:phases.map(p=>({name:p.name,frames:p.frames,flowingFrames:p.flowingFrames,peakPools:p.peakPools,peakFalling:p.peakFalling,clipAfter:p.clipAfter}))});
  if(browser)try{await timed(browser.close(),5000,'browser close');}catch(e){log('ACID_CLOSE_FAILURE',{name:config.name,error:String(e)});}
 }
}
const hard=setTimeout(()=>{log('ACID_HARD_TIMEOUT',{completed:results.length});process.exit(1);},540000);
try{for(const config of configs)await run(config);}finally{clearTimeout(hard);}
assert.equal(results.length,configs.length);assert.ok(results.every(r=>!r.failed&&!r.errors.length),'acid workload or browser failed; inspect evidence');
// A diagnostic run can complete while showing poor FPS. Do not silently
// treat those measurements as a performance acceptance or a phone result.
