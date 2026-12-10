import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.RUNNER_TEMP+'/native-engine-test/node_modules/playwright');
const url='http://127.0.0.1:4173/engine-lab.html';
let ready=false;for(let i=0;i<60;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}assert(ready,'Preview server unavailable');
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const report={environment:'Chromium SwiftShader, identical sprite workload only; not phone or full game',rows:[]};
await fs.mkdir('native-engine-results',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:950},deviceScaleFactor:1,hasTouch:true,isMobile:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url,{waitUntil:'networkidle'});await page.waitForFunction(()=>!!window.nativeEngineLab);
 const check=await page.evaluate(()=>window.nativeEngineLab.verify());report.correctness=check;
 assert(check.before[3]>0,'Asset must render');assert.deepEqual(check.before,check.after,'Unchanged damage must survive local update');assert.deepEqual(check.cleared,[0,0,0,0]);assert.equal(check.error,0);assert.equal(check.atlas,65);
 for(const count of [100,500,1500])for(const kind of ['canvas','native']){
  const row=await page.evaluate(({kind,count})=>window.nativeEngineLab.benchmark(kind,count,90),{kind,count});report.rows.push(row);console.log('NATIVE_ENGINE_BENCH',JSON.stringify(row));
  if(kind==='native'){assert.equal(row.draws,2);assert.equal(row.uploads,count*64);}
  await page.screenshot({path:'native-engine-results/'+kind+'-'+count+'.png'});
 }
 assert.deepEqual(errors,[]);console.log('NATIVE_ENGINE_CORRECTNESS',JSON.stringify(check));
}finally{await fs.writeFile('native-engine-results/report.json',JSON.stringify(report,null,2));await browser.close();}
