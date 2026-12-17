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
export function mountDeveloperPanel(settings:Element,setAll:(owned:boolean)=>void,setAdCooldownBypass?:(enabled:boolean)=>void,previewRound?:()=>void){
 const panel=document.createElement('section');panel.id='developer-panel';
 panel.style.cssText='display:grid;gap:6px;border-top:1px solid #91a9bd66;padding-top:8px';
 const title=document.createElement('div');title.className='settings-title';
 const unlock=document.createElement('button'),reset=document.createElement('button');
 unlock.id='developer-unlock-all';reset.id='developer-reset-unlocks';unlock.type=reset.type='button';
 unlock.onclick=()=>setAll(true);reset.onclick=()=>setAll(false);
 const cooldown=document.createElement('button');cooldown.id='developer-ad-cooldown-bypass';cooldown.type='button';
 let bypass=false;cooldown.setAttribute('aria-pressed','false');cooldown.disabled=!setAdCooldownBypass;
 cooldown.onclick=()=>{if(!setAdCooldownBypass)return;bypass=!bypass;cooldown.setAttribute('aria-pressed',String(bypass));setAdCooldownBypass(bypass);translate();};
 const complete=document.createElement('button');complete.id='developer-round-complete';complete.type='button';
 complete.onclick=()=>previewRound?.();
 panel.append(title,unlock,reset,cooldown);if(previewRound)panel.append(complete);settings.append(panel);
 const translate=()=>{const locale=getLocale();const zh=locale==='zh-Hans',tw=locale==='zh-Hant';
  complete.textContent=zh?'通关':tw?'通關':'Complete Round';
  title.textContent=zh?'开发者面板':tw?'開發者面板':'Developer Panel';
  unlock.textContent=zh?'解锁所有武器':tw?'解鎖所有武器':'Unlock All Weapons';
  reset.textContent=zh?'重置武器解锁状态':tw?'重設武器解鎖狀態':'Reset Weapon Unlocks';
  cooldown.textContent=zh?'跳过广告冷却：'+(bypass?'开启':'关闭'):tw?'略過廣告冷卻：'+(bypass?'開啟':'關閉'):'Skip Ad Cooldown: '+(bypass?'On':'Off');
  cooldown.title=setAdCooldownBypass?'':zh?'需要支持测试广告的原生开发壳':tw?'需要支援測試廣告的原生開發殼':'Requires a native test-ad shell';
 };
 translate();document.addEventListener('game-language-change',translate);
}
