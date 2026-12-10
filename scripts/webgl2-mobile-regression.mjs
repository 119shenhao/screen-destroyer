import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.RUNNER_TEMP+'/preview-test/node_modules/playwright');
const out='webgl2-mobile-regression';
await fs.mkdir(out,{recursive:true});
const local='http://127.0.0.1:4173/';
for(let i=0;i<60;i++){try{if((await fetch(local)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results=[];
const run=async(name,url)=>{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'en-US',reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const rows=[];
 const choose=async id=>{if(!(await page.locator('#tool-menu').isVisible()))await page.locator('#tools').click();await page.locator('#'+id).click();};
 try{
  await page.goto(url,{waitUntil:'networkidle',timeout:45000});await page.waitForSelector('#game[data-ready="true"]');
  for(const id of ['acid','flamethrower','freeze']){
   await choose('repair');await choose('hammer');
   for(let i=0;i<5;i++){await page.touchscreen.tap(195,340);await page.waitForTimeout(350);}
   await choose(id);
   await page.evaluate(()=>{window.__frameIntervals=[];let old=performance.now();window.__regressionSampling=true;const f=t=>{if(!window.__regressionSampling)return;window.__frameIntervals.push(t-old);old=t;requestAnimationFrame(f);};requestAnimationFrame(f);});
   await page.mouse.move(145,320);await page.mouse.down();
   try{for(let i=0;i<12;i++){await page.mouse.move(145+(i%4)*25,320+Math.floor(i/4)*35);await page.waitForTimeout(350);}}finally{await page.mouse.up();}
   await page.waitForTimeout(1800);
   const row=await page.evaluate(id=>{
    window.__regressionSampling=false;const a=window.__frameIntervals.sort((a,b)=>a-b),p=n=>a[Math.floor((a.length-1)*n)]??0;
    const h=document.getElementById('gpu-weapon-group-0'),d=document.getElementById('extra-damage');
    const context=h?.getContext('webgl2');const glError=context?.getError();
    return {weapon:id,frames:a.length,p50:p(.5),p95:p(.95),max:a.at(-1),over50:a.filter(x=>x>50).length,ready:document.getElementById('game').dataset.ready,cells:Number(d.dataset.cells),atlas:h?.dataset.effectAtlas,glError,perf:h?.dataset.perf?JSON.parse(h.dataset.perf):null};
   },id);
   rows.push(row);console.log(name,JSON.stringify(row));
   await page.screenshot({path:out+'/'+name+'-'+id+'.png',timeout:60000});
   assert.equal(row.ready,'true');assert(row.cells>0,'No damage cells: '+id);
   if(name==='candidate'){assert.equal(row.glError,0,'GL error '+id);if(id==='acid'||id==='freeze')assert(Number(row.atlas)>0,'Missing native atlas: '+id);}
   assert.deepEqual(errors,[]);
  }
 }finally{results.push({name,rows,errors});await fs.writeFile(out+'/report.json',JSON.stringify({renderer:'Chromium SwiftShader; not mobile GPU timing',results},null,2));await page.close();}
};
try{
 // Baseline network availability must not prevent candidate correctness checks.
 await run('candidate',local+'?perf=1');
 try{await run('production','https://119shenhao.github.io/screen-destroyer/');}catch(e){console.warn('Baseline unavailable or changed',String(e));}
}finally{await browser.close();}
