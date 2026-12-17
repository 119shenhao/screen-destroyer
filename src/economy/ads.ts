import type {economy} from './start.ts';
type Account=NonNullable<Awaited<typeof economy>>;
export type AdBridge={
 showRewardedAd:(placement:string,id:string)=>void;
 prepareRewardedAd:()=>void;
 earned:()=>Promise<string>;
 acknowledge:(id:string)=>Promise<unknown>;
};
export function adSession(a:Account,bridge:AdBridge,notify:(error:boolean)=>void){
 const {wallet,now}=a;
 let busy=false,recovering=true,watchdog=0,pending='',retry=0,failureStatus='';
 async function finish(id:string,earned:boolean){
  const state=wallet.adState();
  if(!id||id!==state.adRequest)return;
  if(earned)pending=id;
  if(!earned&&pending===id)return;
  const ok=await wallet.settleAd(id,earned,now());
  if(!ok){
   if(earned&&wallet.adState().adRequest===id){
    clearTimeout(retry);retry=window.setTimeout(()=>void finish(id,true).catch(failed),15000);
   }
   return;
  }
  clearTimeout(watchdog);pending='';busy=false;
  if(earned)await bridge.acknowledge(id);
  notify(!earned);
 }
 function failed(){notify(true);}
 async function recover(){
  const {adRequest}=wallet.adState();
  if(adRequest){
   const saved=await bridge.earned();
   if(saved===adRequest){pending=saved;await a.firstSync;}
   await finish(adRequest,saved===adRequest);
  }
  recovering=false;notify(false);
 }
 void recover().catch(failed);
 return {
  get busy(){return busy||recovering||!!pending;},
  get watching(){return busy;},
  get failureStatus(){return failureStatus;},
  async watch(skipCooldown=false){
   if(busy||recovering||pending)return;
   busy=true;failureStatus='';notify(false);
   let id:string|null=null;
   try{
    id=await wallet.requestAd(now(),skipCooldown);
    if(!id){busy=false;failureStatus='request_unavailable';notify(true);return;}
    const request=id;
    watchdog=window.setTimeout(async()=>{
     try{await finish(request,await bridge.earned()===request);}catch{failed();}
    },300000);
    bridge.showRewardedAd('coins',id);
   }catch{
    failureStatus='bridge_error';
    if(id)await finish(id,false).catch(failed);
    busy=false;failed();
   }
  },
  result(r:{weapon?:string,earned?:boolean,requestId?:string,status?:string}){
   if(r?.weapon!=='coins'||typeof r.requestId!=='string'||typeof r.earned!=='boolean'||r.requestId!==wallet.adState().adRequest)return;
   if(!r.earned&&pending!==r.requestId){
    failureStatus=typeof r.status==='string'&&/^[a-z_]+(?:_-?\d+)?$/.test(r.status)&&r.status.length<=48?r.status:'unavailable';
    console.warn('Rewarded ad:',failureStatus);
   }
   void finish(r.requestId,r.earned).catch(failed);
  }
 };
}
