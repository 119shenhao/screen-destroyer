import {installTestStore} from './coin-browser.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SCREEN_DESTROYER_PLAYWRIGHT??process.env.RUNNER_TEMP+'/native-engine-test/node_modules/playwright');
const url='http://127.0.0.1:4173/';
let ready=false;for(let i=0;i<60;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}assert(ready);
const browser=await chromium.launch({executablePath:process.env.SCREEN_DESTROYER_CHROMIUM,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function shopTest(p,capture=false){
 const shot=async name=>{if(capture)await p.screenshot({path:'native-game-results/'+name+'.png'});};
 const ad=p.locator('dialog [data-action=ad]'),buy=p.locator('dialog [data-action=buy]');
 const tap=async action=>p.locator('dialog [data-action='+action+']').click();
 await p.waitForFunction(()=>document.querySelector('#wallet').textContent.includes('100'));
 assert(await buy.isEnabled());
 await ad.click();
 await p.waitForFunction(()=>document.querySelector('#wallet').textContent.includes('150'));
 assert(await buy.isEnabled());assert.equal(await p.locator('#bomb').getAttribute('data-locked'),'true');
 await shot('dual-weapon');await tap('buyRuby');
 assert(await ad.isHidden());
 assert.equal(await p.locator('[data-sku]:visible').count(),3);
 await shot('shop-rubies');
 await p.locator('[data-sku$=".rubies.small_bag"]').click();
 await p.waitForFunction(()=>document.querySelector('#wallet').textContent.includes('650'));
 await tap('close');
 assert.equal(await p.locator('#bomb').getAttribute('data-locked'),'true');
 await tap('buy');await shot('shop-coins');
 assert.equal(await p.locator('[data-sku]:visible').count(),3);
 await ad.click();await p.waitForSelector('dialog[data-mode=wait]');
 assert.match(await p.locator('.wait strong').innerText(),/^(10:00|09:\d{2})$/);
 await tap('ok');
 await p.locator('[data-sku$=".handful"]:visible').click();
 await p.waitForFunction(()=>document.querySelector('#wallet').textContent.includes('350'));
 await tap('close');assert.equal(await p.locator('#bomb').getAttribute('data-locked'),'true');
 await buy.click();await p.waitForFunction(()=>document.querySelector('#game').dataset.mode==='bomb');
 assert.equal((await p.locator('#wallet').textContent()).trim(),'★ 0  650');
 assert.equal(JSON.parse(await p.evaluate(()=>sessionStorage.money)).rubies,650);
}
async function timeFixture(p){
 await p.route('https://idcenter.nbn369.com/api/time',r=>r.fulfill({status:200,contentType:'text/plain',headers:{'access-control-allow-origin':'*'},body:'1800000000000'}));
}
try{
 const page=await browser.newPage({viewport:{width:390,height:844},locale:'en-US'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await timeFixture(page);await page.goto(url);await page.waitForSelector('#game[data-ready=true]');
 const locked=()=>page.locator('.weapon-row button[data-locked=true]').count();
 assert.equal(await locked(),0);
 const settings=async()=>{if(!await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();if(!await page.locator('#settings-panel').isVisible())await page.locator('#settings').click();};
 await settings();
 assert.equal(await page.locator('#developer-clip-experiment').count(),0);
 assert.equal(await page.locator('#developer-coverage-experiment').count(),0);
 assert.equal(await page.locator('#screen').getAttribute('data-coverage-experiment'),'remaining');
 assert.equal(await page.locator('#screen').getAttribute('data-clip-engine'),'bounded-hybrid');
 const hits=await page.locator('#game').getAttribute('data-hits');
 await page.locator('#support').click();
 const dialog=page.locator('#support-modal');
 await dialog.locator('textarea').fill('   ');
 await dialog.locator('.send').click();
 assert(await dialog.locator('textarea').isVisible());
 await dialog.locator('textarea').fill('preview');
 await dialog.locator('.send').click();
 await dialog.locator('textarea').waitFor({state:'hidden'});
 await dialog.locator('.send').click();
 assert(await dialog.isHidden());
 assert.equal(await page.locator('#game').getAttribute('data-hits'),hits);
 await settings();assert.equal(await page.locator('#settings-panel > :last-child').getAttribute('id'),'developer-panel');
 await page.locator('#developer-reset-unlocks').click();await page.waitForFunction(()=>document.querySelectorAll('.weapon-row button[data-locked=true]').length===9);assert.equal(await locked(),9);
 await page.locator('#settings-close').click();await page.locator('#bomb').click();await page.waitForSelector('dialog.weapon-unlock[open]');
 assert(await page.locator('dialog [data-action=ad]').isDisabled());
 await page.locator('dialog [data-action=cancel]').click();
 assert.equal(await locked(),9);
 await settings();await page.locator('#developer-reset-unlocks').click();await page.waitForFunction(()=>document.querySelectorAll('.weapon-row button[data-locked=true]').length===9);assert.equal(await locked(),9);assert.equal(await page.locator('#game').getAttribute('data-mode'),'smg');
 await settings();await page.locator('#developer-unlock-all').click();assert.equal(await locked(),0);
 await page.click('#settings-close');await page.click('#bomb');
 await page.waitForFunction(()=>document.querySelector('#game').dataset.mode==='bomb');
 await settings();await page.click('#developer-reset-unlocks');
 await page.waitForFunction(()=>document.querySelector('#game').dataset.mode==='hammer');
 assert.equal(await locked(),9);
 await settings();
 const previousRound=await page.locator('#game').getAttribute('data-round');
 const previousThrough=await page.locator('#game').getAttribute('data-through');
 await page.locator('#developer-round-complete').click();
 const complete=page.locator('#round-complete');
 assert(await complete.isVisible());assert(await page.locator('#tool-menu').isHidden());
 assert.equal(await page.locator('#game').getAttribute('data-round'),previousRound);
 assert.equal(await page.locator('#game').getAttribute('data-through'),previousThrough);
 const flow=complete.locator('.dock-flow-canvas');
 await page.waitForFunction(()=>document.querySelector('#round-complete .dock-flow-canvas')?.dataset.flowState==='running');
 assert.equal(await flow.getAttribute('data-flow-period'),'6000');
 assert.equal(await flow.evaluate(c=>c.flowCenters.length),2);
 assert.equal(await page.locator('#round-complete #round-neon-edge').count(),1);
 assert.equal(await page.locator('#tool-dock #dock-edge').count(),1);
 await page.locator('#play-again').click();assert(await complete.isHidden());
 await page.waitForFunction(()=>document.querySelector('#round-complete .dock-flow-canvas')?.dataset.flowState==='paused');
 assert.deepEqual(errors,[]);
 if(!process.argv.includes('--smoke')) for(const platform of ['ios','android']){
  const native=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,locale:'zh-CN'});
  const nativeErrors=[];native.on('pageerror',e=>nativeErrors.push(e.message));
  await native.addInitScript(platform=>{
   window.__billingCalls=[];
   const bridge={};
   for(const name of ['isAllWeaponsOwned','isBillingReady','queryProductPrices','purchaseUnlockAll','restoreUnlockAll','showRewardedAd','prepareRewardedAd']){
    bridge[name]=()=>{window.__billingCalls.push(name);return true;};
   }
   window['jsbridge_'+platform]=bridge;
  },platform);
  await timeFixture(native);await native.goto(url);await native.waitForSelector('#game[data-ready=true]');
  const countLocked=()=>native.locator('.weapon-row button[data-locked=true]').count();
  const openSettings=async()=>{if(!await native.locator('#tool-menu').isVisible())await native.locator('#tools').tap();if(!await native.locator('#settings-panel').isVisible())await native.locator('#settings').tap();};
  assert.equal(await countLocked(),0,platform+' starts with simulated ownership');
  await openSettings();
  assert.equal(await native.locator('#settings-panel > :last-child').getAttribute('id'),'developer-panel');
  await native.locator('#developer-reset-unlocks').scrollIntoViewIfNeeded();
  await native.locator('#developer-reset-unlocks').tap();await native.waitForFunction(()=>document.querySelectorAll('.weapon-row button[data-locked=true]').length===9);
  assert.equal(await countLocked(),9);
  await native.evaluate(()=>{
   window.fromiOS_BillingReady();window.fromAndroid_BillingReady();
   window.fromiOS_PurchaseResult('{"code":0}');window.fromAndroid_GooglePlayResult('{"code":0}');
  });
  assert.equal(await countLocked(),9,'native callbacks must not grant simulated access');
  await native.locator('#settings-close').scrollIntoViewIfNeeded();await native.locator('#settings-close').tap();
  await native.locator('#bomb').tap();await native.waitForSelector('dialog.weapon-unlock[open]');
  assert(await native.locator('dialog [data-action=ad]').isDisabled());
  await native.locator('dialog [data-action=cancel]').tap();
  assert.equal(await countLocked(),9);
  await openSettings();await native.locator('#developer-reset-unlocks').scrollIntoViewIfNeeded();await native.locator('#developer-reset-unlocks').tap();await native.waitForFunction(()=>document.querySelectorAll('.weapon-row button[data-locked=true]').length===9);
  assert.equal(await countLocked(),9);assert.equal(await native.locator('#game').getAttribute('data-mode'),'smg');
  await openSettings();await native.locator('#developer-unlock-all').scrollIntoViewIfNeeded();await native.locator('#developer-unlock-all').tap();
  assert.equal(await countLocked(),0);
  assert.deepEqual(await native.evaluate(()=>window.__billingCalls),[],'preview must never call real billing methods');
  assert.deepEqual(nativeErrors,[]);
  await native.close();
  // The current preview requires explicit testCommerce capability. Test all
  // reward and purchase assertions on the common profile protocol in a clean browser context.
  const testPage=await browser.newPage({viewport:{width:390,height:844},locale:'en-US'});
  testPage.on('pageerror',e=>nativeErrors.push(e.message));
  await installTestStore(testPage,platform,true);
  await testPage.goto(url);await testPage.waitForSelector('#game[data-ready=true]');
  await testPage.click('#settings');await testPage.click('#developer-reset-unlocks');
  await testPage.waitForFunction(()=>document.querySelectorAll('.weapon-row button[data-locked=true]').length===9);
  await testPage.click('#settings-close');await testPage.click('#bomb');
  await shopTest(testPage,platform==='ios');
  assert.equal(await testPage.locator('.weapon-row button[data-locked=true]').count(),8);
  await testPage.reload();await testPage.waitForSelector('#game[data-ready=true]');
  await testPage.click('#settings');await testPage.click('#developer-reset-unlocks');
  await testPage.waitForFunction(()=>document.querySelectorAll('.weapon-row button[data-locked=true]').length===8);
  assert.deepEqual(nativeErrors,[]);
  await testPage.close();
 }
 console.log(process.argv.includes('--smoke')?'DEVELOPER_PREVIEW_SMOKE_OK':'DEVELOPER_PREVIEW_UNLOCK_RESET_REWARD_AND_NATIVE_ISOLATION_OK');
}finally{await browser.close();}
