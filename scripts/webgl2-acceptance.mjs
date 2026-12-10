// Browser acceptance of all migrated game layers. Software Chromium is a
// correctness gate; its frame times are diagnostics, not phone benchmarks.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.RUNNER_TEMP+'/preview-test/node_modules/playwright');
const base='http://127.0.0.1:4173/';
const out='webgl2-acceptance';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const errors=[],warnings=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(/context lost|too many active webgl|feedback loop/i.test(m.text()))warnings.push(m.text());});
 await page.addInitScript(()=>{
  const original=HTMLCanvasElement.prototype.getContext,contexts=new Map();
  window.__acceptanceGL=contexts;window.__acceptanceLost=[];
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   const ctx=original.call(this,type,...args);
   if(type==='webgl2'&&ctx&&!contexts.has(this)){contexts.set(this,ctx);this.addEventListener('webglcontextlost',()=>window.__acceptanceLost.push(this.id));}
   return ctx;
  };
 });
 await page.goto(base,{waitUntil:'networkidle'});
 await page.waitForSelector('#game[data-ready="true"]');
 const wait=async(id,key,predicate='positive')=>page.waitForFunction(({id,key,predicate})=>{
  const v=document.getElementById(id)?.dataset[key];
  return predicate==='true'?v==='true':Number(v)>0;
 },{id,key,predicate},{timeout:20000});
 async function select(id){
  if(!(await page.locator('#tool-menu').isVisible()))await page.locator('#tools').click();
  await page.locator('#'+id).click();
  await page.waitForFunction(id=>document.querySelector('#game').dataset.mode===id,id);
 }
 async function reset(){
  if(!(await page.locator('#tool-menu').isVisible()))await page.locator('#tools').click();
  await page.locator('#repair').click();
  await page.waitForTimeout(150);
 }
 async function checkGL(label,logical,visible=true){
  const report=await page.evaluate(({logical,visible})=>{
   const layer=document.getElementById(logical),host=document.getElementById(layer?.dataset.gpuGroup??logical);
   const gl=window.__acceptanceGL.get(host),all=[...window.__acceptanceGL].map(([c,g])=>({id:c.id,error:g.getError(),lost:g.isContextLost()}));
   let pixels=0;
   if(gl&&visible){
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
    const w=host.width,h=host.height,buf=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buf);
    for(let i=3;i<buf.length;i+=4)if(buf[i]>16)pixels++;
   }
   return {logical,host:host?.id,renderer:layer?.dataset.renderer,exists:!!gl,pixels,contexts:all.length,all,lost:window.__acceptanceLost.slice()};
  },{logical,visible});
  console.log('SCENE_GPU_REPORT',label,JSON.stringify(report));
  assert(report.exists,label+' missing native context');assert.equal(report.contexts,1,'all scene passes must share one WebGL2 context');
  if(visible)assert(report.pixels>12,label+' produced no visible pixels');
  assert(report.all.every(x=>x.error===0&&!x.lost),JSON.stringify(report.all));
  assert.deepEqual(report.lost,[]);assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
  await page.screenshot({path:out+'/'+label+'.png'});
  return report;
 }
 await wait('bug-overlay','active');
 await checkGL('01-bugs','bug-overlay');
 await reset();await select('hammer');
 for(let i=0;i<3;i++){await page.touchscreen.tap(170,280);await page.waitForTimeout(180);}
 await page.waitForFunction(()=>Number(document.querySelector('#game').dataset.hits)>0);
 await checkGL('02-fracture','fracture-overlay');
 await checkGL('03-hammer','impact-overlay');
 const weapons=[
  ['smg','shot-damage','holes','smg-overlay','positive'],
  ['drill','drill-damage','holes','drill-overlay','positive'],
  ['saw','saw-damage','cells','saw-overlay','positive'],
  ['tesla','tesla-damage','scars','tesla-overlay','positive'],
  ['laser','extra-damage','laserCells','extra-overlay','positive'],
  ['flamethrower','extra-flames','jet','extra-flames','true'],
  ['freeze','extra-damage','frostCells','extra-overlay','positive'],
  ['acid','extra-damage','cells','extra-overlay','positive'],
  ['shotgun','shotgun-damage','holes','shotgun-damage','positive']
 ];
 for(const [mode,damage,key,live,predicate] of weapons){
  await reset();await select(mode);
  await page.mouse.move(185,320);await page.mouse.down();
  try{
   await wait(damage,key,predicate);
   if(mode==='saw'){await page.mouse.move(215,340,{steps:8});}
   await checkGL('weapon-'+mode,live);
   if(damage!==live)await checkGL('damage-'+mode,damage);
  }finally{await page.mouse.up();}
 }
 await reset();await select('bugs');
 for(const [x,y] of [[85,160],[155,200],[245,260],[315,340],[110,390],[250,430]])await page.touchscreen.tap(x,y);
 await page.waitForFunction(()=>Number(document.querySelector('#bug-overlay').dataset.active)>=6);
 await select('bomb');
 for(const [x,y] of [[70,250],[150,250],[230,250],[310,250],[100,400],[280,400]])await page.touchscreen.tap(x,y);
 await page.waitForFunction(()=>Number(document.querySelector('#bomb-overlay').dataset.explosions)>=4);
 await checkGL('stress-bombs','bomb-overlay',false);
 await select('flamethrower');
 await page.mouse.move(100,180);await page.mouse.down();
 try{
  await page.mouse.move(300,480,{steps:24});
  await wait('extra-flames','gpuBlobs');
  const frameTimes=await page.evaluate(()=>new Promise(resolve=>{
   let last=0;const times=[];function tick(t){if(last)times.push(t-last);last=t;if(times.length>=45)resolve(times);else requestAnimationFrame(tick);}requestAnimationFrame(tick);
  }));
  const sorted=frameTimes.slice().sort((a,b)=>a-b);
  console.log('SOFTWARE_FRAME_DIAGNOSTICS',JSON.stringify({samples:sorted.length,medianMs:sorted[Math.floor(sorted.length*.5)],p95Ms:sorted[Math.floor(sorted.length*.95)],maxMs:sorted.at(-1)}));
  await checkGL('stress-fire','extra-flames');
 }finally{await page.mouse.up();}
 await reset();
 await page.setViewportSize({width:844,height:390});
 await page.waitForTimeout(300);await checkGL('landscape','screen');
 console.log('ALL_WEAPON_ACCEPTANCE_OK');
}finally{await browser.close();}
