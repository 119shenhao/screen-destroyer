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
export function mountDeveloperPanel(settings:Element,setAll:(owned:boolean)=>void,setAdCooldownBypass?:(enabled:boolean)=>void){
 const panel=document.createElement('section');panel.id='developer-panel';
 panel.style.cssText='display:grid;gap:6px;border-top:1px solid #91a9bd66;padding-top:8px';
 const title=document.createElement('div');title.className='settings-title';
 const unlock=document.createElement('button'),reset=document.createElement('button');
 unlock.id='developer-unlock-all';reset.id='developer-reset-unlocks';unlock.type=reset.type='button';
 unlock.onclick=()=>setAll(true);reset.onclick=()=>setAll(false);
 const cooldown=document.createElement('button');cooldown.id='developer-ad-cooldown-bypass';cooldown.type='button';
 let bypass=false;cooldown.setAttribute('aria-pressed','false');cooldown.disabled=!setAdCooldownBypass;
 cooldown.onclick=()=>{if(!setAdCooldownBypass)return;bypass=!bypass;cooldown.setAttribute('aria-pressed',String(bypass));setAdCooldownBypass(bypass);translate();};
 panel.append(title,unlock,reset,cooldown);settings.append(panel);
 const translate=()=>{const locale=getLocale();const zh=locale==='zh-Hans',tw=locale==='zh-Hant';
  title.textContent=zh?'开发者面板':tw?'開發者面板':'Developer Panel';
  unlock.textContent=zh?'解锁所有武器':tw?'解鎖所有武器':'Unlock All Weapons';
  reset.textContent=zh?'重置武器解锁状态':tw?'重設武器解鎖狀態':'Reset Weapon Unlocks';
  cooldown.textContent=zh?'跳过广告冷却：'+(bypass?'开启':'关闭'):tw?'略過廣告冷卻：'+(bypass?'開啟':'關閉'):'Skip Ad Cooldown: '+(bypass?'On':'Off');
  cooldown.title=setAdCooldownBypass?'':zh?'需要支持测试广告的原生开发壳':tw?'需要支援測試廣告的原生開發殼':'Requires a native test-ad shell';
 };
 translate();document.addEventListener('game-language-change',translate);
}

// The setting is deliberately session-local, not part of wallet or save state.
export function mountCoverageExperiment(settings:Element,onChange:(enabled:boolean)=>void){
 const button=document.createElement('button');button.id='developer-coverage-experiment';button.type='button';
 let enabled=false;
 const label=()=>{
  const locale=getLocale(),zh=locale==='zh-Hans',tw=locale==='zh-Hant';
  button.textContent=zh?'破坏算法：'+(enabled?'新算法（实验）':'原算法'):tw?'破壞演算法：'+(enabled?'新演算法（實驗）':'原演算法'):'Damage geometry: '+(enabled?'Remaining (experimental)':'Original');
  button.title=zh?'仅切换贯穿洞几何计算；建议每轮对比前点 NEW。':tw?'僅切換貫穿洞幾何計算；建議每輪對比前點 NEW。':'Only through-hole geometry; use NEW before each comparison.';
  button.setAttribute('aria-pressed',String(enabled));
 };
 button.onclick=()=>{const next=!enabled;onChange(next);enabled=next;label();};
 (settings.querySelector('#developer-panel')??settings).append(button);
 label();document.addEventListener('game-language-change',label);
}

 // Separate from the through-hole state experiment. Session only.
export function mountGeometryExperiment(settings:Element,onChange:(enabled:boolean)=>Promise<void>){
 const button=document.createElement('button');button.id='developer-clip-experiment';button.type='button';
 let enabled=false,pending=false,failed=false;
 const label=()=>{
  const locale=getLocale(),zh=locale==='zh-Hans',tw=locale==='zh-Hant';
  button.textContent=zh?'几何裁剪：'+(enabled?'有界混合（实验）':'原算法'):tw?'幾何裁剪：'+(enabled?'有界混合（實驗）':'原演算法'):'Geometry clipping: '+(enabled?'Bounded hybrid (experimental)':'Original');
  button.title=failed?(zh?'切换失败，仍保留原有模式':tw?'切換失敗，仍保留原有模式':'Switch failed; previous mode retained'):(zh?'独立裁剪引擎开关；建议NEW后对照。':tw?'獨立裁剪引擎開關；建議NEW後對照。':'Independent clipping engine; use NEW before comparing.');
  button.setAttribute('aria-pressed',String(enabled));button.disabled=pending;
 };
 button.onclick=async()=>{if(pending)return;pending=true;failed=false;label();
  try{const next=!enabled;await onChange(next);enabled=next;}
  catch(error){failed=true;console.error('Geometry experiment switch failed',error);}
  finally{pending=false;label();}
 };
 (settings.querySelector('#developer-panel')??settings).append(button);
 label();document.addEventListener('game-language-change',label);
}
