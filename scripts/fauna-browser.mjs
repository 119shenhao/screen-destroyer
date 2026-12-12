import assert from 'node:assert/strict';
export async function faunaChecks(page,reset,checks){
 await reset(page);
 const ids=await page.evaluate(async()=>{
  const {species}=await import('/src/creatures.ts');
  const scene=window.infestationTest.getScene();
  scene.bugs=[];
  let i=0;
  for(const def of species.values()){
   const b=scene.spawn(390,844,{species:def,point:{x:65+i%3*130,y:135+170*Math.floor(i/3)},source:'scene',band:4,palette:i%5});
   b.angle=-.4;b.pause=4;i++;
  }
  return [...species.keys()];
 });
 await page.waitForFunction(ids=>{
  const a=JSON.parse(document.querySelector('#bug-overlay').dataset.variants);
  return ids.every(id=>a.some(b=>b.species===id&&!b.dead));
 },ids);
 await page.screenshot({path:'native-game-results/fauna.png'});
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
