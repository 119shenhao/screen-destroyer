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
 const native=await browser.newPage({viewport:{width:390,height:844}});
 await native.addInitScript(()=>{window.jsbridge_android={isAllWeaponsOwned:()=>false,isBillingReady:()=>false,prepareRewardedAd(){}};});
 await native.goto(url);await native.waitForSelector('#game[data-ready=true]');
 assert.equal(await native.locator('#developer-panel').count(),0);assert.equal(await native.locator('.weapon-row button[data-locked=true]').count(),9);
 console.log('DEVELOPER_PREVIEW_UNLOCK_RESET_REWARD_AND_NATIVE_ISOLATION_OK');
}finally{await browser.close();}
