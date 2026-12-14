import assert from 'node:assert/strict';
import {catalog} from '../src/economy/core.ts';

export async function verifyCommerce(browser,url){
 for(const platform of ['ios','android']){
  const page=await browser.newPage({viewport:platform==='ios'?{width:390,height:844}:{width:820,height:1180},locale:'zh-CN',isMobile:true,hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.route('https://idcenter.nbn369.com/api/time',r=>r.fulfill({body:'1800000000000',headers:{'Access-Control-Allow-Origin':'*'}}));
   const endpoint='https://verify.invalid/v1/verify';
   await page.route(endpoint,r=>{
    const row=JSON.parse(r.request().postData());
    assert.equal(row.platform,platform);assert.equal(row.productId,catalog().packs[0].productId);
    return r.fulfill({json:{...row,status:'verified',id:'a'.repeat(64),coins:200,version:1,consumed:false},headers:{'Access-Control-Allow-Origin':'*'}});
   });
   await page.addInitScript(({platform,packs,endpoint})=>{
    const prefix=platform==='ios'?'fromiOS_':'fromAndroid_';
    const send=(name,r)=>queueMicrotask(()=>window[prefix+name](JSON.stringify(r)));
    const meta={platform,env:'test'};
    const host={
     isAllWeaponsOwned:()=>sessionStorage.legacy==='yes',isBillingReady:()=>true,
     restoreUnlockAll(){sessionStorage.legacy='yes';send(platform==='ios'?'RestoreResult':'UnlockAllRestoreResult',{success:true});},
     queryProductPrices(){throw Error('retired price');},purchaseUnlockAll(){throw Error('retired purchase');},
     prepareRewardedAd(){},showRewardedAd(weapon,requestId){
      const r={weapon,requestId,earned:true};
      send('RewardedResult',r);send('RewardedResult',r);
     },
     economy(key,value){
      if(key==='-1')return sessionStorage.money??'new';
      if(key==='-2')return 'none';
      if(key==='-3')return 'ok';
      if((JSON.parse(sessionStorage.money??'{}').revision??0)!==Number(key))throw Error('outdated');
      sessionStorage.money=value;return 'ok';
     },
     storage(op,k,v){if(op!=='economy')throw Error('wrong namespace');return Promise.resolve(this.economy(k,v));},
     coinCommand(op,data){
      const q=JSON.parse(data);
      if(op==='query')send('CoinPrices',{...meta,endpoint,products:packs.map(({productId},i)=>({productId,localizedPrice:'¥'+(200+i)}))});
      if(op==='buy'){
       if(q.price!=='¥200'||q.owner!==JSON.parse(sessionStorage.money).owner)throw Error('invalid intent');
       const proof=platform==='ios'?'987654321':'test-play-proof-0001';
       const row={...meta,proof,productId:q.productId,status:'purchased'};
       send('CoinResult',row);send('CoinResult',row);
      }
      if(op==='finish'){
       if(JSON.parse(sessionStorage.money).balance!==350)throw Error('early completion');
       send('CoinResult',{...meta,...q,status:'finished'});
      }
     }
    };
    window['jsbridge_'+platform]=host;
   },{platform,packs:catalog().packs,endpoint});
   await page.goto(url);await page.waitForSelector('#game[data-ready=true]');
   await page.click('#bomb');
   const action=name=>page.locator('dialog [data-action='+name+']').click();
   await action('ad');
   await page.waitForFunction(()=>JSON.parse(sessionStorage.money).balance===150);
   await action('shop');
   assert.equal(await page.locator('.packs button:enabled').count(),4);
   await page.locator('.packs button').first().click();
   await page.waitForFunction(()=>JSON.parse(sessionStorage.money).orders?.[0].state==='finished');
   await action('close');await action('buy');
   await page.waitForFunction(()=>JSON.parse(sessionStorage.money).balance===0);
   await page.reload();await page.waitForFunction(()=>document.querySelectorAll('[data-locked=true]').length===8);
   await page.click('#settings');await page.click('#restore-purchases');
   await page.waitForFunction(()=>document.querySelectorAll('[data-locked=true]').length===0);
   assert.deepEqual(errors,[]);
   console.log('COIN_BRIDGE_OK',platform);
  }finally{await page.close();}
 }
}
