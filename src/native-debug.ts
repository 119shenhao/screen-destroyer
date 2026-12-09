import {PRODUCT_ID} from './weapon-access';
type Outcome='success'|'failure'|'cancel';
export function createDebugBridge(){
 const q=new URLSearchParams(location.search);
 if(!import.meta.env.DEV||q.get('debug-native')!=='1')return undefined;
 let owned=q.get('owned')==='1';
 const state={purchase:'success' as Outcome,reward:'success' as Outcome,restore:'success' as Outcome,price:true,owned};
 const panel=document.createElement('details');panel.style.cssText='position:fixed;top:4px;left:4px;z-index:2147483647;background:#222;color:white;padding:8px;font:13px sans-serif;max-width:90vw';panel.innerHTML='<summary>Native debug</summary><label>Owned <input type=checkbox data-k=owned></label><label> Price <input type=checkbox data-k=price checked></label>';
 for(const key of ['purchase','reward','restore'] as const){const l=document.createElement('label');l.textContent=key+' ';const s=document.createElement('select');s.dataset.k=key;for(const opt of ['success','failure','cancel'])s.add(new Option(opt,opt));l.append(s);panel.append(l);}
 const w=window as unknown as Record<string,unknown>;const emit=(n:string,v?:object)=>queueMicrotask(()=>{const cb=w[n];if(typeof cb==='function')cb(v===undefined?undefined:JSON.stringify(v));});
 const check=panel.querySelector<HTMLInputElement>('[data-k=owned]')!;check.checked=owned;
 panel.addEventListener('change',e=>{const el=e.target as HTMLInputElement|HTMLSelectElement;const k=el.dataset.k;if(k==='owned'){owned=state.owned=check.checked;emit('fromAndroid_BillingReady');}else if(k==='price'){state.price=(el as HTMLInputElement).checked;emit('fromAndroid_BillingReady');}else if(k==='purchase'||k==='reward'||k==='restore')state[k]=el.value as Outcome;});
 document.body.append(panel);
 return {isAllWeaponsOwned:()=>owned,isBillingReady:()=>true,queryProductPrices:()=>emit('fromAndroid_GooglePlayProductsInfo',{products:state.price?[{productId:PRODUCT_ID,localizedPrice:'$0.99 (test)'}]:[]}),purchaseUnlockAll:()=>{if(state.purchase==='success'){owned=true;check.checked=true;}emit('fromAndroid_GooglePlayResult',{code:state.purchase==='success'?0:state.purchase==='cancel'?1:2});},restoreUnlockAll:()=>{if(state.restore==='success'){owned=true;check.checked=true;}emit('fromAndroid_UnlockAllRestoreResult',{success:state.restore==='success'?'1':'0',code:state.restore==='success'?'success':state.restore==='cancel'?'not_found':'failed'});},prepareRewardedAd:()=>{},showRewardedAd:(weapon:string,requestId:string)=>emit('fromAndroid_RewardedResult',{weapon,requestId,earned:state.reward==='success'})};
}
