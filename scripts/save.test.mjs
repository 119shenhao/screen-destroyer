import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeStore,browserStore,bounded,record} from '../src/save.ts';
import {profile,savedPort} from '../src/profile.ts';
import {openWallet,catalog} from '../src/economy/core.ts';
import {queue} from '../src/feedback-queue.ts';


function memory(){
 const map=new Map();
 const call=async(key,q)=>{
  const row=map.get(key)??{token:'',value:null};
  if(q.op==='get')return row;
  if(row.token!==q.token)throw Error('Conflict');
  const next={token:crypto.randomUUID(),value:q.op==='remove'?null:q.value};
  map.set(key,next);
  return next;
 };
 return {map,call};
}
// Node transaction double: run get callbacks in order, publish all puts together.
function database(){
 const map=new Map();
 const db={transaction(){
  const puts=[],work=[];
  let aborted=false;
  const tx={abort(){aborted=true;},objectStore(){return {
   get(k){const r={};work.push(()=>{r.result=map.get(k);r.onsuccess?.();});return r;},
   put(v,k){puts.push([k,structuredClone(v)]);}
  };}};
  queueMicrotask(()=>{
   for(const fn of work)fn();
   if(aborted)return tx.onabort();
   for(const [k,v] of puts)map.set(k,v);
   tx.oncomplete();
  });
  return tx;
 }};
 return {map,open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req;}};
}
const formats=[];
for(const platform of ['ios','android','web']){
 test(platform+' transport double: schema parity, extension CRUD and stale token protection',async()=>{
  const {call}=memory();
  const store=platform==='web'?await browserStore(database()):nativeStore({async kv(key,raw){
   const reply=await call(key,JSON.parse(raw));
   return platform==='android'?JSON.stringify(reply):reply;
  }});
  const w=await openWallet(profile(store));
  assert.equal(w.snapshot().balance,catalog().initial);
  formats.push((await store('profile',{op:'get'})).value);
  const pets={schemaVersion:1,pets:[{name:'雪',level:1}]};
  let row=await store('extension',{op:'set',token:'',value:JSON.stringify(pets)});
  assert.deepEqual(JSON.parse((await store('extension',{op:'get'})).value),pets);
  pets.pets[0].level++;
  const next=await store('extension',{op:'set',token:row.token,value:JSON.stringify(pets)});
  assert.deepEqual(JSON.parse(next.value),pets);
  await assert.rejects(store('extension',{op:'remove',token:row.token}));
  await store('extension',{op:'remove',token:next.token});
  assert.equal((await store('extension',{op:'get'})).value,null);
 });
}
test('all three platform formats are identical',()=>{
 assert.equal(formats.length,3);assert.equal(new Set(formats).size,1);
});
test('formal V1 skips releases only via sequential migrations, retaining unknown fields',async()=>{
 const {call,map}=memory();
 const old=JSON.stringify({schemaVersion:1,revision:19,balance:451,rubies:20,owned:['laser'],marks:[],lastTime:0,adUntil:0,futureBusinessData:{n:3}});
 await call('profile',{op:'set',token:'',value:old});
 const w=await openWallet(profile(call));
 await w.buy('bomb');
 const again=await openWallet(profile(call));
 assert.deepEqual(again.snapshot().owned,['laser','bomb']);
 assert.equal(again.snapshot().balance,101);
 const value=map.get('profile').value;
 assert.deepEqual(JSON.parse(value).futureBusinessData,{n:3});
 const bad=record(call,'profile',()=>{},[s=>{s.balance=0;throw Error('failed');}]);
 await assert.rejects(bad.read());assert.equal(map.get('profile').value,value);
 const future=record(call,'profile',s=>assert.equal(s.extra,9),[s=>s.extra=8,s=>s.extra++]);
 const next=JSON.parse(await future.read());
 assert.equal(next.schemaVersion,3);assert.equal(next.rubies,20);assert.equal(next.balance,101);
 assert.deepEqual(next.futureBusinessData,{n:3});
 await assert.rejects(openWallet(profile(call)));
 assert.deepEqual(JSON.parse(map.get('profile').value),next);
});
test('pending purchase, simultaneous credits, spend, interrupted ad and replay after restart',async()=>{
 const {call}=memory(),restart=()=>openWallet(profile(call));
 let w=await restart();
 const owner=await w.ensureOwner();
 const proofs=['coins','rubies'].map(currency=>{
  const pack=catalog().packs.find(x=>x.currency===currency&&x.amount===650);
  const p={env:'test',platform:'android',productId:pack.productId,proof:'sample-token-'+currency};
  return [p,{...p,owner,version:1,status:'verified',consumed:false,coins:pack.coins,rubies:pack.rubies,id:(currency==='coins'?'a':'b').repeat(64)}];
 });
 await Promise.all(proofs.map(([p])=>w.queueOrder(p)));
 w=await restart();assert.equal(w.orders().length,2);
 await Promise.all(proofs.map(([p,r])=>w.applyOrder(p,r,10)));
 await Promise.all([w.buy('bomb'),w.buy('laser','rubies')]);
 const id=await w.requestAd(20);
 w=await restart();assert.equal(w.adState().adRequest,id);
 assert.equal(await w.settleAd(id,true,21),true);
 w=await restart();assert.equal(await w.settleAd(id,true,22),false);
 for(const [p,r] of proofs)await w.applyOrder(p,r,22);
 assert.deepEqual((await restart()).snapshot(),{balance:450,rubies:450,owned:['bomb','laser'],lastTime:21});
});
test('stale writers, failed migration and full disk do not initialize or replace real assets',async()=>{
 const {call,map}=memory();
 const w=await openWallet(profile(call));
 const stale=await openWallet(profile(call));
 await w.checkpoint(3);await assert.rejects(stale.checkpoint(4));
 const original=map.get('profile').value;
 const full=(k,q)=>q.op==='get'?call(k,q):Promise.reject(Error('Quota'));
 const blocked=await openWallet(profile(full));
 await assert.rejects(blocked.checkpoint(5));assert.equal(map.get('profile').value,original);
 for(const bad of ['{','null','{}',JSON.stringify({...JSON.parse(original),schemaVersion:9})]){
  map.set('profile',{token:'x',value:bad});
  await assert.rejects(openWallet(profile(call)));assert.equal(map.get('profile').value,bad);
 }
 map.clear();await assert.rejects(openWallet(profile(full)));
 assert.equal(map.size,0);
 await assert.rejects(openWallet(profile(async()=>{throw Error('offline');})));
 await assert.rejects(openWallet(profile(nativeStore({}))));
 await assert.rejects(bounded(new Promise(()=>{}),5));assert.equal(map.size,0);
});
test('same-generation mirror recovers corruption, dual damage fails closed',async()=>{
 const db=database(),store=await browserStore(db);
 await openWallet(profile(store));
 new Uint8Array(db.map.get('a:profile').data)[0]^=1;
 await openWallet(profile(store));
 new Uint8Array(db.map.get('b:profile').data)[0]^=1;
 await assert.rejects(openWallet(profile(store)));
});
test('feedback persists through source changes without legacy transport',async()=>{
 const {call,map}=memory();
 const transport=async op=>{assert.equal(op,'context');return {openid:'abcd'};};
 for(const message of ['old','new'])await queue(savedPort(transport,call),null).enqueue(message,'en',null,'1');
 assert.deepEqual(JSON.parse(map.get('outbox').value).items.map(x=>x.data.message),['old','new']);
});
test('switching authorized pages reuses one profile and keeps the environment on each order',async()=>{
 const {call}=memory();
 const restart=()=>openWallet(profile(nativeStore({kv:(k,q)=>call(k,JSON.parse(q))})));
 const w=await restart();
 const owner=await w.ensureOwner();
 const p={platform:'ios',proof:'12345',env:'test',productId:catalog().packs[1].productId};
 const r={...p,id:'a'.repeat(64),version:1,status:'verified',owner,consumed:false,coins:650,rubies:0};
 await w.queueOrder(p);
 assert.equal(await w.applyOrder(p,{...r,env:'production'},null),false);
 await w.applyOrder(p,r,null);
 const lan=await restart();assert(await lan.buy('bomb'));
 const local=await restart();assert.equal(local.snapshot().balance,400);
 assert.deepEqual(local.snapshot().owned,['bomb']);assert.equal(local.orders()[0].env,'test');
});

test('formal structured state survives corrupt reads, quota and an interrupted first commit',async()=>{
 const {call,map}=memory();
 let lost=true;
 const interrupted=async(k,q)=>{
  const result=await call(k,q);
  if(lost&&q.op==='set'){lost=false;throw Error('Reply lost');}
  return result;
 };
 await assert.rejects(openWallet(profile(interrupted)));
 const restarted=await openWallet(profile(interrupted));
 assert.equal(restarted.snapshot().balance,catalog().initial);
 assert.equal(JSON.parse(map.get('profile').value).revision,1);
 const before=map.get('profile');
 await assert.rejects(openWallet(profile(async()=>{throw Error('I/O error');})));
 assert.equal(map.get('profile'),before);
});
test('Safari 15 texture baking works without roundRect',async()=>{
 const {roundedPath}=await import('../src/webkit.ts');
 const calls=[];
 roundedPath({moveTo(){},arcTo(...args){calls.push(args);},closePath(){}},0,0,60,60,13);
 assert.equal(calls.length,4);assert(calls.every(a=>a[4]===13));
});

import {wallpaperAsset} from '../src/wallpaper.ts';

test('wallpaper survives reopening, rejects stale changes and clears independently',async()=>{
 const memoryStore=memory();
 for(const store of [memoryStore.call,await browserStore(database())]){
  const first=wallpaperAsset(store),old=wallpaperAsset(store);
  const a='data:image/jpeg;base64,YQ==',b='data:image/jpeg;base64,Yg==';
  assert.equal(await first.read(),null);
  await first.replace(a);
  assert.equal(await old.read(),a);
  await first.replace(b);
  await assert.rejects(old.replace(null));
  assert.equal(await wallpaperAsset(store).read(),b);
  await wallpaperAsset(store).replace(null);
  assert.equal(await wallpaperAsset(store).read(),null);
  await wallpaperAsset(store).replace(a);
  assert.equal(await wallpaperAsset(store).read(),a);
 }
});

import {layout,center} from '../src/wallpaper-crop.ts';
import {unpack} from '../src/wallpaper.ts';
test('wallpaper cover, normalized pan, quality boundaries and legacy assets',()=>{
 const src='data:image/jpeg;base64,YQ==';
 assert.deepEqual(unpack(src).crop,center());
 for(const z of [1,2,4]){
  const crop={x:1,y:0,z};
  assert.deepEqual(unpack(JSON.stringify({version:2,src,crop})).crop,crop);
  const view=layout({width:1200,height:800},crop,400,800);
  assert.equal(view.x,view.width-400);
  assert.equal(view.y,0);
  assert.equal(view.quality,1/z);
 }
 assert.throws(()=>unpack(JSON.stringify({version:2,src,crop:{x:1,y:1,z:5}})));
});
