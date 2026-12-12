import assert from 'node:assert/strict';
export async function faunaChecks(page,reset,checks){
 await reset(page);
 const ids=await page.evaluate(async()=>{
  const {species}=await import('/src/creatures.ts');
  const scene=window.infestationTest.getScene();
  scene.bugs=[];
  let i=0;
  for(const def of species.values()){
   const b=scene.spawn(390,844,{species:def,point:{x:65+i%3*130,y:85+680*Math.floor(i/3)/Math.ceil(species.size/3)},source:'scene',band:4,palette:i%5});
   b.angle=-.4;b.pause=4;b.team='gallery';i++;
  }
  return [...species.keys()];
 });
 await page.waitForFunction(ids=>{
  const a=JSON.parse(document.querySelector('#bug-overlay').dataset.variants);
  return ids.every(id=>a.some(b=>b.species===id&&!b.dead));
 },ids);
 await page.screenshot({path:'native-game-results/fauna.png'});
 const preview=await page.screenshot({type:'jpeg',quality:86});
 if(process.env.GITHUB_ACTIONS)for(const chunk of preview.toString('base64').match(/.{1,2400}/g))console.log('FAUNA_PREVIEW',chunk);
 const result=await page.evaluate(()=>{
  const s=window.infestationTest.getScene(),gl=document.querySelector('#screen').getContext('webgl2');
  const victims=[];
  for(const b of s.bugs){
   const r=s.damageEngine.resolve({source:'laser',x:b.x,y:b.y-(b.hover??0),radius:2,amount:3});
   if(r.deaths.length===1)victims.push(b.species.id);
  }
  return {victims,error:gl.getError()};
 });
 assert.deepEqual(result.victims,ids);assert.equal(result.error,0);
 await page.waitForFunction(n=>Number(document.querySelector('#game').dataset.kills)===n,ids.length);
 await page.screenshot({path:'native-game-results/fauna-death.png'});
 console.log('RC_STATS',JSON.stringify(result));checks('Species render and death '+ids.join(','));
 await reset(page);
}

export async function mixedSoak(page,reset){
 await reset(page);
 await page.evaluate(async()=>{
  const defs=[...(await import('/src/creatures.ts')).species.values()];
  const s=window.infestationTest.getScene();
  let i=0;
  const replenish=()=>{
   while(s.bugs.length<90){
    s.spawn(390,844,{source:'scene',species:defs[i%defs.length],band:i%5,
     point:{x:30+i%9*40,y:60+Math.floor(i/9)%10*66}});
    i++;
   }
  };
  replenish();
  window.rcSoak={replenish,count:new Set(s.bugs.map(b=>b.species.id)).size};
 });
 await page.screenshot({path:'native-game-results/mixed-rc.png'});
 const result=await page.evaluate(async()=>{
  const s=window.infestationTest.getScene(),gl=document.querySelector('#screen').getContext('webgl2');
  const heap=()=>performance.memory?.usedJSHeapSize;
  const {count,replenish}=window.rcSoak;
  const heapStart=heap(),start=performance.now(),initial=s.ecology.attacks,times=[];
  let last=start;
  do{
   await new Promise(resolve=>requestAnimationFrame(resolve));
   const now=performance.now();
   times.push(now-last);last=now;
   replenish();
  }while(last-start<60000);
  delete window.rcSoak;
  times.sort((a,b)=>a-b);
  const percentile=p=>times[Math.floor((times.length-1)*p)];
  return {count,duration:last-start,frames:times.length,fps:times.length*1000/(last-start),
   p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),attacks:s.ecology.attacks-initial,
   created:s.created,heapStart,heapEnd:heap(),lost:gl.isContextLost(),glError:gl.getError()};
 });
 console.log('RC_STATS',JSON.stringify(result));
 assert.equal(result.count,12);
 assert.ok(result.frames>1&&result.attacks>0&&!result.lost);
 assert.equal(result.glError,0);
 await reset(page);
 return result;
}
