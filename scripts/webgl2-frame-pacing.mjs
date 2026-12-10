// Frame pacing diagnostics: software Chromium is not an iPhone GPU benchmark.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.RUNNER_TEMP+'/preview-test/node_modules/playwright');
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const base='http://127.0.0.1:4173/';
const results={backend:'SwiftShader software rendering',viewport:'428x926 at DPR 3',scenarios:{}};
try{
 const page=await browser.newPage({viewport:{width:428,height:926},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  const samples=[];let start=0,last=0;
  window.__perfStart=()=>{samples.length=0;last=0;start=performance.now();};
  window.__perfStop=()=>{const duration=performance.now()-start;start=0;return {duration,samples:samples.slice()};};
  function tick(t){if(start){if(last)samples.push(t-last);last=t;}requestAnimationFrame(tick);}requestAnimationFrame(tick);
 });
 await page.goto(base,{waitUntil:'networkidle'});await page.waitForSelector('#game[data-ready="true"]');
 async function select(id){if(!(await page.locator('#tool-menu').isVisible()))await page.locator('#tools').click();await page.locator('#'+id).click();}
 async function reset(){await select('repair');await page.waitForTimeout(200);}
 async function begin(){await page.evaluate(()=>window.__perfStart());}
 async function end(name){const {duration,samples}=await page.evaluate(()=>window.__perfStop());assert(samples.length>0,name+' no animation frames');const sorted=samples.slice().sort((a,b)=>a-b),q=p=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))];results.scenarios[name]={durationMs:Math.round(duration),frames:samples.length,fps:Math.round(1000*samples.length/samples.reduce((a,b)=>a+b,0)*10)/10,p50Ms:q(.5),p95Ms:q(.95),maxMs:sorted.at(-1),over33ms:samples.filter(x=>x>33.34).length,over50ms:samples.filter(x=>x>50).length};}
 await begin();await page.waitForTimeout(1500);await end('idle');
 await select('bomb');await begin();
 for(const [x,y] of [[120,220],[220,260],[300,330],[130,410],[240,470]])await page.touchscreen.tap(x,y);
 await page.waitForFunction(()=>Number(document.querySelector('#bomb-overlay').dataset.explosions)>=5,null,{timeout:30000});await page.waitForTimeout(2200);await end('fiveBombs');
 await reset();await select('flamethrower');await page.mouse.move(120,220);await begin();await page.mouse.down();
 try{for(let i=0;i<3;i++){await page.mouse.move(310,240+i*100,{steps:5});await page.waitForTimeout(650);await page.mouse.move(110,290+i*100,{steps:5});await page.waitForTimeout(650);}
 await page.waitForFunction(()=>document.querySelector('#extra-flames').dataset.jet==='true',null,{timeout:20000});
 }finally{await page.mouse.up();}
 await page.waitForTimeout(1800);await end('flameSweepAndAfterburn');
 assert.deepEqual(errors,[]);
}finally{console.log('FRAME_PACING_REPORT',JSON.stringify(results));await writeFile('webgl2-frame-pacing.json',JSON.stringify(results,null,2));await browser.close();}
