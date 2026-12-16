import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,verify,randomUUID} from 'node:crypto';
import {openWallet} from '../src/economy/core.ts';
import {signedPayload} from '../src/economy/grant.ts';
import {feedbackText} from '../src/locales/feedback.ts';
import {locales} from '../src/i18n.ts';
import {queue} from '../src/feedback-queue.ts';
import {GameClock} from '../src/game-clock.ts';
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const check=async(s,sig)=>verify('sha256',Buffer.from(s),publicKey,Buffer.from(sig,'base64'));
function vault(){
 let data=null;
 return {read:async()=>data,async replace(rev,text){
  assert.equal(JSON.parse(data)?.revision??0,rev);
  if(this.fail)throw Error('full');
  data=text;
  if(this.lost)throw Error('lost');
 }};
}
function issue(data){
 const g={v:1,result_type:'redemption',status:'issued',feedback_id:data.feedback_id,grant_id:randomUUID(),coins:17,rubies:9,kid:'test-1'};
 g.signature=sign('sha256',Buffer.from(signedPayload(g,data.openid,data.wallet_id)),privateKey).toString('base64');
 return g;
}
test('all locales, nested pauses preserve simulation',()=>{
 assert.equal(locales.length,30);
 for(const l of locales){const a=feedbackText[l].split('|');assert.equal(a.length,12);assert.ok(a.every(Boolean));}
 const c=new GameClock();c.pause(10,'feedback');c.pause(20,'background');c.resume(30,'feedback');
 assert.equal(c.now(40),10);c.resume(50,'background');assert.equal(c.now(60),20);
});
test('legacy owner survives; signed grants bind wallet, amount, identity and environment',async()=>{
 const v=vault(),old=await openWallet(v),owner=await old.ensureOwner();
 const w=await openWallet(v,false,check),openid=randomUUID(),g=issue({...await w.supportBinding(),openid,feedback_id:randomUUID()});
 assert.equal(await w.ensureOwner(),owner);
 for(const patch of [{coins:18},{kid:'live-1'},{grant_id:randomUUID()},{rubies:-1},{signature:''}])
  await assert.rejects(w.settleGrant({...g,...patch},openid));
 await assert.rejects(w.settleGrant(g,randomUUID()));
 const other=await openWallet(vault(),false,check);await other.supportBinding();
 await assert.rejects(other.settleGrant(g,openid));
 v.lost=true;
 assert.deepEqual(await Promise.all([w.settleGrant(g,openid),w.settleGrant(g,openid)]),[true,false]);
 assert.equal((await openWallet(v)).snapshot().balance,117);
 assert.equal(w.snapshot().rubies,9);
});
test('restart, offline, Retry-After, wallet write failure and lost ACK never duplicate',async()=>{
 const v=vault(),openid=randomUUID(),open=()=>openWallet(v,false,check);
 let store='new',post=0,grant,first,ack=0;
 const notices=[],safe=()=>true,notify=n=>notices.push(n);
 const port=async(k,val)=>{
  if(k==='context')return {openid};
  if(k==='-1')return store;
  if(k==='post'){
   const p=JSON.parse(val);
   if(p.ack){
    assert.equal(JSON.parse(await v.read()).balance,117);
    if(++ack===1)throw Error('lost ACK');
    return {http:200,body:{...grant,status:'confirmed'}};
   }
   first??=p;assert.deepEqual(p,first);
   if(++post===1)throw Error('offline');
   if(post===2)return {http:429,retry:'30'};
   grant??=issue(p);
   return {http:200,body:grant};
  }
  assert.equal(Number(k),store==='new'?0:JSON.parse(store).revision);store=val;return 'ok';
 };
 const q=queue(port,await open());
 await q.enqueue('text','en','smg','v1');
 const step=async time=>queue(port,await open()).tick(safe,notify,time);
 for(const t of [0,2000,5000])await step(t);
 assert.equal(post,2);
 await step(32000);v.fail=true;await step(33000);
 assert.equal(ack,0);assert.equal(notices.length,0);
 v.fail=false;
 for(const t of [36000,37000,38000,42000,44000])await step(t);
 assert.equal(ack,2);assert.equal(JSON.parse(store).items.length,0);
 assert.deepEqual(notices,[{status:'credited',coins:17,rubies:9}]);
 assert.equal((await open()).snapshot().balance,117);
});

import {deriveSandboxOwner,sandboxWallet} from '../src/economy/sandbox-owner.ts';
test('sandbox owner v1 vectors and signed-in historical order ownership',async()=>{
 const id='12345678-1234-4123-8123-123456789abc';
 assert.equal(await deriveSandboxOwner(id),'a67d07a5-8fc6-462c-912c-961077e5b054');
 assert.equal(await deriveSandboxOwner('a'.repeat(64)),'7fd27e77-c468-4cb8-b619-877ae9b8c9b4');
 const first=await sandboxWallet(vault(),async()=>id);
 assert.equal(await first.ensureOwner(),await deriveSandboxOwner(id));
 const v=vault(),legacy=await openWallet(v);
 const owner=await legacy.ensureOwner();
 await legacy.queueOrder({platform:'ios',env:'test',proof:'123',productId:'com.hao.screendestroyer.coins.handful'});
 const before=await v.read(),after=await sandboxWallet(v,async()=>{throw Error('must not read identity');});
 assert.equal(await after.ensureOwner(),owner);assert.equal(await v.read(),before);
 assert.equal(after.orders()[0].state,'pending');
 await assert.rejects(sandboxWallet(vault(),async()=>''));
});
test('native sandbox seed runs once on new wallet only',async()=>{
 const v=vault();let calls=0;v.sandboxOwner=async()=>{calls++;return '7fd27e77-c468-4cb8-b619-877ae9b8c9b4';};
 const first=await openWallet(v),again=await openWallet(v);
 assert.equal(await first.ensureOwner(),'7fd27e77-c468-4cb8-b619-877ae9b8c9b4');
 assert.equal(await again.ensureOwner(),await first.ensureOwner());assert.equal(calls,1);
 const broken=vault();broken.sandboxOwner=async()=>'';await assert.rejects(openWallet(broken));assert.equal(await broken.read(),null);
});
test('signature failures are held for review without sending ACK or retrying permanently',async()=>{
 let store='new',posts=0;const v=vault(),w=await openWallet(v,false,check);
 const q=queue(async(k,value)=>{
  if(k==='context')return {openid:randomUUID()};
  if(k==='-1')return store;
  if(k==='post'){posts++;return {http:200,body:{...issue(JSON.parse(value)),coins:999}};}
  store=value;return 'ok';
 },w);
 await q.enqueue('request','en',null,'test');
 const notices=[];
 for(let i=0;i<10;i++)await q.tick(()=>true,n=>notices.push(n),i*500000);
 assert.equal(posts,1);assert.equal(w.snapshot().balance,100);
 assert.equal(JSON.parse(store).items[0].review,true);
 assert.deepEqual(notices,[{status:'failed'}]);
});
test('signature binds the environment even if amounts and wallet stay unchanged',async()=>{
 const v=vault(),w=await openWallet(v,false,check),openid=randomUUID(),binding=await w.supportBinding();
 const g=issue({...binding,openid,feedback_id:randomUUID()});
 const live={...g,kid:'production-1'};
 await assert.rejects(w.settleGrant(live,openid));
 const bytes=Buffer.from(signedPayload(live,openid,binding.wallet_id));
 assert.ok(bytes.toString().startsWith('v1|production|production-1|'));
 live.signature=sign('sha256',bytes,privateKey).toString('base64');
 assert.equal(await w.settleGrant(live,openid),true);
});
test('feedback-only release needs no wallet or payment credentials',async()=>{
 let raw='new',sent;
 const q=queue(async(k,value)=>{
  if(k==='context')return {openid:randomUUID()};
  if(k==='-1')return raw;
  if(k==='post'){
   sent=JSON.parse(value);
   return {http:201,body:{feedback_id:sent.feedback_id,v:1,result_type:'feedback',status:'accepted'}};
  }
  raw=value;return 'ok';
 },null);
 await q.enqueue('original','en','hammer','1');
 for(let i=0;i<3;i++)await q.tick(()=>true,()=>assert.fail());
 assert.equal(sent.message,'original');
 assert.equal(sent.wallet_id,undefined);assert.equal(sent.wallet_token,undefined);
 assert.equal(JSON.parse(raw).items.length,0);
});

import {feedbackMode} from '../src/feedback-mode.ts';
test('preview allows only explicit ordinary native feedback; standalone and full grant preview remain simulated',()=>{
 for(const c of [false,undefined,true,'unknown'])assert.equal(feedbackMode(true,c),'simulate');
 assert.equal(feedbackMode(true,'feedback-only'),'ordinary');
 assert.equal(feedbackMode(false,'feedback-only'),'ordinary');
 assert.equal(feedbackMode(false,true),'full');
 assert.equal(feedbackMode(false,undefined),'hidden');
});

import {readFileSync} from 'node:fs';
test('feedback dialog omits diagnostic disclosure and privacy row while keeping submission controls',()=>{
 const source=readFileSync(new URL('../src/feedback.ts',import.meta.url),'utf8');
 const html=source.match(/modal\.innerHTML='([^']+)'/)?.[1];
 assert.ok(html);assert.doesNotMatch(html,/<small|privacy/);
 assert.match(html,/<textarea/);assert.match(html,/<button class="cancel"/);assert.match(html,/<button class="send"/);
 assert.match(source,/q\.enqueue\(message,getLocale\(\),weapon,version\)/);
});

test('HTTPS-only rewards use the ordinary bridge and settle once without a signature',async()=>{
 const v=vault(),w=await openWallet(v,false,async()=>false);
 let raw='new',receipt,posts=0;const notices=[];
 const q=queue(async(k,value)=>{
  if(k==='context')return {openid:'a'.repeat(32)};
  if(k==='-1')return raw;
  if(k==='post'){
   posts++;const p=JSON.parse(value);
   assert.equal(p.wallet_token,undefined);assert.equal(p.wallet_id,undefined);
   assert.equal(p.game_version,'1|reward-https-v1');
   receipt={v:1,result_type:'redemption',status:'issued_plain',feedback_id:p.feedback_id,grant_id:randomUUID(),coins:20,rubies:7};
   return {http:200,body:receipt};
  }
  raw=value;return 'ok';
 },w,true);
 await q.enqueue('request','en',null,'1');
 for(let i=0;i<5;i++)await q.tick(()=>true,n=>notices.push(n),i*1000);
 assert.equal(posts,1);assert.equal(w.snapshot().balance,120);assert.equal(w.snapshot().rubies,7);
 assert.deepEqual(notices,[{status:'credited',coins:20,rubies:7}]);
 assert.equal(JSON.parse(raw).items.length,0);
 const binding=await w.supportBinding();
 assert.equal(await w.settlePlainGrant(receipt,receipt.feedback_id,binding.wallet_id),false);
 await assert.rejects(w.settlePlainGrant({...receipt,coins:-1},receipt.feedback_id,binding.wallet_id));
 await assert.rejects(w.settlePlainGrant(receipt,randomUUID(),binding.wallet_id));
});

import {currencyIcons} from '../src/economy/currency-icons.ts';
test('redemption receipt shares shop currency icons and plays arrival only for credited notices',()=>{
 const feedback=readFileSync(new URL('../src/feedback.ts',import.meta.url),'utf8');
 const shop=readFileSync(new URL('../src/monetization.ts',import.meta.url),'utf8');
 const main=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 assert.equal(currencyIcons.coins,'<i class="gold" aria-hidden="true">★</i>');
 assert.equal(currencyIcons.rubies,'<i class="ruby" aria-hidden="true"></i>');
 assert.match(shop,/const \{coins:coin,rubies:ruby\}=currencyIcons/);
 assert.match(feedback,/\.innerHTML=currencyIcons\[currency\]/);
 assert.doesNotMatch(feedback,/🪙|💎/);
 assert.match(feedback,/row\.hidden=rewards\.hidden\|\|n<=0/);
 assert.match(feedback,/modal\.showModal\(\);\s*if\(currentReward\?\.status==='credited'\)playReward\(\)/);
 assert.match(main,/if\(enabled&&!document\.hidden&&!isLandscape\(\)\)\{audio\.unlock\(true\);audio\.play\('coin',\.48\);\}/);
 assert.match(css,/#support-modal\.reward-success p\[role=status\]\{font:750 22px/);
 assert.match(css,/#support-modal \.support-reward strong\{display:block;font:850 clamp\(24px,7\.5vw,34px\)/);
});
