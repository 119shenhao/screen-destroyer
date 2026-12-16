// Compare two development servers, original main on 4175 and candidate on 4174.
// Use the actual renderer, damage engine and scene. No stock guest population cap.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.SCREEN_DESTROYER_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({executablePath:process.env.SCREEN_DESTROYER_CHROMIUM,
 args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info','--autoplay-policy=no-user-gesture-required']});
try{
 for(const count of [100,300,500])for(const mode of ['original','off','on']){
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'en-US'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   let seed=1897;
   Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  });
  await page.goto('http://127.0.0.1:'+(mode==='original'?4175:4174)+'/?infestation-test'+(mode==='off'?'&no-bug-audio':''));
  await page.waitForSelector('#game[data-ready=true]');
  await page.waitForTimeout(600);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const cpu=async()=>(await cdp.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value;
  const before=await cpu(),start=Date.now();
  const data=await page.evaluate(async count=>{
   const {spawnBug}=await import('/src/bugs.ts');
   const f=window.infestationTest,s=f.getScene(),{w,h}=f.size();
   let seed=19;
   Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   s.bugs=Array.from({length:count},(_,i)=>spawnBug(w,h,i%5,i%5,{x:24+i%20*18,y:32+Math.floor(i/20)*29}));
   const dt=[],cost=[];
   let last=performance.now(),begin=last,k=0,hits=0;
   do{
    await new Promise(requestAnimationFrame);
    const now=performance.now();dt.push(now-last);last=now;
    // Repeat a non-lethal beam over the same grid without changing population.
    const result=s.damageEngine.resolve({source:'freeze',x:40+(k*37)%310,y:60+(k*11)%620,radius:110,amount:.03});
    cost.push(performance.now()-now);hits+=result.affected;k++;
   }while(last-begin<10000);
   const pct=a=>{a.sort((a,b)=>a-b);return [.5,.95,.99].map(q=>+a[Math.floor(a.length*q)].toFixed(2));};
   if(document.querySelector('#game').dataset.frameError||!f.timing.draw)throw Error('Renderer stopped');
   return {fps:k*1000/(last-begin),ms:last-begin,frames:pct(dt),attack:pct(cost),hits,remaining:s.bugs.length,
    heap:performance.memory.usedJSHeapSize,audio:window.bugAudioStats?.(),state:document.querySelector('#game').dataset.audioState};
  },count);
  const mainThreadPercent=100000*(await cpu()-before)/(Date.now()-start);
  console.log(JSON.stringify({mode,count,mainThreadPercent,...data,errors}));
  assert.deepEqual(errors,[]);assert(data.hits>0);assert.equal(data.state,'running');
  if(mode==='on')assert(data.audio.peak<=12&&data.audio.counts[3].played>0);
  await page.close();
 }
}finally{await browser.close();}
