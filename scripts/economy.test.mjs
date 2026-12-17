import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,openWallet} from '../src/economy/core.ts';
import {nativeVault} from '../src/economy/vault.ts';
import {trustedTime} from '../src/economy/time.ts';
import {PAID_TOOLS} from '../src/weapon-access.ts';
import {readFileSync} from 'node:fs';

function store(){
  return {data:null,writes:0,async read(){return this.data;},
    async replace(expected,data){
      assert.equal(JSON.parse(this.data)?.revision??0,expected);
      this.data=data;this.writes++;
    }};
}
async function funded(){
  const vault=store();await openWallet(vault);
  vault.data=JSON.stringify({...JSON.parse(vault.data),balance:2600});
  return vault;
}

test('all confirmed ids, prices, rewards and pack amounts are detached',async()=>{
  const c=catalog();
  assert.deepEqual(new Set(Object.keys(c.prices)),PAID_TOOLS);
  assert.deepEqual(c.prices,{drill:180,bomb:350,freeze:150,saw:200,shotgun:450,flamethrower:500,acid:220,laser:250,tesla:300});
  assert.equal(Object.values(c.prices).reduce((a,b)=>a+b),2600);
  assert.deepEqual([c.initial,c.bug,c.window,c.quota,c.live,c.ad,c.cooldown],[100,5,60000,3,2,50,600000]);
  assert.deepEqual(c.packs.map(p=>p.amount),[200,650,1200,2600,200,650,1200]);
  assert.deepEqual(c.packs.filter(p=>p.currency==="coins").map(p=>p.productId),['handful','small_bag','large_bag','chest'].map(x=>'com.hao.screendestroyer.coins.'+x));
  c.initial=c.bug=c.ad=c.packs[0].coins=c.prices.bomb=0;
  assert.deepEqual([catalog().initial,catalog().bug,catalog().ad,catalog().packs[0].coins,catalog().prices.bomb],[100,5,50,200,350]);
});
test('first grant once, insufficient funds, free/unknown tools and detached UI',async()=>{
  const v=store(),w=await openWallet(v);
  w.snapshot().owned.push('bomb');
  for(const id of [...PAID_TOOLS,'bugs','smg','hammer','__proto__','constructor'])assert.equal(await w.buy(id),false);
  assert.deepEqual((await openWallet(v)).snapshot(),{balance:100,rubies:0,owned:[],lastTime:0});
  assert.equal(v.writes,1);
});
test('serialized double tap, no repeat charge across restart and concurrent sessions',async()=>{
  const v=await funded(),w=await openWallet(v),stale=await openWallet(v);
  assert.deepEqual(await Promise.all([w.buy('bomb'),w.buy('bomb')]),[true,false]);
  await assert.rejects(stale.buy('laser'));
  const fresh=await openWallet(v);
  assert.equal(await fresh.buy('bomb'),false);
  assert.equal(fresh.snapshot().balance,2250);
  for(const id of PAID_TOOLS)await fresh.buy(id);
  assert.equal(fresh.snapshot().balance,0);
  assert.equal(fresh.snapshot().owned.length,9);
});
test('corrupt, future, negative and overflowing records never reinitialize',async()=>{
  const v=await funded(),record=JSON.parse(v.data);
  for(const bad of [{balance:-1},{balance:0.1},{balance:2**53},{version:2},{owned:['smg']},{marks:[1]},{revision:0},{lastTime:-1},{adUntil:null}]){
    v.data=JSON.stringify({...record,...bad});await assert.rejects(openWallet(v));
  }
  for(v.data of ['','{','null','{}'])await assert.rejects(openWallet(v));
  assert.equal(v.writes,1);
});
test('interruptions before or after commit never expose partial ownership or permit stale writes',async()=>{
  for(const committed of [true,false]){
    const v=await funded(),w=await openWallet(v);
    v.replace=async(_,s)=>{if(committed)v.data=s;throw Error('lost reply');};
    await assert.rejects(w.buy('bomb'));await assert.rejects(w.buy('acid'),/Reopen/);
    const state=(await openWallet(v)).snapshot();
    assert.deepEqual([state.balance,state.owned],committed?[2250,['bomb']]:[2600,[]]);
  }
});
test('both native transports require explicit fresh state and commit acknowledgement',async()=>{
  for(const ios of [true,false]){
    let data='new';
    const exchange=(rev,value)=>{if(rev==='-1')return data;assert.equal(rev,'0');data=value;return 'ok';};
    const host=ios?{jsbridge_ios:{storage:async(op,...args)=>{assert.equal(op,'economy');return exchange(...args);}}}:{jsbridge_android:{economy:exchange}};
    await openWallet(nativeVault(host));
    assert.equal((await openWallet(nativeVault(host))).snapshot().balance,100);
    data='';await assert.rejects(openWallet(nativeVault(host)));
  }
  await assert.rejects(openWallet(nativeVault({})));
  await assert.rejects(openWallet(nativeVault({jsbridge_android:{economy:r=>r==='-1'?'new':'failed'}})));
});
test('time is monotonic, shared, bounded, rollback resistant and never restored as live',async()=>{
  const v=store(),w=await openWallet(v),epoch=1800000000000;
  let tick=0,calls=0,result=String(epoch);
  const clock=trustedTime(0,w.checkpoint,async()=>{calls++;return result;},()=>tick);
  assert.equal(clock.now(),null);await Promise.all([clock.sync(),clock.sync()]);assert.equal(calls,1);
  tick=600000;result=String(epoch-1);await clock.sync();await clock.sync();assert.equal(calls,2);
  assert.equal(clock.now(),epoch+tick);
  tick=1200000;assert.equal(clock.now(),null);
  const next=trustedTime((await openWallet(v)).snapshot().lastTime,w.checkpoint,async()=>result,()=>tick);
  await next.sync();assert.equal(next.now(),null);
  tick+=15000;result='bad';await next.sync();assert.equal(next.now(),null);
  tick+=30000;result=String(epoch+tick);await next.sync();assert.equal(next.now(),epoch+tick);
  tick--;assert.equal(next.now(),null);
});
test('preview uses a separate vault and no wall clock enters trusted time',()=>{
  const read=p=>readFileSync(new URL('../src/economy/'+p+'.ts',import.meta.url),'utf8');
  assert.match(read('start'),/simulated\?\s*\{read:async\(\)=>bounded\(previewVault\(indexedDB\).*:nativeVault\(host\)/);
  assert.match(read('start'),/openWallet\(profile\(legacy\),simulated/);
  assert.doesNotMatch(read('time'),/Date\.|new Date/);
  assert.doesNotMatch(read('vault'),/localStorage|sessionStorage/);
});

import {eligible,playerKill,rewardScene,coinSamples,coinCountAt,coinCountSamples,coinFeedbackTiming} from '../src/economy/rewards.ts';
import {BugScene} from '../src/bugs.ts';
test('only natural fifth band at registration, never measured by scaled size',()=>{
 for(const birth of ['initial','ordinary','expansion','first','wave','rescue','brood','manual','scene','zone',null]){
  for(let band=0;band<=4;band++)assert.equal(eligible({birth,band,size:100}),band===4&&['initial','ordinary','expansion','first','wave','rescue'].includes(birth));
 }
 const s=new BugScene();for(let i=0;i<40;i++)assert(s.place(50,70,390,844).band<4);
});
test('origin, not equipped weapon, determines every actual fatality',()=>{
 for(const [cause,sources] of Object.entries({fire:['fire','flamethrower'],acid:['acid'],laser:['laser'],blast:['bomb'],mechanical:['saw','drill'],hammer:['hammer'],gun:['shotgun','smg'],electric:['tesla'],predation:[],competition:[],unknown:[]})){
  for(const source of ['fire','flamethrower','acid','laser','bomb','saw','drill','hammer','shotgun','smg','tesla','freeze','creature',undefined]){
   assert.equal(playerKill({cause,origin:{source}}),sources.includes(source));
  }
 }
});
test('independent rolling quota, simultaneous cap, hidden identity, restart and offline payout',async()=>{
 const v=store(),w=await openWallet(v),a={},b={},c={};
 assert.equal(await w.mark({},null),false);
 assert.deepEqual(await Promise.all([w.mark(a,1000),w.mark(b,1001),w.mark({},1002)]),[true,true,false]);
 assert.equal(await w.mark(a,2000),false);
 w.release(b);assert.equal(await w.mark(c,3000),true);
 assert.deepEqual(await Promise.all([w.collect(a),w.collect(a),w.collect(b)]),[true,false,false]);
 w.release(c);
 assert.equal(await w.mark({},5000),false);
 const load=await openWallet(v);assert.equal(load.snapshot().balance,105);
 assert.equal(await load.mark({},999),false);assert.equal(await load.mark({},60999),false);
 assert.equal(await load.mark({},61000),true);
});
test('real BugScene death before NEW commits exactly once even when visual is cancelled',async()=>{
 const v=store(),wallet=await openWallet(v),s=new BugScene();
 const account=Promise.resolve({wallet,now:()=>1000,firstSync:Promise.resolve()});
 const old=globalThis.document;
 let celebrations=0;
 try{
  globalThis.document={createElement:()=>({setAttribute(){},remove(){},style:{}}),querySelector:()=>({append(){}})};
  s.rewards=rewardScene(account,()=>celebrations++);s.start(390,844);
  await new Promise(r=>setImmediate(r));
  const b=s.bugs[0];b.escape={state:'hidden'};s.rewards.draw();b.escape=undefined;s.rewards.birth(b);
  s.damageEngine.resolve({source:'laser',x:b.x,y:b.y,radius:45,amount:5});
  s.reset();await new Promise(r=>setImmediate(r));
  assert.equal((await openWallet(v)).snapshot().balance,105);
  assert.equal(JSON.parse(v.data).marks.length,1);assert.equal(celebrations,0);
  assert(coinSamples(24000).some(x=>x>.3));
 }finally{globalThis.document=old;}
});

test('reward marker follows the head, hides and restores with the bug',async()=>{
 const wallet=await openWallet(store()),nodes=[];
 const old=globalThis.document;
 try{
  globalThis.document={createElement:()=>({setAttribute(){},remove(){this.removed=true;},style:{}}),querySelector:()=>({append(node){nodes.push(node);}})};
  const scene=rewardScene(Promise.resolve({wallet,now:()=>1000,firstSync:Promise.resolve()}),()=>{});
  const b={band:4,birth:'ordinary',x:100,y:100,angle:0,size:50};
  scene.birth(b);await new Promise(r=>setImmediate(r));
  assert.equal(nodes.length,1);const node=nodes[0];assert.equal(node.className,'reward-coin');
  scene.draw();assert.equal(node.hidden,false);assert.equal(node.style.transform,'translate3d(111px,75px,0)');
  b.x=389;b.y=0;scene.draw();assert.equal(node.style.transform,'translate3d(400px,-25px,0)');
  b.escape={state:'hidden'};scene.draw();assert.equal(node.hidden,true);
  b.escape=undefined;scene.draw();assert.equal(node.hidden,false);
  scene.reset();assert.equal(node.removed,true);
  assert.equal(wallet.snapshot().balance,100);
 }finally{globalThis.document=old;}
});

import {shopCopy} from '../src/locales/shop.ts';
import {listing} from './store-copy.mjs';
import {prices} from '../src/economy/products.ts';
test('all UI locales and official 180 store entries, no ambiguous price fallback',()=>{
 assert.equal(listing().length,180);
 assert.equal(Object.keys(shopCopy).length,30);
 for(const row of listing())assert.equal(shopCopy[row.locale].filter(Boolean).length,12);
 const products=catalog().packs.map((p,i)=>({...p,localizedPrice:'¥'+i}));
 assert.equal(prices({products}).size,6);
 assert.equal(prices({products:[...products,products[0]]}).size,5);
 assert.equal(prices({products:[{productId:products[0].productId,price:12}]}).size,0);
});
test('ad rewards require a durable request, trusted time, exact correlation and atomic cooldown',async()=>{
 const v=store(),a=await openWallet(v);
 assert.equal(await a.requestAd(null),null);
 const cancel=await a.requestAd(100);
 assert(await a.settleAd(cancel,false,null));
 const id=await a.requestAd(101);
 assert.equal(await a.requestAd(200),null);
 assert.equal(await a.settleAd(cancel,true,210),false);
 const b=await openWallet(v);
 assert.equal(await b.settleAd(id,true,null),false);
 assert.deepEqual(await Promise.all([b.settleAd(id,true,210),b.settleAd(id,true,210)]),[true,false]);
 const c=await openWallet(v);
 assert.equal(c.snapshot().balance,150);
 assert.equal(await c.requestAd(600209),null);
 assert(await c.requestAd(600210));
 assert.equal(await c.previewPack(catalog().packs[0].productId),false);
 assert.equal(await c.resetPreviewOwnership(),false);
});
import {adSession} from '../src/economy/ads.ts';
test('restart replays only durable earned id, never dismissal or stale journal',async()=>{
 for(const earned of [false,true]){
  const v=store(),w=await openWallet(v),id=await w.requestAd(1000);
  const wallet=await openWallet(v),ack=[];
  const session=adSession({wallet,now:()=>2000,firstSync:Promise.resolve()},
   {earned:async()=>earned?id:'other',acknowledge:async key=>ack.push(key)},()=>{});
  await new Promise(r=>setImmediate(r));
  session.result({weapon:'coins',requestId:id,earned:true});
  assert.equal(wallet.snapshot().balance,earned?150:100);
  assert.deepEqual(ack,earned?[id]:[]);
  assert.equal(wallet.adState().adRequest,undefined);
 }
});
test('production entry excludes retired offers and preserves legacy entitlement and restore',()=>{
 const src=readFileSync(new URL('../src/monetization.ts',import.meta.url),'utf8');
 assert.doesNotMatch(src,/purchaseUnlockAll|queryProductPrices|\.reward\(/);
 assert.match(src,/restoreUnlockAll/);assert.match(src,/isAllWeaponsOwned/);
});

import {orders,endpoint,validProof,lookup,H2PAY_APPLE} from '../src/economy/orders.ts';
const payment=(i=0)=>({env:'test',platform:'android',proof:'sample-token-'+i,productId:catalog().packs[i].productId});
const receipt=(owner,i=0)=>({...payment(i),owner,id:String(i).repeat(64),version:1,coins:catalog().packs[i].coins,status:'verified',consumed:false});
test('exact four signed grants, persistent pending, double notification and finalization',async()=>{
 const v=store();let w=await openWallet(v);const owner=await w.ensureOwner();
 for(let i=0;i<4;i++){
  const p=payment(i),r=receipt(owner,i);
  assert(await w.queueOrder(p));
  w=await openWallet(v);
  assert.equal(w.orders()[i].state,'pending');
  assert.equal(await w.finalized(p),false);
  for(const patch of [{owner:'other'},{env:'production'},{version:2},{coins:0},{consumed:true},{productId:'wrong'},{status:'pending'},{id:'bad'}]){
   assert.equal(await w.applyOrder(p,{...r,...patch},null),false);
  }
  await Promise.all([w.applyOrder(p,r,null),w.applyOrder(p,r,null)]);
  w=await openWallet(v);assert.equal(w.orders()[i].state,'credited');
  assert(await w.finalized(p));assert.equal(await w.finalized(p),false);
  await w.applyOrder(p,r,300);
 }
 assert.equal(w.snapshot().balance,4750);
 assert.equal(await w.ensureOwner(),owner);
 assert.equal(w.orders().length,4);
});
test('revoked grant never replays or makes balance negative',async()=>{
 for(const spend of [true,false]){
  const w=await openWallet(store()),p=payment(),r=receipt(await w.ensureOwner());
  await w.queueOrder(p);await w.applyOrder(p,r,null);
  if(spend)await w.buy('tesla');
  await w.applyOrder(p,{...r,status:'revoked'},null);
  await w.applyOrder(p,r,null);
  assert.equal(w.orders()[0].state,spend?'review':'revoked');
  assert.equal(w.snapshot().balance,spend?0:100);
 }
});
test('order transport only finalizes after durable credit and recovers consumed confirmations',async()=>{
 const old=globalThis.window;
 globalThis.window={setTimeout:()=>1};
 try{
  const v=store(),wallet=await openWallet(v),owner=await wallet.ensureOwner();
  let finish=0,consumed=false;
  const p=payment(),session=orders(wallet,{...p,endpoint:'https://example.org/v1/verify'},()=>{
   assert.equal(JSON.parse(v.data).balance,300);finish++;
  },()=>2000,()=>{},async()=>({...receipt(owner),consumed}));
  await Promise.all([session.receive(p),session.receive(p)]);assert.equal(finish,1);
  consumed=true;await session.receive(p);
  assert.equal(wallet.orders()[0].state,'finished');assert.equal(wallet.snapshot().balance,300);
  assert(!endpoint('http://example.org/v1/verify'));assert(endpoint('https://example.org/v1/verify'));
  assert(!validProof({...p,platform:'ios'}));assert(validProof({...p,platform:'ios',proof:'4321'}));
 }finally{globalThis.window=old;}
});

test('migrate protected v1, reject invalid ruby fields and preserve shared ownership',async()=>{
 const v=await funded(),old=JSON.parse(v.data);delete old.rubies;old.owned=['bomb'];
 v.data=JSON.stringify(old);
 const w=await openWallet(v);
 assert.deepEqual(w.snapshot(),{balance:2600,rubies:0,owned:['bomb'],lastTime:0});
 assert.equal(await w.buy('bomb','rubies'),false);
 assert.equal(await w.buy('acid','invalid'),false);
 assert(await w.buy('laser'));
 assert.equal((await openWallet(v)).snapshot().balance,2350);
 for(const rubies of [null,-1,1.1,'1',Number.MAX_SAFE_INTEGER+1]){
  v.data=JSON.stringify({...old,rubies});await assert.rejects(openWallet(v));
 }
});
test('nine permanent ruby unlocks, no mixed debit, no second charge',async()=>{
 const v=store(),w=await openWallet(v,true),c=catalog();
 assert.deepEqual(Object.values(c.rubyPrices),[144,280,120,160,360,400,176,200,240]);
 assert.equal(await w.previewPack(c.packs[3].productId),false);
 assert(await w.previewPack(c.packs[4].productId));
 assert.equal(await w.buy('bomb','rubies'),false);
 assert.equal(await w.buy('bomb'),false);
 assert(await w.previewPack(c.packs[5].productId));
 assert(await w.previewPack(c.packs[6].productId));
 assert(await w.previewPack(c.packs[4].productId));
 for(const id of PAID_TOOLS)assert(await w.buy(id,'rubies'));
 assert.deepEqual((await openWallet(v)).snapshot(),{balance:100,rubies:170,owned:[...PAID_TOOLS],lastTime:0});
 const both=await openWallet(await funded(),true);
 await both.previewPack(c.packs[6].productId);
 assert.deepEqual(await Promise.all([both.buy('bomb','rubies'),both.buy('bomb')]),[true,false]);
 assert.equal(both.snapshot().balance,2600);assert.equal(both.snapshot().rubies,920);
});
test('ruby receipts, duplicates, wrong denomination and refunds',async()=>{
 const v=store(),w=await openWallet(v),owner=await w.ensureOwner();
 for(const i of [4,5,6]){
  const p=payment(i),r={...receipt(owner,i),rubies:catalog().packs[i].amount};
  assert(await w.queueOrder(p));
  for(const patch of [{coins:r.rubies},{rubies:0},{rubies:undefined},{productId:payment(i-4).productId}])
   assert.equal(await w.applyOrder(p,{...r,...patch},null),false);
  await Promise.all([w.applyOrder(p,r,null),w.applyOrder(p,r,null)]);
  assert.equal((await openWallet(v)).snapshot().rubies,r.rubies);
  assert(await w.finalized(p));
  assert(await w.applyOrder(p,{...r,status:'revoked'},null));
  assert.equal(await w.applyOrder(p,r,null),false);
  assert.equal(w.snapshot().rubies,0);assert.equal(w.snapshot().balance,100);
 }
 assert.equal(prices({products:[{...catalog().packs[3],localizedPrice:'TEST'}]}).size,0);
 assert.equal(new Set(listing().map(r=>r.productId+'|'+r.locale)).size,180);
});
import {currencyCopy} from '../src/locales/currency.ts';
test('all shop labels cover the same 30 locales',()=>{
 assert.deepEqual(Object.keys(currencyCopy).sort(),Object.keys(shopCopy).sort());
 for(const row of Object.values(currencyCopy))assert.equal(row.filter(x=>x.trim()).length,4);
});

test('reward counter starts at old balance and reaches exact new balance in half a second',()=>{
 assert.deepEqual([0,125,250,375,500,625].map(t=>coinCountAt(100,115,t)),[100,103,107,111,115,115]);
 assert.equal(coinCountAt(100,105,-10),100);
 const halfway=coinCountAt(100,105,250);
 assert.deepEqual([0,100,200,300,400,499,500].map(t=>coinCountAt(100,105,t)),[100,101,102,103,104,104,105]);
 assert.equal(coinCountAt(halfway,110,0),102);
 assert.equal(coinCountAt(halfway,110,500),110);
 assert.equal(coinFeedbackTiming.count,500);
 assert.equal(coinFeedbackTiming.visible,5000);
 assert.equal(coinFeedbackTiming.fade,300);
 const pcm=coinCountSamples(24000);
 assert.deepEqual(pcm,coinSamples(24000));
 assert.equal(pcm[0],0);assert.equal(pcm.at(-1),0);
 assert(pcm.some(x=>x>.3));assert(pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));
});


test('automatic Apple verification sends auto only for iOS and rejects a mismatched wallet environment',async()=>{
 const old=globalThis.fetch,owner='owner',p={...payment(),platform:'ios',proof:'1234'},requests=[];
 let env='test';
 try{
  globalThis.fetch=async(_url,init)=>{requests.push(JSON.parse(init.body));return {ok:true,json:async()=>({...receipt(owner),platform:'ios',env})};};
  await lookup('https://example.org/v1/verify',p,owner,true);
  assert.equal(requests[0].env,'auto');
  env='production';await assert.rejects(lookup('https://example.org/v1/verify',p,owner,true));
  assert.equal(requests[1].env,'auto');
  globalThis.fetch=async(_url,init)=>{requests.push(JSON.parse(init.body));return {ok:true,json:async()=>receipt(owner)};};
  await lookup('https://example.org/v1/verify',payment(),owner,true);
  assert.equal(requests[2].env,'test');
 }finally{globalThis.fetch=old;}
});
test('preview has no fake checkout or reward callback',()=>{
 const src=readFileSync(new URL('../src/monetization.ts',import.meta.url),'utf8');
 assert.doesNotMatch(src,/previewPack\(|localizedPrice:'TEST'|earned:true/);
 assert.match(src,/testCommerce\?\.\(\)===true/);
});


test('Casino H2Pay contract: exact form, stable retry, verified environment and duplicate rejection',async()=>{
 const v=store(),w=await openWallet(v),owner=await w.ensureOwner(),pack=catalog().packs[4];
 const p={platform:'ios',env:'test',productId:pack.productId,proof:'123456',receipt:'YWJjZA==',purchasedAt:1800000000000};
 const good={verified:true,code:'VERIFIED',order_state:'VERIFIED',apple_status:0,duplicate_transaction:false,environment:'Sandbox',order_id:'17',request_record_id:'42',transaction:{platform:'APPLE',environment:'Sandbox',bundle_id:'com.hao.screendestroyer',product_id:p.productId,transaction_id:p.proof,quantity:1,purchase_date_ms:String(p.purchasedAt)}};
 const old=globalThis.fetch,oldWindow=globalThis.window;let response=good;const calls=[];
 try{
  globalThis.window={setTimeout:()=>1};
  globalThis.fetch=async(url,init)=>{assert.equal(url,H2PAY_APPLE);assert.match(init.headers['Content-Type'],/application\/x-www-form-urlencoded/);calls.push(init.body);return {ok:true,json:async()=>response};};
  assert(await w.queueOrder(p));let reloaded=await openWallet(v);assert.equal(reloaded.orders()[0].receipt,p.receipt);
  const a=await lookup(H2PAY_APPLE,reloaded.orders()[0],owner);assert.equal(a.rubies,pack.rubies);assert.equal(a.coins,0);
  const form=Object.fromEntries(new URLSearchParams(calls[0]));
  assert.deepEqual(form,{request_id:'sd-'+owner+'-test-'+p.proof,bundle_id:'com.hao.screendestroyer',product_id:p.productId,transaction_id:p.proof,receipt:p.receipt,openid:owner});
  for(const bad of [{...good,duplicate_transaction:true},{...good,environment:'Production'},{...good,apple_status:21007},{...good,transaction:{...good.transaction,quantity:2}},{...good,transaction:{...good.transaction,transaction_id:'123'}}]){
   response=bad;await assert.rejects(lookup(H2PAY_APPLE,p,owner));
  }
  response=good;let finish=0;const session=orders(reloaded,{platform:'ios',env:'test',endpoint:H2PAY_APPLE},()=>{assert.equal(JSON.parse(v.data).rubies,pack.rubies);finish++;},()=>2000,()=>{});
  await session.receive({...p,receipt:'eHl6'});assert.equal(calls.at(-1),calls[0]);assert.equal(finish,1);
  await session.receive(p);assert.equal(reloaded.snapshot().rubies,pack.rubies);assert(await session.finalized(p));assert.equal(reloaded.orders()[0].receipt,undefined);
  const count=calls.length;session.resume();assert.equal(calls.length,count);
 }finally{globalThis.fetch=old;globalThis.window=oldWindow;}
});

 test('test-ad cooldown opt-in preserves trusted time, idempotency, cancellation and default limits',async()=>{
  const v=store(),w=await openWallet(v,false,undefined,true);
  const first=await w.requestAd(1000);assert(first);assert(await w.settleAd(first,true,1001));
  assert.equal(await w.requestAd(1002),null);
  assert.equal(await w.requestAd(null,true),null);
  assert.equal(await w.requestAd(999,true),null);
  const cancel=await w.requestAd(1002,true);assert(cancel);
  assert.equal(await w.requestAd(1003,true),null);
  assert(await w.settleAd(cancel,false,null));assert.equal(w.adState().adUntil,601001);
  const second=await w.requestAd(1003,true);assert(second);
  const reopened=await openWallet(v,false,undefined,true);
  assert(await reopened.settleAd(second,true,1004));assert.equal(await reopened.settleAd(second,true,1004),false);
  assert.equal(reopened.snapshot().balance,200);assert.equal(reopened.adState().adUntil,601004);
  assert.equal(await reopened.requestAd(1005),null);assert(await reopened.requestAd(601004));
  const prod=await openWallet(store());const id=await prod.requestAd(1000);assert(id);assert(await prod.settleAd(id,true,1001));
  assert.equal(await prod.requestAd(1002,true),null);assert.equal(prod.snapshot().balance,150);
 });

import {newlyRewardedAd} from '../src/economy/purchase-feedback.ts';
test('ad arrival feedback detects a committed reward once, not cancellation or duplicate callbacks',async()=>{
 const wallet=await openWallet(store());
 let before=wallet.snapshot(),prior=wallet.adState().adPaid;
 const arrivals=[];
 wallet.subscribe(()=>{
  const after=wallet.snapshot(),paid=wallet.adState().adPaid;
  if(newlyRewardedAd(prior,paid,before,after))arrivals.push([before.balance,after.balance]);
  before=after;prior=paid;
 });
 const cancelled=await wallet.requestAd(1000);
 assert(await wallet.settleAd(cancelled,false,null));
 const earned=await wallet.requestAd(1001);
 assert(await wallet.settleAd(earned,true,1002));
 assert.equal(await wallet.settleAd(earned,true,1002),false);
 assert(await wallet.checkpoint(1003));
 assert.deepEqual(arrivals,[[100,150]]);
});
