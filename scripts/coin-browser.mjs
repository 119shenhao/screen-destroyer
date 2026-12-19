import assert from 'node:assert/strict';
import {catalog} from '../src/economy/core.ts';

export async function verifyCommerce(browser,url){
 for(const platform of ['ios','android']){
  const page=await browser.newPage({viewport:platform==='ios'?{width:390,height:844}:{width:820,height:1180},locale:'zh-CN',isMobile:true,hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await installTestStore(page,platform);
   await page.goto(url);await page.waitForSelector('#game[data-ready=true]');
   await page.click('#bomb');
   const action=name=>page.locator('dialog [data-action='+name+']').click();
   await action('ad');
   await page.waitForFunction(()=>JSON.parse(sessionStorage.money).balance===150);
   await action('shop');
   assert.equal(await page.locator('.packs button:enabled').count(),3);
   await page.locator('.packs button').first().click();
   await page.waitForFunction(()=>JSON.parse(sessionStorage.money).orders?.[0].state==='finished');
   await action('close');await action('buy');
   await page.waitForFunction(()=>JSON.parse(sessionStorage.money).balance===0);
   await page.reload();await page.waitForFunction(()=>document.querySelectorAll('[data-locked=true]').length===8);
   await page.click('#settings');assert.equal(await page.locator('#restore-purchases, #settings-close, #simulation-mark').count(),0);
   await page.evaluate(platform=>window['jsbridge_'+platform].restoreUnlockAll(),platform);
   await page.waitForFunction(()=>document.querySelectorAll('[data-locked=true]').length===0);
   assert.deepEqual(errors,[]);
   console.log('COIN_BRIDGE_OK',platform);
  }finally{await page.close();}
 }
}

export async function installTestStore(page,platform,preview=false){
   await page.route('https://idcenter.nbn369.com/api/time',r=>r.fulfill({body:'1800000000000',headers:{'Access-Control-Allow-Origin':'*'}}));
   const endpoint='https://verify.invalid/v1/verify';
   await page.route(endpoint,r=>{
    const row=JSON.parse(r.request().postData());
    assert.equal(row.platform,platform);const ruby=preview&&row.productId.endsWith('.rubies.small_bag');
    const pack=catalog().packs[ruby?5:0];
    assert.equal(row.productId,pack.productId);
    return r.fulfill({json:{...row,status:'verified',id:(ruby?'b':'a').repeat(64),coins:pack.coins,rubies:pack.rubies,version:1,consumed:false},headers:{'Access-Control-Allow-Origin':'*'}});
   });
   await page.addInitScript(({platform,packs,endpoint,preview})=>{
    const prefix=platform==='ios'?'fromiOS_':'fromAndroid_';
    const send=(name,r)=>queueMicrotask(()=>window[prefix+name](JSON.stringify(r)));
    const meta={platform,env:'test'};
    const host={
     testCommerce:()=>preview,
     isAllWeaponsOwned:()=>sessionStorage.legacy==='yes',isBillingReady:()=>true,
     restoreUnlockAll(){sessionStorage.legacy='yes';send(platform==='ios'?'RestoreResult':'UnlockAllRestoreResult',{success:true});},
     queryProductPrices(){throw Error('retired price');},purchaseUnlockAll(){throw Error('retired purchase');},
     prepareRewardedAd(){},showRewardedAd(weapon,requestId){
      const r={weapon,requestId,earned:true};
      send('RewardedResult',r);send('RewardedResult',r);
     },
     storageProtocol:()=>1,
     adJournal:op=>op==='read'?'none':'ok',
     kv(key,raw){
      const q=JSON.parse(raw),name=key==='profile'?'money':'test-'+key;
      const token=sessionStorage[name+'-token']??'';
      if(q.op==='get')return {token,value:sessionStorage[name]??null};
      if(token!==q.token)throw Error('outdated');
      sessionStorage[name]=q.value;
      return {token:sessionStorage[name+'-token']=String(Number(token)+1),value:q.value};
     },
     coinCommand(op,data){
      const q=JSON.parse(data);
      if(op==='query')send('CoinPrices',{...meta,endpoint,products:packs.map(({productId},i)=>({productId,localizedPrice:'¥'+(200+i)}))});
      if(op==='buy'){
       const index=preview&&q.productId.endsWith('.rubies.small_bag')?5:0;
       if(q.price!=='¥'+(200+index)||q.owner!==JSON.parse(sessionStorage.money).owner)throw Error('invalid intent');
       const proof=platform==='ios'?String(987654321+index):'test-play-proof-000'+(1+index);
       const row={...meta,proof,productId:q.productId,status:'purchased'};
       send('CoinResult',row);send('CoinResult',row);
      }
      if(op==='finish'){
       const wallet=JSON.parse(sessionStorage.money);
       if(preview&&q.productId?.endsWith('.rubies.small_bag')?wallet.rubies!==650:wallet.balance!==350)throw Error('early completion');
       send('CoinResult',{...meta,...q,status:'finished'});
      }
     }
    };
    window['jsbridge_'+platform]=host;
   },{platform,packs:catalog().packs,endpoint,preview});
}
