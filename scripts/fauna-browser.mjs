import assert from 'node:assert/strict';
export async function faunaChecks(page,reset,checks){
 await reset(page);
 const ids=await page.evaluate(async()=>{
  const {species}=await import('/src/creatures.ts');
  const scene=window.infestationTest.getScene();
  scene.bugs=[];
  let i=0;
  for(const def of [...species.values(),species.get('termite').soldier]){
   const b=scene.spawn(390,844,{species:def,role:def.role,point:{x:65+i%3*130,y:85+680*Math.floor(i/3)/Math.ceil(species.size/3)},source:'scene',band:4,palette:i%5});
   b.angle=-.4;b.pause=4;b.team='gallery';i++;
  }
  return [...species.keys(),'termite'];
 });
 await page.waitForFunction(ids=>{
  const a=JSON.parse(document.querySelector('#bug-overlay').dataset.variants);
  return a.length===ids.length&&ids.every(id=>a.some(b=>b.species===id&&!b.dead));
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
 assert.equal(result.count,23);
 assert.ok(result.frames>1&&result.attacks>0&&!result.lost);
 assert.equal(result.glError,0);
 await reset(page);
 return result;
}

export async function abilityChecks(page,reset){
 await reset(page);
 const proof=await page.evaluate(async()=>{
  const {species}=await import('/src/creatures.ts');
  const {crawlCapacity,advanceBug}=await import('/src/bugs.ts');
  const s=window.infestationTest.getScene();
  s.bugs=[];
  const add=(id,x,y)=>s.spawn(390,844,{species:species.get(id),point:{x,y},source:'scene',band:4,palette:0});
  const a=add('mantis',140,175),b=add('roach',166,175);
  a.angle=0;a.size=60;b.size=44;a.speed=b.speed=0;
  const p=add('pillbug',200,400),d=add('dragonfly',190,610);
  const m=add('millipede',90,400);m.flee=4;m.speed=0;
  p.flee=4;p.speed=0;d.pause=4;d.flightTime=.5;
  s.ecology.step(s.bugs,.13,s.damageEngine,crawlCapacity,()=>0);
  for(let i=0;i<9;i++){advanceBug(m,.05,390,844);advanceBug(p,.05,390,844);advanceBug(d,.05,390,844);}
  return [b.held?.by===a,b.wounds>0,p.curl===1&&m.curl===1,d.hover>0];
 });
 assert.deepEqual(proof,[true,true,true,true]);
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 await page.screenshot({path:'native-game-results/abilities.png'});
 await reset(page);
 return proof;
}
export async function mixedLoads(page,reset){
 const results=[];
 for(const [target,scenario] of [...[50,100,150,200,500,1000].map(n=>[n,'mixed']),[180,'colonies'],[150,'millipedes']]){
  await reset(page);
  const data=await page.evaluate(async ({target,scenario})=>{
   const {species}=await import('/src/creatures.ts');
   const defs=scenario==='colonies'?['ant','fire_ant','termite'].map(id=>species.get(id)):
    scenario==='millipedes'?[species.get('millipede')]:[...species.values()];
   const f=window.infestationTest,s=f.getScene(),gl=document.querySelector('#screen').getContext('webgl2');
   s.bugs=[];
   const roster={},times=[];
   let i=0,logic=0,draw=0,particles=0;
   const fill=()=>{
    while(s.bugs.length<target){
     const species=defs[i%defs.length];
     const point=scenario==='colonies'?{x:96+i*61%200,y:215+i*103%320}:{x:30+i*61%330,y:65+i*103%685};
     const role=scenario==='colonies'&&species.id==='termite'?(i%4===2?'soldier':'worker'):undefined;
     s.spawn(390,844,{species,role,source:'scene',band:i%5,point});
     i++;
    }
   };
   fill();
   for(const b of s.bugs){
    const key=b.species.role??b.species.id;
    roster[key]=(roster[key]??0)+1;
   }
   const heapStart=performance.memory?.usedJSHeapSize,initial=s.ecology.attacks,start=performance.now();
   let last=start;
   do{
    await new Promise(resolve=>requestAnimationFrame(resolve));
    const now=performance.now();
    times.push(now-last);last=now;
    logic+=f.timing.logic;draw+=f.timing.draw;
    particles=Math.max(particles,Number(document.querySelector('#screen').dataset.nativeParticleInstances||0));
    fill();
   // Four software-rendered frames can span three seconds while the scene
   // advances by at most 200 ms. Keep the real attack requirement below.
   }while(last-start<3000||times.length<4||
     (scenario==='colonies'&&s.ecology.attacks===initial&&last-start<30000));
   times.sort((a,b)=>a-b);
   const n=times.length,pct=p=>times[Math.ceil(n*p)-1];
   return {scenario,target,roster,frames:n,fps:n*1000/(last-start),p50:pct(.5),p95:pct(.95),p99:pct(.99),
    logic:logic/n,draw:draw/n,particles,attacks:s.ecology.attacks-initial,heapStart,
    heapEnd:performance.memory?.usedJSHeapSize,lost:gl.isContextLost(),error:gl.getError()};
  },{target,scenario});
  console.log('MIXED_LOAD',JSON.stringify(data));
  if(scenario==='colonies')assert.ok(data.attacks>0&&data.roster.worker&&data.roster.soldier);
  if(scenario==='millipedes')assert.equal(data.roster.millipede,target);
  assert.equal(Object.values(data.roster).reduce((a,b)=>a+b,0),target);
  assert.ok(data.frames>=4&&Number.isFinite(data.draw+data.logic)&&!data.lost&&!data.error);
  results.push(data);
 }
 await reset(page);
 return results;
}
export async function colonyChecks(page,reset){
 await reset(page);
 const result=await page.evaluate(async()=>{
  const {species}=await import('/src/creatures.ts');
  const {crawlCapacity}=await import('/src/bugs.ts');
  const s=window.infestationTest.getScene();
  s.bugs=[];
  const add=(id,x,y,role)=>Object.assign(s.spawn(390,844,{species:species.get(id),role,
   point:{x,y},source:'scene',band:4,palette:0}),{angle:0,speed:0});
  const guard=add('termite',175,230,'soldier'),worker=add('termite',148,235,'worker');
  const intruder=add('fire_ant',196,230);
  for(let i=0;i<5;i++){
   add('ant',152,430+i*31);
   add('fire_ant',171,430+i*31).angle=Math.PI;
  }
  s.ecology.step(s.bugs,.13,s.damageEngine,crawlCapacity,()=>.5);
  return [guard.mind.target===intruder,worker.mind.state==='flee',intruder.wounds>0,s.ecology.attacks>1];
 });
 assert.deepEqual(result,[true,true,true,true]);
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 await page.screenshot({path:'native-game-results/colonies.png'});
 await reset(page);
 return result;
}
