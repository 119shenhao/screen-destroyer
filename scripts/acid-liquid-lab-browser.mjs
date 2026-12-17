import assert from 'node:assert/strict';import fs from 'node:fs';import {createRequire} from 'node:module';const require=createRequire(import.meta.url);const {chromium}=require(process.env.RUNNER_TEMP+'/native-engine-test/node_modules/playwright');
const heavy=process.argv.includes('--heavy');const counts=heavy?[500]:[26,30,100,300];
const out='native-game-results/acid-liquid-lab/'+(heavy?'500':'26-300');fs.mkdirSync(out,{recursive:true});
const stats=a=>{const b=a.slice().sort((x,y)=>x-y),q=p=>b.length?b[Math.ceil(b.length*p)-1]:null;return {n:b.length,p50:q(.5),p95:q(.95),p99:q(.99),max:b.at(-1)??null};};
const results=[];const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info'],timeout:20000});
const limit=setTimeout(()=>{console.error('LIQUID_LAB_TIMEOUT');process.exit(1);},heavy?700000:520000);
try{const page=await browser.newPage({viewport:{width:428,height:926},deviceScaleFactor:3,isMobile:true,hasTouch:true});const faults=[];page.on('pageerror',e=>faults.push(e.message));page.on('crash',()=>faults.push('renderer crashed'));await page.goto('http://127.0.0.1:4174/acid-lab.html',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.acidLab);
for(const n of counts)for(let r=1;r<=3;r++)for(const mode of r%2?['old','new']:['new','old']){
 const raw=await page.evaluate(({mode,n})=>window.acidLab.run(mode,n,42,120),{mode,n});
 const row={mode,n,repeat:r,raf:stats(raw.raf),motion:stats(raw.motion),submit:stats(raw.submit),gpu:stats(raw.gpu),gpuSupported:raw.gpuSupported,gpuDisjoint:raw.gpuDisjoint,peakInstances:raw.peakInstances,drops:raw.drops,merges:raw.merges,emitted:raw.emitted,heap:raw.heap,glError:raw.glError,lost:raw.lost,densityBytes:raw.densityBytes,instanceBytes:raw.instanceBytes};
 results.push(row);fs.writeFileSync(out+'/summary.json',JSON.stringify({results,faults},null,2));console.log('LIQUID_LAB_RESULT '+JSON.stringify(row));assert.equal(raw.glError,0);assert.equal(raw.lost,false);assert.equal(raw.drops,n);assert.equal(raw.raf.length,120);assert.equal(faults.length,0);
 if(r===1){await page.evaluate(()=>window.acidLab.freeze());await page.locator('#liquid-lab').screenshot({path:out+'/'+mode+'-'+n+'.png',timeout:15000});}
}
if(!heavy)for(const mode of ['old','new']){await page.evaluate(m=>{window.acidLab.setup(m,100);},mode);try{const data=await page.evaluate(()=>window.acidLab.video(4));if(data)fs.writeFileSync(out+'/'+mode+'-100.webm',Buffer.from(data.split(',')[1],'base64'));}catch(e){console.log('LIQUID_VIDEO_UNAVAILABLE '+String(e));}}
assert.equal(results.length,counts.length*6);console.log('LIQUID_LAB_SUMMARY '+JSON.stringify({completed:results.length,faults}));
}finally{clearTimeout(limit);await browser.close();}
