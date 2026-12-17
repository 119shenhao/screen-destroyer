import {ownerId} from './economy/orders.ts';
import type {Grant,Binding} from './economy/grant.ts';
import type {openWallet} from './economy/core.ts';
type Wallet=Pick<Awaited<ReturnType<typeof openWallet>>,'supportBinding'|'settleGrant'|'settlePlainGrant'>;
export type Port=(key:string,value?:string)=>Promise<unknown>;
type Snapshot=Partial<Binding> & {feedback_id:string,openid:string,message:string,submitted_at:string};
type Result={v:number,feedback_id:string,result_type:string,status:string,grant_id?:string};
type Entry={data:Snapshot,plain?:true,tries:number,next:number,result?:Result,paid?:boolean,notified?:boolean,done?:boolean,review?:boolean};
type State={schemaVersion:1,revision:number,items:Entry[]};
export type Notice={status:string,coins?:number,rubies?:number};
export function queue(port:Port,wallet:Wallet|null,plain=false){
 let tail=Promise.resolve(),running=false,empty=false,generation=0;
 async function read():Promise<State>{
  const raw=await port('-1','');
  if(raw==='new')return {schemaVersion:1,revision:0,items:[]};
  const s=JSON.parse(String(raw));
  if(s.schemaVersion!==1||!Array.isArray(s.items)||!Number.isSafeInteger(s.revision))throw Error('Queue damaged');
  return s;
 }
 function edit(fn:(s:State)=>void){
  const job=tail.then(async()=>{
   const s=await read();fn(s);
   const rev=String(s.revision++),raw=JSON.stringify(s);
   try{if(await port(rev,raw)!=='ok')throw Error('Write failed');}
   catch(e){if(await port('-1','')!==raw)throw e;}
  });
  tail=job.catch(()=>{});return job;
 }
 async function enqueue(message:string,language:string,weapon:string|null,game_version:string){
  if(!message.trim()||[...message].length>2000||message.includes('\0'))throw Error('Invalid');
  const binding=await wallet?.supportBinding();
  const context=await port('context','') as {openid:string};
  if(!context?.openid)throw Error('Identity unavailable');
  const data={...context,...binding,message,language,weapon,game_version:plain&&wallet?game_version+'|reward-https-v1':game_version,feedback_id:ownerId(),submitted_at:new Date().toISOString()};
  await edit(s=>{
   if(s.items.length>=20)throw Error('Full');
   s.items.push({data,tries:0,next:0,...(plain&&wallet?{plain:true as const}:{})});
  });
  generation++;empty=false;
 }
 async function tick(safe:()=>boolean,notify:(n:Notice)=>void,now=Date.now()){
  if(running||empty)return;
  running=true;
  try{
   const start=generation;await tail;
   const items=(await read()).items;
   if(!items.length){empty=start===generation;return;}
   const row=items.find(r=>!r.notified&&(r.paid||r.done)&&safe())??items.find(r=>!r.done&&r.next<=now);
   if(!row)return;
   const {data,result}=row;
   const save=()=>edit(s=>{
    const i=s.items.findIndex(r=>r.data.feedback_id===data.feedback_id);
    if(i<0)throw Error('Queue conflict');
    if(row.done&&row.notified&&!row.review)s.items.splice(i,1);else s.items[i]=row;
   });
   if(!row.notified&&(row.paid||row.done)&&safe()){
    row.notified=true;await save();
    const g=result as Grant;
    notify(row.review?{status:'failed'}:row.paid?{status:'credited',coins:g.coins,rubies:g.rubies}:{status:result?.status??'failed'});
    return;
   }
   if(row.done)return;
   const retry=async(seconds=0)=>{
    row.next=now+Math.max(seconds*1000,Math.min(3600000,2000*2**Math.min(row.tries++,11)));
    await save();
   };
   const review=async()=>{
    row.done=true;row.review=true;await save();
   };
   if(result&&!row.paid){
    if(result.result_type==='feedback'&&result.status==='accepted'){row.done=row.notified=true;}
    else if(result.result_type==='redemption'&&(result.status==='issued'||row.plain&&result.status==='issued_plain')){
     try{
      if(!wallet||!data.wallet_id||!data.wallet_token||(await wallet.supportBinding()).wallet_id!==data.wallet_id)return await review();
      if(row.plain&&result.status==='issued_plain')await wallet.settlePlainGrant(result as unknown as Parameters<Wallet['settlePlainGrant']>[0],data.feedback_id,data.wallet_id);
      else await wallet.settleGrant(result as Grant,data.openid);
     }catch(e){
      if(e instanceof Error&&['Untrusted grant','Invalid grant'].includes(e.message))return await review();
      return await retry();
     }
     row.paid=true;row.tries=0;if(row.plain&&result.status==='issued_plain')row.done=true;
    }else row.done=true;
    await save();return;
   }
   let r:{http:number,retry?:string,body?:Result};
   try{
    // The existing ordinary native bridge sends no wallet credentials. The
    // wallet binding stays in the local journal; HTTPS receipts use request IDs.
    const {wallet_id,wallet_token,...ordinary}=data;
    const outgoing=row.plain?ordinary:row.paid?{...data,ack:result!.grant_id}:data;
    r=await port('post',JSON.stringify(outgoing)) as typeof r;
   }
   catch{return await retry();}
   if(!r||r.http===429||r.http===408||r.http>=500){
    const h=r?.retry||'';
    return await retry(/^\d+$/.test(h)?Number(h):Math.max(0,(Date.parse(h)-now)/1000)||0);
   }
   const b=r.body;
   if((r.http===200||r.http===201)&&b?.feedback_id===data.feedback_id&&b.v===1){
    if(row.paid){
     if(b.result_type!=='redemption'||b.status!=='confirmed')return await review();
     row.done=true;
    }else row.result=b;
   }else if(r.http>=400&&r.http<500){
    if(row.paid)return await review();
    row.done=true;
   }
   else return await retry();
   row.next=0;row.tries=0;await save();
  }finally{running=false;}
 }
 return {enqueue,tick};
}
