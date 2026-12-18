// L3 only. Keep the mirror out of both bundles, and out of performance samples.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.RUNNER_TEMP+'/native-engine-test/node_modules/playwright');
const out='native-game-results/material-mixed';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
const errors=[];
const watchdog=setTimeout(()=>{console.error('mixed workload timeout');process.exit(1);},270000);
try{
 const page=await browser.newPage({viewport:{width:428,height:926},deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'en-US'});
 page.setDefaultTimeout(35000);
 page.on('crash',()=>errors.push('renderer crash'));
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('https://idcenter.nbn369.com/api/time',r=>r.fulfill({contentType:'text/plain',headers:{'access-control-allow-origin':'*'},body:'1800000000000'}));
 await page.goto('http://127.0.0.1:4174/?infestation-test',{waitUntil:'domcontentloaded'});
 const ready='#game[data-ready=true]';
 await page.waitForSelector(ready);
 page.on('framenavigated',f=>{if(f===page.mainFrame())errors.push('unexpected navigation');});
 const tool=async id=>{
  if(!await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
  await page.locator('#'+id).click();
 };
 await tool('settings');
 await page.locator('#developer-unlock-all').click();
 await page.locator('#settings-close').click();
 await tool('acid');
 if(await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
 const initial=await page.evaluate(async()=>{
  const {MaterialShadow}=await import('/src/material-shadow.ts');
  const mirror=new MaterialShadow(),f=window.infestationTest,cv=document.querySelector('#screen');
  const gl=cv.getContext('webgl2'),s=f.getScene(),{w,h,H}=f.size();
  let seed=42;
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  s.reset();
  for(let i=0;i<200;i++)s.place(w*(.08+.84*((i*37%199)/199)),h*(.1+.72*((i*67%199)/199)),w,h);
  let lost=false,last=0,frames=[],peakHeap=0,peakUpload=0;
  cv.addEventListener('webglcontextlost',()=>{lost=true;});
  function tick(t){
   if(last)frames.push(t-last);
   last=t;peakHeap=Math.max(peakHeap,performance.memory?.usedJSHeapSize??0);
   peakUpload=Math.max(peakUpload,Number(cv.dataset.nativeStaticUpload||0));
   requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  window.checkMaterial=()=>{
   const field=f.materialField(),start=performance.now(),rebuilt=mirror.sync(field,H);
   const syncMs=performance.now()-start,changed=mirror.state.takeDirty().length;
   let probes=0,mismatches=0;
   const examples=[];
   // Offset probes and exact tile seams. All four physical states, including wear.
   for(const [step,dx,dy] of [[6,2.177,1.183],[16,0,0]]){
    for(let y=dy;y<H;y+=step)for(let x=dx;x<390;x+=step){
     const a=f.layers(x,y),b=mirror.layers(x,y);
     probes++;
     if(Object.keys(a).some(k=>a[k]!==b[k])){
      mismatches++;
      if(examples.length<4)examples.push({x,y,a,b});
     }
    }
   }
   const through=mirror.state.throughArea,expected=f.coverage().fraction*390*H;
   const game=document.querySelector('#game').dataset;
   frames.sort((a,b)=>a-b);
   const result={syncMs,changed,rebuilt,probes,mismatches,examples,through,expected,
    shadow:mirror.state.snapshot(),state:f.acidState(),errors:Number(game.frameErrors||0),ready:game.ready,
    clip:f.clipEngine(),gl:gl.getError(),lost:lost||gl.isContextLost(),
    peakHeap,peakUpload,frames:frames.length,p95:frames[Math.floor(frames.length*.95)],max:frames.at(-1)};
   frames=[];last=peakHeap=peakUpload=0;
   return result;
  };
  return {canvas:[cv.width,cv.height],...f.acidState()};
 });
 console.log('MIXED_INITIAL',initial);
 assert.equal(initial.alive,200);
 const check=async stage=>{
  const r=await page.evaluate(()=>window.checkMaterial());
  console.log('MIXED_RESULT '+JSON.stringify({stage,...r}));
  fs.writeFileSync(out+'/'+stage+'.json',JSON.stringify(r,null,2));
  assert.deepEqual(errors,[]);
  assert.equal(r.ready,'true');assert.equal(r.gl,0);assert.equal(r.lost,false);assert.equal(r.errors,0);
  assert.equal(r.clip.recoveryFailures+r.clip.unhandled+r.clip.oversized,0);
  assert.equal(r.mismatches,0);
  assert.ok(Math.abs(r.through-r.expected)<=Math.max(1e-5,r.expected*1e-9));
  assert.ok(r.probes>10000);
  return r;
 };
 const rect=await page.locator('#screen').boundingBox(),cdp=await page.context().newCDPSession(page);
 const touch=(type,u,v)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:rect.x+rect.width*u,y:rect.y+rect.height*v,id:1}]});
 await touch('touchStart',.2,.22);
 for(let i=1;i<=14;i++){await page.waitForTimeout(150);await touch('touchMove',.2+.6*i/14,.22);}
 await touch('touchEnd');await page.waitForTimeout(4100);
 const acid=await check('acid');
 assert.ok(acid.state.cells>0&&acid.shadow.tiles>0);
 await tool('bomb');
 for(let wave=1;wave<=3;wave++){
  await page.evaluate(round=>{
   const f=window.infestationTest,{w,h}=f.size();
   for(let i=0;i<24;i++)f.placeBomb(w*(.14+.14*(i%6)+(round-1)*.005),h*(.22+.14*Math.floor(i/6)));
  },wave);
  await page.waitForFunction(n=>Number(document.querySelector('#bomb-overlay').dataset.explosions)===n,wave*24);
  await page.waitForFunction(()=>document.querySelector('#bomb-overlay').dataset.blasts==='0');
  await check('wave-'+wave);
 }
 await tool('shotgun');
 if(await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
 for(let i=0;i<8;i++)await page.touchscreen.tap(rect.x+rect.width*(.15+.09*i),rect.y+rect.height*.22);
 await page.waitForFunction(()=>Number(document.querySelector('#extra-overlay').dataset.shotgunCaseEmitted)>=8);
 await check('mixed');
 await tool('repair');await page.locator('#restart-accept').click();
 await page.waitForFunction(()=>window.infestationTest.acidState().patches===0);
 const reset=await check('reset');assert.equal(reset.shadow.tiles,0);
 console.log('MIXED_OK',process.env.GITHUB_SHA);
}finally{clearTimeout(watchdog);await browser.close();}
