import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeStore,browserStore,bounded,migrate} from '../src/save.ts';
import {profile,savedPort} from '../src/profile.ts';
import {openWallet,catalog} from '../src/economy/core.ts';
import {queue} from '../src/feedback-queue.ts';

const fresh={read:async()=>null};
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
  const w=await openWallet(profile(fresh,store));
  assert.equal(w.snapshot().balance,catalog().initial);
  formats.push((await store('profile',{op:'get'})).value);
  const pets={schemaVersion:2,pets:[{name:'雪',level:1}]};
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
test('migrate once through v1 to v2, retain unknown fields and old rights',async()=>{
 const {call,map}=memory();
 const old=JSON.stringify({version:1,revision:19,balance:451,owned:['laser'],marks:[],lastTime:0,adUntil:0,extension:{n:3}});
 let reads=0;
 const legacy={read:async()=>{reads++;return old;}};
 const w=await openWallet(profile(legacy,call));
 assert.equal(w.snapshot().rubies,0);
 await w.buy('bomb');
 const again=await openWallet(profile(legacy,call));
 assert.deepEqual(again.snapshot().owned,['laser','bomb']);
 assert.equal(again.snapshot().balance,101);assert.equal(reads,1);
 assert.deepEqual(JSON.parse(map.get('profile').value).extension,{n:3});
 assert.equal(JSON.parse(migrate('{"schemaVersion":1}',()=>{})).schemaVersion,2);
});
test('pending purchase, simultaneous credits, spend, interrupted ad and replay after restart',async()=>{
 const {call}=memory(),restart=()=>openWallet(profile(fresh,call));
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
 const w=await openWallet(profile(fresh,call));
 const stale=await openWallet(profile(fresh,call));
 await w.checkpoint(3);await assert.rejects(stale.checkpoint(4));
 const original=map.get('profile').value;
 const full=(k,q)=>q.op==='get'?call(k,q):Promise.reject(Error('Quota'));
 const blocked=await openWallet(profile(fresh,full));
 await assert.rejects(blocked.checkpoint(5));assert.equal(map.get('profile').value,original);
 for(const bad of ['{','null','{}',JSON.stringify({...JSON.parse(original),schemaVersion:9})]){
  map.set('profile',{token:'x',value:bad});
  await assert.rejects(openWallet(profile(fresh,call)));assert.equal(map.get('profile').value,bad);
 }
 map.clear();await assert.rejects(openWallet(profile({read:async()=>original},full)));
 assert.equal(map.size,0);
 await assert.rejects(openWallet(profile({read:async()=>{throw Error('offline');}},call)));
 await assert.rejects(openWallet(profile(fresh,nativeStore({}))));
 await assert.rejects(bounded(new Promise(()=>{}),5));assert.equal(map.size,0);
});
test('same-generation mirror recovers corruption, dual damage fails closed',async()=>{
 const db=database(),store=await browserStore(db);
 await openWallet(profile(fresh,store));
 new Uint8Array(db.map.get('a:profile').data)[0]^=1;
 await openWallet(profile(fresh,store));
 new Uint8Array(db.map.get('b:profile').data)[0]^=1;
 await assert.rejects(openWallet(profile(fresh,store)));
});
test('pending legacy feedback remains bound and subsequent writes use only the new store',async()=>{
 const {call,map}=memory();
 const legacy=JSON.stringify({version:1,revision:8,items:[{data:{message:'old',feedback_id:'id'},next:0,tries:0}]});
 const port=savedPort(async op=>{
  if(op==='context')return {openid:'abcd'};
  assert.equal(op,'-1');return legacy;
 },call);
 await queue(port,null).enqueue('new','en',null,'1');
 assert.deepEqual(JSON.parse(map.get('outbox').value).items.map(x=>x.data.message),['old','new']);
});
