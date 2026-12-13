import assert from 'node:assert/strict';

export async function verifyHaptics(page,choose){
 const summaries={};
 const packets=()=>page.evaluate(()=>window.__pulses);
 const clear=()=>page.evaluate(()=>{window.__pulses=[];});
 const waitFor=op=>page.waitForFunction(op=>window.__pulses.some(p=>p.op===op),op,{timeout:5000});
 const start=async id=>{
  await choose('repair');await choose(id);await clear();
  await page.mouse.move(155,290);await page.mouse.down();
 };
 for(const id of ['hammer','smg','shotgun','tesla','bomb','drill','saw','laser','acid','freeze','flamethrower']){
  const motor=['drill','saw','laser','acid','freeze','flamethrower'].includes(id);
  await start(id);
  try{
   if(id==='bomb'){
    await page.waitForTimeout(200);
    assert.equal((await packets()).length,0,'placement is silent');
   }
   await waitFor(motor?'start':'play');
   if(motor)await page.waitForTimeout(480);
  }finally{await page.mouse.up();}
  const log=await packets();
  if(motor)assert.equal(log.at(-1).op,'stop',id);
  if(['hammer','shotgun','bomb'].includes(id))assert.equal(log.filter(p=>p.op==='play').length,1,id);
  for(const [i,p] of log.entries()){
   assert.equal(p.v,1);assert(p.pattern.length<=16);
   if(i)assert(p.seq>log[i-1].seq);
   assert(p.pattern.every(e=>e.at+e.ms<=600));
  }
  summaries[id]=log.map(p=>p.op);
 }
 const cases=['pointercancel','blur','sd-haptics-interrupt','pagehide','visibilitychange','landscape','repair','hammer','vibration'];
 for(const reason of cases){
  await start('laser');
  try{
   await waitFor('start');
   if(reason==='landscape'){
    await page.setViewportSize({width:844,height:390});
    await page.waitForFunction(()=>document.querySelector('#portrait-required').open);
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>!document.querySelector('#portrait-required').open);
   }else await page.evaluate(reason=>{
    if(reason==='pointercancel'){
     document.querySelector('#screen').dispatchEvent(new PointerEvent(reason,{pointerId:window.__pointer}));
    }else if(reason==='visibilitychange'){
     Object.defineProperty(document,'hidden',{value:true,configurable:true});
     document.dispatchEvent(new Event(reason));
     delete document.hidden;document.dispatchEvent(new Event(reason));
    }else if(['repair','hammer','vibration'].includes(reason))document.getElementById(reason).click();
    else window.dispatchEvent(new Event(reason));
   },reason);
   await waitFor('stopAll');
   await page.waitForTimeout(350);
   assert.equal((await packets()).at(-1).op,'stopAll',reason);
  }finally{await page.mouse.up();}
  if(reason==='repair')await page.locator('#restart-cancel').click();
  if(reason==='vibration'){
   await clear();await page.touchscreen.tap(155,290);await page.waitForTimeout(300);
   assert.equal((await packets()).length,0);
   await page.evaluate(()=>document.querySelector('#vibration').click());
  }
 }
 // Use an isolated mock shell. No ad, store or purchase request is made.
 await page.addInitScript(()=>{
  window.jsbridge_android={isAllWeaponsOwned:()=>false,isBillingReady:()=>false,
   prepareRewardedAd(){},queryProductPrices(){},vibrate(){window.__double=true;}};
 });
 await page.reload({waitUntil:'networkidle'});
 await page.waitForSelector('#game[data-ready="true"]');
 await start('smg');
 try{
  await waitFor('play');
  await page.evaluate(()=>document.querySelector('#drill').click());
  await page.waitForSelector('dialog.weapon-unlock[open]');
  await waitFor('stopAll');await page.waitForTimeout(350);
  assert.equal((await packets()).at(-1).op,'stopAll');
  assert.equal(await page.evaluate(()=>!!window.__double),false);
 }finally{await page.mouse.up();}
 return {summaries,cases,unlockDialog:true};
}
