import {uuid,validJournal,signedPayload,type Journal,type Verify,type Grant} from './grant.ts';
import {ownerId,validOrder,validProof,orderKey,matches,type Proof,type Order} from './orders.ts';
// In-memory obfuscation with a keyed integrity check. Durable authentication belongs to the vault.
const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8',{fatal:true});
function digest(bytes:Uint8Array, seed:number) {
  let n=seed;
  for (const b of bytes) n=Math.imul(n^b,16777619);
  return n;
}
export function protect<T>(value:T):()=>T {
  const box=encoder.encode(JSON.stringify(value)), pad=new Uint8Array(box.length);
  for(let i=0;i<pad.length;i+=65536) crypto.getRandomValues(pad.subarray(i,i+65536));
  const seed=crypto.getRandomValues(new Uint32Array(1))[0], tag=digest(box,seed);
  for(let i=0;i<box.length;i++) box[i]^=pad[i];
  return ()=>{
    const bytes=box.map((b,i)=>b^pad[i]);
    try {
      if(digest(bytes,seed)!==tag) throw Error('Invalid memory');
      return JSON.parse(decoder.decode(bytes)) as T;
    } finally { bytes.fill(0); }
  };
}
export type Currency='coins'|'rubies';
const weaponPrices={drill:180,bomb:350,freeze:150,saw:200,shotgun:450,flamethrower:500,acid:220,laser:250,tesla:300};
const rules=protect({
  version:1, initial:100, ad:50, cooldown:600000, bug:5, window:60000, quota:3, live:2,
  prices:weaponPrices,
  rubyPrices:Object.fromEntries(Object.entries(weaponPrices).map(([key,n])=>{
    if(n%5)throw Error('Non-integral ruby price');
    return [key,n*4/5];
  })),
  packs:(['coins','rubies'] as const).flatMap(currency=>
    Object.entries({handful:200,small_bag:650,large_bag:1200,chest:2600})
      .filter(([key])=>currency==='coins'||key!=='chest')
      .map(([key,amount])=>({productId:'com.hao.screendestroyer.'+currency+'.'+key,
        currency,amount,active:key!=='chest',coins:currency==='coins'?amount:0,rubies:currency==='rubies'?amount:0})))
});
// Each caller gets a detached copy, never an authority for settlement.
export function catalog(){return rules();}
type Weapon=keyof ReturnType<typeof rules>['prices'];
function paid(id:string):id is Weapon {return Object.hasOwn(rules().prices,id);}
export interface Vault {
  // Only a positively identified new installation may return null.
  read():Promise<string|null>;
  sandboxOwner?():Promise<string|null>;
  replace(expected:number,record:string):Promise<void>;
}
type RecordV1={version:1,revision:number,balance:number,rubies:number,owned:Weapon[],lastTime:number,marks:number[],adUntil:number,adRequest?:string,adPaid?:string,owner?:string,orders?:Order[],support?:Journal};
function natural(n:number){return Number.isSafeInteger(n)&&n>=0;}
function validate(s:RecordV1) {
  if(s.version!==1||!natural(s.revision)||!s.revision||!natural(s.balance)||!natural(s.rubies)||
     !Array.isArray(s.owned)||!s.owned.every(x=>typeof x==='string'&&paid(x))||
     new Set(s.owned).size!==s.owned.length||!natural(s.lastTime)||!natural(s.adUntil)||
     !Array.isArray(s.marks)||s.marks.length>rules().quota||
     !s.marks.every((x,i)=>natural(x)&&x<=s.lastTime&&(!i||x>=s.marks[i-1]))||
     !['adRequest','adPaid'].every(k=>!(k in s)||/^[a-f0-9]{32}$/.test(String(s[k as 'adRequest'])))||
     (s.owner!==undefined&&!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(s.owner))||
     (s.orders!==undefined&&(!s.owner||!Array.isArray(s.orders)||!s.orders.every(validOrder)||new Set(s.orders.map(orderKey)).size!==s.orders.length))||
     (s.support!==undefined&&!validJournal(s.support))||
     Object.keys(s).some(k=>!['version','revision','balance','rubies','owned','lastTime','marks','adUntil','adRequest','adPaid','owner','orders','support'].includes(k))) throw Error('Invalid or unsupported economy record');
}
export async function openWallet(vault:Vault,preview=false,verify?:Verify,testAdCooldown=false){
  const data=await vault.read();
  const initial:RecordV1=data===null?{version:1,revision:1,balance:rules().initial,rubies:0,owned:[],lastTime:0,marks:[],adUntil:0}:JSON.parse(data);
  // Authenticated v1 records predating rubies lack this field. Never repair an invalid value.
  if(!Object.hasOwn(initial,'rubies'))initial.rubies=0;
  if(data===null&&vault.sandboxOwner){
    const owner=await vault.sandboxOwner();
    if(owner!==null)initial.owner=owner;
  }
  validate(initial);
  if(data===null) await vault.replace(0,JSON.stringify(initial));
  let read=protect(initial),tail=Promise.resolve(),blocked=false;
  function transact(change:(s:RecordV1)=>boolean,reconcile=false){
    const job=tail.then(async()=>{
      if(blocked) throw Error('Reopen vault');
      const s=read(), expected=s.revision;
      if(!change(s)) return false;
      s.revision++;
      validate(s);
      const next=protect(s);
      try {await vault.replace(expected,JSON.stringify(s));}
      catch(e){
        blocked=true;
        if(!reconcile || await vault.read()!==JSON.stringify(s))throw e;
        blocked=false;
      } // Unknown commit outcome. Never retry from stale state.
      read=next;
      for(const fn of listeners){try{fn();}catch{/* UI cannot undo a commit */}}
      return true;
    });
    tail=job.then(()=>{},()=>{});
    return job;
  }
  const live=new Set<object>(),seen=new WeakSet<object>(),listeners=new Set<()=>void>();
  return Object.freeze({
    subscribe(fn:()=>void){listeners.add(fn);return ()=>listeners.delete(fn);},
    mark(entity:object,time:number|null){
      if(time===null||!natural(time)||seen.has(entity))return Promise.resolve(false);
      seen.add(entity);
      return transact(s=>{
        const c=rules();
        if(time<s.lastTime||live.size>=c.live)return false;
        s.marks=s.marks.filter(t=>time-t<c.window);
        if(s.marks.length>=c.quota)return false;
        s.lastTime=time;s.marks.push(time);live.add(entity);return true;
      }).catch(e=>{live.delete(entity);throw e;});
    },
    release(entity:object){live.delete(entity);},
    collect(entity:object){
      if(!live.delete(entity))return Promise.resolve(false);
      return transact(s=>{s.balance+=rules().bug;return true;});
    },
    snapshot(){const {balance,rubies,owned,lastTime}=read();return {balance,rubies,owned,lastTime};},
    checkpoint(time:number){return transact(s=>{
      if(!natural(time)||time<=s.lastTime)return false;
      s.lastTime=time;return true;
    });},
    adState(){const {adRequest,adPaid,adUntil}=read();return {adRequest,adPaid,adUntil};},
    requestAd(time:number|null,skipCooldown=false){
      const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
      return transact(s=>{
        if(!time||!natural(time)||time<s.lastTime||(!(testAdCooldown&&skipCooldown)&&time<s.adUntil)||s.adRequest)return false;
        s.lastTime=time;s.adRequest=id;return true;
      }).then(ok=>ok?id:null);
    },
    settleAd(id:string,earned:boolean,time:number|null){
      return transact(s=>{
        if(!id||s.adRequest!==id||s.adPaid===id)return false;
        if(earned===true){
          // Test wallets may recover an earned request admitted while the cooldown switch was on.
          // Production wallets retain the original time and cooldown checks.
          if(!time||!natural(time)||time<s.lastTime||(!testAdCooldown&&time<s.adUntil))return false;
          const c=rules();s.lastTime=time;s.balance+=c.ad;s.adUntil=time+c.cooldown;s.adPaid=id;
        }
        delete s.adRequest;return true;
      });
    },
    async supportBinding(){
      if(preview||!verify)throw Error('Unavailable');
      await transact(s=>{
        if(s.support)return false;
        const wallet_token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
        s.support={version:1,wallet_id:ownerId(),wallet_token,ids:[]};return true;
      },true);
      const {wallet_id,wallet_token}=read().support!;
      return {wallet_id,wallet_token};
    },
    async settleGrant(input:Grant,openid:string){
      const j=read().support,g:Grant=JSON.parse(JSON.stringify(input));
      if(!j||preview||!verify||!await verify(signedPayload(g,openid,j.wallet_id),g.signature))throw Error('Untrusted grant');
      return transact(s=>{
        if(s.support!.ids.includes(g.grant_id))return false;
        s.balance+=g.coins;s.rubies+=g.rubies;s.support!.ids.push(g.grant_id);return true;
      },true);
    },
    // HTTPS-only compensation is deliberately separate from signed grants and IAP.
    async settlePlainGrant(input:Pick<Grant,'v'|'result_type'|'feedback_id'|'grant_id'|'coins'|'rubies'>&{status:string},requestId:string,walletId:string){
      const g=JSON.parse(JSON.stringify(input)) as typeof input,j=read().support;
      if(preview||!j||j.wallet_id!==walletId||g.v!==1||g.result_type!=='redemption'||g.status!=='issued_plain'||
         !uuid.test(requestId)||g.feedback_id!==requestId||!uuid.test(g.grant_id)||
         ![g.coins,g.rubies].every(n=>natural(n)&&n<=1000000)||g.coins+g.rubies===0)throw Error('Invalid grant');
      return transact(s=>{
        if(s.support!.wallet_id!==walletId)throw Error('Invalid grant');
        if(s.support!.ids.includes(g.grant_id))return false;
        s.balance+=g.coins;s.rubies+=g.rubies;s.support!.ids.push(g.grant_id);return true;
      },true);
    },
    async ensureOwner(){
      await transact(s=>{if(s.owner)return false;s.owner=ownerId();return true;});
      return read().owner!;
    },
    orders(){return read().orders??[];},
    queueOrder(p:Proof){return transact(s=>{
      if(preview||!validProof(p))return false;
      s.owner??=ownerId();s.orders??=[];
      const existing=s.orders.find(x=>orderKey(x)===orderKey(p));
      if(existing){
        if(existing.state!=='pending'||existing.productId!==p.productId||existing.receipt||!p.receipt)return false;
        existing.receipt=p.receipt;existing.purchasedAt=p.purchasedAt;return true;
      }
      const {env,platform,productId,proof,receipt,purchasedAt}=p;
      s.orders.push({env,platform,productId,proof,receipt,purchasedAt,state:'pending'});return true;
    });},
    applyOrder(p:Proof,r:Parameters<typeof matches>[1],time:number|null){return transact(s=>{
      const order=s.orders?.find(x=>orderKey(x)===orderKey(p));
      if(!order||order.productId!==p.productId||!s.owner||!matches(order,r,s.owner)||order.state==='revoked'||order.state==='review'||
         (order.id&&order.id!==r.id)||s.orders!.some(x=>x!==order&&x.id===r.id))return false;
      order.id=r.id;
      if(time&&natural(time))order.checked=time;
      if(r.status==='revoked'){
        if(order.state!=='pending'){
          if(s.balance<r.coins||s.rubies<(r.rubies??0)){order.state='review';return true;}
          s.balance-=r.coins;s.rubies-=r.rubies??0;
        }
        order.state='revoked';return true;
      }
      if(order.state==='pending'){
        if(r.consumed)return false;
        s.balance+=r.coins;s.rubies+=r.rubies??0;order.state='credited';
      }
      return true;
    });},
    finalized(p:Proof){return transact(s=>{
      const order=s.orders?.find(x=>orderKey(x)===orderKey(p)&&x.productId===p.productId);
      if(!order||order.state!=='credited')return false;
      order.state='finished';delete order.receipt;delete order.purchasedAt;return true;
    });},
    resetPreviewOwnership(){return transact(s=>{if(!preview)return false;s.owned=[];return true;});},
    previewPack(id:string){
      return transact(s=>{
        const p=rules().packs.find(p=>p.productId===id);
        if(!preview||!p?.active)return false;
        s.balance+=p.coins;s.rubies+=p.rubies;return true;
      });
    },
    buy(id:string,currency:Currency='coins'){return transact(s=>{
      if(!paid(id)||s.owned.includes(id))return false;
      if(currency!=='coins'&&currency!=='rubies')return false;
      const key=currency==='coins'?'balance':'rubies';
      const price=currency==='coins'?rules().prices[id]:rules().rubyPrices[id];
      if(s[key]<price)return false;
      s[key]-=price;s.owned.push(id);return true;
    });}
  });
}
