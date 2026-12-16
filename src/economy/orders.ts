import {catalog} from './core.ts';
import type {openWallet} from './core.ts';
export type Proof={env:'test'|'production',platform:'ios'|'android',productId:string,proof:string};
export type Order=Proof&{state:'pending'|'credited'|'finished'|'revoked'|'review',id?:string,checked?:number};
type Response=Pick<Proof,'env'|'platform'|'productId'>&{status:'verified'|'revoked',id:string,version:number,coins:number,rubies?:number,owner:string,consumed:boolean};
export function validProof(p:Proof){
 return !!p&&['test','production'].includes(p.env)&&typeof p.proof==='string'&&
 (p.platform==='ios'?/^\d{1,32}$/.test(p.proof):p.platform==='android'&&/^[A-Za-z0-9._~:+/=-]{12,4096}$/.test(p.proof))&&
 catalog().packs.some(x=>x.productId===p.productId);
}
export function orderKey(p:Proof){return p.platform+'|'+p.env+'|'+p.proof;}
export function validOrder(p:Order){
 return validProof(p)&&['pending','credited','finished','revoked','review'].includes(p.state)&&
 (p.state==='pending'?p.id===undefined:typeof p.id==='string'&&/^[a-f0-9]{64}$/.test(p.id))&&
 (p.checked===undefined||(Number.isSafeInteger(p.checked)&&p.checked>=0));
}
export function ownerId(){
 const b=crypto.getRandomValues(new Uint8Array(16));b[6]=64|(b[6]&15);b[8]=128|(b[8]&63);
 return Array.from(b,(x,i)=>([4,6,8,10].includes(i)?'-':'')+x.toString(16).padStart(2,'0')).join('');
}
export function matches(p:Proof,r:Response,owner:string){
 return r&&r.owner===owner&&r.env===p.env&&r.platform===p.platform&&r.productId===p.productId&&r.version===1&&
 typeof r.id==='string'&&/^[a-f0-9]{64}$/.test(r.id)&&catalog().packs.some(x=>x.productId===p.productId&&x.coins===r.coins&&x.rubies===(r.rubies===undefined?0:r.rubies))&&
 typeof r.consumed==='boolean'&&['verified','revoked'].includes(r.status);
}
export type StoreConfig=Pick<Proof,'env'|'platform'>&{endpoint:string;autoEnvironment?:boolean};
// The server discovers the Apple environment; the locally selected wallet still
// requires a matching verified response before crediting or finishing.
export function verificationRequest(p:Proof,owner:string,autoEnvironment=false){
 return {platform:p.platform,env:p.platform==='ios'&&autoEnvironment?'auto':p.env,proof:p.proof,productId:p.productId,owner};
}
export function endpoint(url:string){
 try{const u=new URL(url);return u.protocol==='https:'&&u.origin+'/v1/verify'===url;}catch{return false;}
}
export async function lookup(url:string,p:Proof,owner:string,autoEnvironment=false):Promise<Response>{
 if(!endpoint(url))throw Error('Missing verifier');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain'},credentials:'omit',redirect:'error',
   cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal,
   body:JSON.stringify(verificationRequest(p,owner,autoEnvironment))});
  if(!r.ok)throw Error('Retry verification');
  const result=await r.json();if(!matches(p,result,owner))throw Error('Incomplete verification');
  return result;
 }finally{clearTimeout(timer);}
}

type Wallet=Awaited<ReturnType<typeof openWallet>>;
export function orders(wallet:Wallet,config:StoreConfig,finish:(p:Proof)=>void,now:()=>number|null,
 notify:(error:boolean)=>void,verify=lookup){
 const running=new Set<string>();
 let retry=0,delay=15000;
 const same=(p:Proof)=>config.platform===p.platform&&config.env===p.env;
 function schedule(){
  if(retry)return;
  retry=window.setTimeout(()=>{retry=0;delay=Math.min(600000,delay*2);resume(false);},delay);
 }
 async function process(p:Proof){
  const key=orderKey(p);
  const saved=wallet.orders().find(x=>orderKey(x)===key);
  if(!same(p)||running.has(key)||!saved||saved.productId!==p.productId)return;
  running.add(key);
  try{
   const owner=await wallet.ensureOwner();
   const result=await verify(config.endpoint,p,owner,config.autoEnvironment===true);
   if(!matches(p,result,owner))throw Error('Mismatched purchase');
   await wallet.applyOrder(p,result,now());
   const order=wallet.orders().find(x=>orderKey(x)===key);
   if(!order||order.state==='pending')throw Error('Unsettled order');
   if(order.state==='credited'){
    if(result.consumed)await wallet.finalized(p);
    else {finish(p);schedule();}
   }
   delay=15000;
   notify(order.state==='review'||order.state==='revoked');
  }catch{schedule();notify(true);}
  finally{running.delete(key);}
 }
 async function receive(p:Proof){
  if(!validProof(p)||!same(p))return;
  try{await wallet.queueOrder(p);
   const saved=wallet.orders().find(x=>orderKey(x)===orderKey(p));
   if(saved?.state==='pending'||saved?.state==='credited')await process(p);}catch{notify(true);}
 }
 function resume(refunds=true){
  const time=now();
  for(const p of wallet.orders()){
   if(!same(p))continue;
   if(p.state==='credited'||p.state==='pending'||(refunds&&p.state==='finished'&&time&&time-(p.checked??0)>=86400000))void process(p);
  }
 }
 return {receive,resume,finalized:(p:Proof)=>validProof(p)&&same(p)?wallet.finalized(p):Promise.resolve(false)};
}
