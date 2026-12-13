import {PRODUCT_ID} from './weapon-access';
import {getLocale} from './i18n';

// Preview-only QA bridge for browsers and native test shells. No native calls or persistence.
export function createDeveloperPreview(){
 let owned=true;
 let callbacks:Record<string,(payload:string)=>void>={};
 const emit=(name:string,value:object)=>queueMicrotask(()=>callbacks[name]?.(JSON.stringify(value)));
 return {
  setCallbacks(value:Record<string,(payload:string)=>void>){callbacks=value;},
  setOwned(value:boolean){owned=value;},
  bridge:{
   isAllWeaponsOwned:()=>owned,isBillingReady:()=>true,
   queryProductPrices:()=>emit('fromAndroid_GooglePlayProductsInfo',{products:[{productId:PRODUCT_ID,localizedPrice:'$0.99 (test)'}]}),
   purchaseUnlockAll:()=>{owned=true;emit('fromAndroid_GooglePlayResult',{code:0});},
   restoreUnlockAll:()=>emit('fromAndroid_UnlockAllRestoreResult',{success:owned?'1':'0',code:owned?'success':'not_found'}),
   prepareRewardedAd(){},
   showRewardedAd:(weapon:string,requestId:string)=>emit('fromAndroid_RewardedResult',{weapon,requestId,earned:true})
  }
 };
}
export function mountDeveloperPanel(settings:Element,setAll:(owned:boolean)=>void){
 const panel=document.createElement('section');panel.id='developer-panel';
 panel.style.cssText='display:grid;gap:6px;border-top:1px solid #91a9bd66;padding-top:8px';
 const title=document.createElement('div');title.className='settings-title';
 const unlock=document.createElement('button'),reset=document.createElement('button');
 unlock.id='developer-unlock-all';reset.id='developer-reset-unlocks';unlock.type=reset.type='button';
 unlock.onclick=()=>setAll(true);reset.onclick=()=>setAll(false);
 panel.append(title,unlock,reset);settings.append(panel);
 const translate=()=>{const locale=getLocale();const zh=locale==='zh-Hans',tw=locale==='zh-Hant';
  title.textContent=zh?'开发者面板':tw?'開發者面板':'Developer Panel';
  unlock.textContent=zh?'解锁所有武器':tw?'解鎖所有武器':'Unlock All Weapons';
  reset.textContent=zh?'重置武器解锁状态':tw?'重設武器解鎖狀態':'Reset Weapon Unlocks';
 };
 translate();document.addEventListener('game-language-change',translate);
}
