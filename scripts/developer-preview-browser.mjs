import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SCREEN_DESTROYER_PLAYWRIGHT??process.env.RUNNER_TEMP+'/native-engine-test/node_modules/playwright');
const url='http://127.0.0.1:4173/';
let ready=false;for(let i=0;i<60;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}assert(ready);
const browser=await chromium.launch({executablePath:process.env.SCREEN_DESTROYER_CHROMIUM,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},locale:'en-US'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.waitForSelector('#game[data-ready=true]');
 const locked=()=>page.locator('.weapon-row button[data-locked=true]').count();
 assert.equal(await locked(),0);
 const settings=async()=>{if(!await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();if(!await page.locator('#settings-panel').isVisible())await page.locator('#settings').click();};
 await settings();assert.equal(await page.locator('#settings-panel > :last-child').getAttribute('id'),'developer-panel');
 await page.locator('#developer-reset-unlocks').click();assert.equal(await locked(),9);
 await page.locator('#settings-close').click();await page.locator('#bomb').click();await page.waitForSelector('dialog.weapon-unlock[open]');
 await page.locator('dialog [data-action=ad]').click();await page.waitForFunction(()=>document.querySelector('#game').dataset.mode==='bomb');
 assert.equal(await locked(),8);
 await settings();await page.locator('#developer-reset-unlocks').click();assert.equal(await locked(),9);assert.equal(await page.locator('#game').getAttribute('data-mode'),'hammer');
 await settings();await page.locator('#developer-unlock-all').click();assert.equal(await locked(),0);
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
  await native.goto(url);await native.waitForSelector('#game[data-ready=true]');
  const countLocked=()=>native.locator('.weapon-row button[data-locked=true]').count();
  const openSettings=async()=>{if(!await native.locator('#tool-menu').isVisible())await native.locator('#tools').tap();if(!await native.locator('#settings-panel').isVisible())await native.locator('#settings').tap();};
  assert.equal(await countLocked(),0,platform+' starts with simulated ownership');
  await openSettings();
  assert.equal(await native.locator('#settings-panel > :last-child').getAttribute('id'),'developer-panel');
  await native.locator('#developer-reset-unlocks').scrollIntoViewIfNeeded();
  await native.locator('#developer-reset-unlocks').tap();
  assert.equal(await countLocked(),9);
  await native.evaluate(()=>{
   window.fromiOS_BillingReady();window.fromAndroid_BillingReady();
   window.fromiOS_PurchaseResult('{"code":0}');window.fromAndroid_GooglePlayResult('{"code":0}');
  });
  assert.equal(await countLocked(),9,'native callbacks must not grant simulated access');
  await native.locator('#settings-close').scrollIntoViewIfNeeded();await native.locator('#settings-close').tap();
  await native.locator('#bomb').tap();await native.waitForSelector('dialog.weapon-unlock[open]');
  await native.locator('dialog [data-action=ad]').tap();
  await native.waitForFunction(()=>document.querySelector('#game').dataset.mode==='bomb');
  assert.equal(await countLocked(),8);
  await openSettings();await native.locator('#developer-reset-unlocks').scrollIntoViewIfNeeded();await native.locator('#developer-reset-unlocks').tap();
  assert.equal(await countLocked(),9);assert.equal(await native.locator('#game').getAttribute('data-mode'),'hammer');
  await openSettings();await native.locator('#developer-unlock-all').scrollIntoViewIfNeeded();await native.locator('#developer-unlock-all').tap();
  assert.equal(await countLocked(),0);
  assert.deepEqual(await native.evaluate(()=>window.__billingCalls),[],'preview must never call real billing methods');
  assert.deepEqual(nativeErrors,[]);
  await native.close();
 }
 console.log(process.argv.includes('--smoke')?'DEVELOPER_PREVIEW_SMOKE_OK':'DEVELOPER_PREVIEW_UNLOCK_RESET_REWARD_AND_NATIVE_ISOLATION_OK');
}finally{await browser.close();}
