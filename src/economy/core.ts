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
const rules=protect({
  version:1, initial:100, ad:50, cooldown:600000, bug:5, window:60000, quota:3, live:2,
  prices:{drill:180,bomb:350,freeze:150,saw:200,shotgun:450,flamethrower:500,acid:220,laser:250,tesla:300},
  packs:Object.entries({handful:200,small_bag:650,large_bag:1200,chest:2600})
    .map(([key,coins])=>({productId:'com.hao.screendestroyer.coins.'+key,coins}))
});
// Each caller gets a detached copy, never an authority for settlement.
export function catalog(){return rules();}
type Weapon=keyof ReturnType<typeof rules>['prices'];
function paid(id:string):id is Weapon {return Object.hasOwn(rules().prices,id);}
export interface Vault {
  // Only a positively identified new installation may return null.
  read():Promise<string|null>;
  replace(expected:number,record:string):Promise<void>;
}
type RecordV1={version:1,revision:number,balance:number,owned:Weapon[],lastTime:number,marks:number[],adUntil:number,adRequest?:string,adPaid?:string,owner?:string,orders?:Order[]};
function natural(n:number){return Number.isSafeInteger(n)&&n>=0;}
function validate(s:RecordV1) {
  if(s.version!==1||!natural(s.revision)||!s.revision||!natural(s.balance)||
     !Array.isArray(s.owned)||!s.owned.every(x=>typeof x==='string'&&paid(x))||
     new Set(s.owned).size!==s.owned.length||!natural(s.lastTime)||!natural(s.adUntil)||
     !Array.isArray(s.marks)||s.marks.length>rules().quota||
     !s.marks.every((x,i)=>natural(x)&&x<=s.lastTime&&(!i||x>=s.marks[i-1]))||
     !['adRequest','adPaid'].every(k=>!(k in s)||/^[a-f0-9]{32}$/.test(String(s[k as 'adRequest'])))||
     (s.owner!==undefined&&!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(s.owner))||
     (s.orders!==undefined&&(!s.owner||!Array.isArray(s.orders)||!s.orders.every(validOrder)||new Set(s.orders.map(orderKey)).size!==s.orders.length))||
     Object.keys(s).some(k=>!['version','revision','balance','owned','lastTime','marks','adUntil','adRequest','adPaid','owner','orders'].includes(k))) throw Error('Invalid or unsupported economy record');
}
export async function openWallet(vault:Vault,preview=false){
  const data=await vault.read();
  const initial:RecordV1=data===null?{version:1,revision:1,balance:rules().initial,owned:[],lastTime:0,marks:[],adUntil:0}:JSON.parse(data);
  validate(initial);
  if(data===null) await vault.replace(0,JSON.stringify(initial));
  let read=protect(initial),tail=Promise.resolve(),blocked=false;
  function transact(change:(s:RecordV1)=>boolean){
    const job=tail.then(async()=>{
      if(blocked) throw Error('Reopen vault');
      const s=read(), expected=s.revision;
      if(!change(s)) return false;
      s.revision++;
      validate(s);
      const next=protect(s);
      try {await vault.replace(expected,JSON.stringify(s));}
      catch(e){blocked=true;throw e;} // Unknown commit outcome. Never retry from stale state.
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
    snapshot(){const {balance,owned,lastTime}=read();return {balance,owned,lastTime};},
    checkpoint(time:number){return transact(s=>{
      if(!natural(time)||time<=s.lastTime)return false;
      s.lastTime=time;return true;
    });},
    adState(){const {adRequest,adPaid,adUntil}=read();return {adRequest,adPaid,adUntil};},
    requestAd(time:number|null){
      const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
      return transact(s=>{
        if(!time||!natural(time)||time<s.lastTime||time<s.adUntil||s.adRequest)return false;
        s.lastTime=time;s.adRequest=id;return true;
      }).then(ok=>ok?id:null);
    },
    settleAd(id:string,earned:boolean,time:number|null){
      return transact(s=>{
        if(!id||s.adRequest!==id||s.adPaid===id)return false;
        if(earned===true){
          if(!time||!natural(time)||time<s.lastTime||time<s.adUntil)return false;
          const c=rules();s.lastTime=time;s.balance+=c.ad;s.adUntil=time+c.cooldown;s.adPaid=id;
        }
        delete s.adRequest;return true;
      });
    },
    async ensureOwner(){
      await transact(s=>{if(s.owner)return false;s.owner=ownerId();return true;});
      return read().owner!;
    },
    orders(){return read().orders??[];},
    queueOrder(p:Proof){return transact(s=>{
      if(preview||!validProof(p))return false;
      s.owner??=ownerId();s.orders??=[];
      if(s.orders.some(x=>orderKey(x)===orderKey(p)))return false;
      const {env,platform,productId,proof}=p;
      s.orders.push({env,platform,productId,proof,state:'pending'});return true;
    });},
    applyOrder(p:Proof,r:Parameters<typeof matches>[1],time:number|null){return transact(s=>{
      const order=s.orders?.find(x=>orderKey(x)===orderKey(p));
      if(!order||!s.owner||!matches(order,r,s.owner)||order.state==='revoked'||order.state==='review'||
         (order.id&&order.id!==r.id)||s.orders!.some(x=>x!==order&&x.id===r.id))return false;
      order.id=r.id;
      if(time&&natural(time))order.checked=time;
      if(r.status==='revoked'){
        if(order.state!=='pending'){
          if(s.balance<r.coins){order.state='review';return true;}
          s.balance-=r.coins;
        }
        order.state='revoked';return true;
      }
      if(order.state==='pending'){
        if(r.consumed)return false;
        s.balance+=r.coins;order.state='credited';
      }
      return true;
    });},
    finalized(p:Proof){return transact(s=>{
      const order=s.orders?.find(x=>orderKey(x)===orderKey(p)&&x.productId===p.productId);
      if(!order||order.state!=='credited')return false;
      order.state='finished';return true;
    });},
    resetPreviewOwnership(){return transact(s=>{if(!preview)return false;s.owned=[];return true;});},
    previewPack(id:string){
      return transact(s=>{
        const p=rules().packs.find(p=>p.productId===id);
        if(!preview||!p)return false;
        s.balance+=p.coins;return true;
      });
    },
    buy(id:string){return transact(s=>{
      if(!paid(id)||s.owned.includes(id))return false;
      const price=rules().prices[id];
      if(s.balance<price)return false;
      s.balance-=price;s.owned.push(id);return true;
    });}
  });
}
