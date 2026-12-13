import {createDebugBridge} from './native-debug';
import {createDeveloperPreview,mountDeveloperPanel} from './developer-preview';
import {getLocale,t,type Key} from './i18n';
import {monetizationText} from './locales/monetization';
import {WeaponAccess,readPrice} from './weapon-access';
type Bridge={isAllWeaponsOwned():boolean;isBillingReady():boolean;queryProductPrices():void;purchaseUnlockAll():void;restoreUnlockAll():void;showRewardedAd(weapon:string,requestId:string):void;prepareRewardedAd():void};
type NativeWindow=Window & {jsbridge_android?:Bridge;jsbridge_ios?:Bridge;fromiOS_ProductPrice?:(s:string)=>void;fromiOS_PurchaseResult?:(s:string)=>void;fromiOS_RestoreResult?:(s:string)=>void;fromiOS_RewardedResult?:(s:string)=>void;fromiOS_BillingReady?:()=>void;fromAndroid_GooglePlayProductsInfo?:(s:string)=>void;fromAndroid_GooglePlayResult?:(s:string)=>void;fromAndroid_UnlockAllRestoreResult?:(s:string)=>void;fromAndroid_RewardedResult?:(s:string)=>void;fromAndroid_BillingReady?:()=>void};
export function setupMonetization(select:(id:string)=>void,stop:()=>void){
 const w=window as NativeWindow,nativeBridge=w.jsbridge_android??w.jsbridge_ios;
 const debugBridge=nativeBridge?undefined:(import.meta.env.DEV?createDebugBridge():undefined);
 // Explicit preview builds use session-only simulated billing even in a native test shell.
 // Official builds exclude the preview code and retain the real native bridge.
 const preview=(import.meta.env.DEV||import.meta.env.MODE==='developer-preview')&&!debugBridge?createDeveloperPreview():undefined;
 const bridge=preview?.bridge??nativeBridge??debugBridge;
 if(!bridge)return {choose:select};
 let access=new WeaponAccess(true);
 const readOwned=()=>{try{return bridge.isAllWeaponsOwned()===true;}catch{return false;}};
 access.owned=readOwned();
 const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('.weapon-row button'));
 const settings=document.querySelector('#settings-panel')!;
 const entry=document.createElement('button'),restore=document.createElement('button');
 entry.type=restore.type='button';settings.insertBefore(entry,settings.querySelector('#settings-close'));settings.insertBefore(restore,settings.querySelector('#settings-close'));
 const dialog=document.createElement('dialog');dialog.className='weapon-unlock';dialog.setAttribute('aria-labelledby','weapon-unlock-title');
 dialog.innerHTML='<h2 id="weapon-unlock-title"></h2><button type="button" data-action="ad"></button><button type="button" data-action="buy"></button><button type="button" data-action="retry"></button><button type="button" data-action="restore"></button><p role="status" aria-live="polite"></p><button type="button" data-action="cancel"></button>';document.body.append(dialog);
 const title=dialog.querySelector('h2')!,msg=dialog.querySelector('p')!;
 const button=(a:string)=>dialog.querySelector<HTMLButtonElement>('[data-action='+a+']')!;
 const ad=button('ad'),buy=button('buy'),retry=button('retry'),recover=button('restore'),cancel=button('cancel');
 let target='',price='',fetching=false,priceFailed=false,priceTimer=0,retries=0,retryTimer=0,busy:'ad'|'buy'|'restore'|' ' =' ',busyTimer=0,requestId='',seq=0,notice=-1;
 const isBusy=()=>busy!==' ';
 const refresh=()=>{const l=monetizationText[getLocale()];for(const b of buttons){const locked=!access.canUse(b.id);b.classList.toggle('weapon-locked',locked);b.dataset.locked=String(locked);const name=t(b.id as Key);b.setAttribute('aria-label',locked?name+' · '+l[0]:name);}
 title.textContent=target?l[0]+' · '+t(target as Key):l[2];entry.textContent=access.owned?l[7]:l[2]+(price?' · '+price:'');entry.disabled=access.owned;restore.textContent=recover.textContent=l[4];
 ad.textContent=l[1];ad.hidden=!target||access.canUse(target);buy.textContent=l[2]+' · '+(price||(priceFailed?l[6]:l[5]));buy.hidden=access.owned;buy.disabled=isBusy()||!price;retry.textContent=l[10];retry.hidden=!!price||fetching||access.owned;retry.disabled=isBusy();ad.disabled=isBusy();recover.disabled=restore.disabled=isBusy();cancel.textContent=l[3];cancel.disabled=isBusy();msg.textContent=isBusy()?l[8]:notice>=0?l[notice]:'';};
 const parse=(s:string)=>{try{return JSON.parse(s);}catch{return null;}};
 function scheduleRetry(){if(retries>=5){priceFailed=true;refresh();return;}clearTimeout(retryTimer);retryTimer=window.setTimeout(()=>{retries++;fetchPrice();},Math.min(8000,1000*2**retries));}
 function fetchPrice(){if(access.owned||fetching)return;clearTimeout(retryTimer);try{if(!bridge!.isBillingReady()){scheduleRetry();return;}}catch{priceFailed=true;refresh();return;}fetching=true;priceFailed=false;refresh();priceTimer=window.setTimeout(()=>{fetching=false;priceFailed=true;refresh();scheduleRetry();},12000);try{bridge!.queryProductPrices();}catch{clearTimeout(priceTimer);fetching=false;priceFailed=true;refresh();scheduleRetry();}}
 function open(id=''){stop();target=id;notice=-1;if(!dialog.open)dialog.showModal();refresh();if(!price){retries=0;fetchPrice();}}
 function clearBusy(){clearTimeout(busyTimer);busy=' ';}
 function startBusy(kind:'ad'|'buy'|'restore'){busy=kind;notice=-1;refresh();busyTimer=window.setTimeout(()=>{clearBusy();notice=6;refresh();},kind==='restore'?20000:300000);}
 function finishOwned(){const before=access.owned;access.owned=readOwned();if(before&&!access.owned)select('hammer');if(access.owned&&dialog.open&&!isBusy()){const id=target;dialog.close();target='';if(id)select(id);}refresh();}
 const onBillingReady=()=>{retries=0;fetchPrice();finishOwned();};
 const onProductPrice=(s:string)=>{if(!fetching)return;clearTimeout(priceTimer);fetching=false;price=readPrice(parse(s));priceFailed=!price;if(!price)scheduleRetry();refresh();};
 const onPurchaseResult=(s:string)=>{if(busy==='buy'){clearBusy();const r=parse(s);notice=r?.code===0&&readOwned()?7:r?.code===1?-1:6;}finishOwned();};
 const onRestoreResult=(s:string)=>{if(busy==='restore'){clearBusy();const r=parse(s);notice=r?.success==='1'||r?.success===true?7:r?.code==='not_found'?9:6;}finishOwned();};
 const onRewardedResult=(s:string)=>{const r=parse(s);if(busy!=='ad'||r?.requestId!==requestId||r?.weapon!==target)return;clearBusy();if(r.earned===true){const id=target;access.reward(id);dialog.close();target='';refresh();select(id);}else{notice=6;refresh();}try{bridge.prepareRewardedAd();}catch{}};
 // Simulated callbacks are private to the preview; unsolicited native callbacks cannot change QA state.
 if((import.meta.env.DEV||import.meta.env.MODE==='developer-preview')&&preview)preview.setCallbacks({
  fromAndroid_GooglePlayProductsInfo:onProductPrice,fromAndroid_GooglePlayResult:onPurchaseResult,
  fromAndroid_UnlockAllRestoreResult:onRestoreResult,fromAndroid_RewardedResult:onRewardedResult
 });
 const ignoreNativeCallback=()=>{};
 w.fromAndroid_BillingReady=preview?ignoreNativeCallback:onBillingReady;
 w.fromAndroid_GooglePlayProductsInfo=preview?ignoreNativeCallback:onProductPrice;
 w.fromAndroid_GooglePlayResult=preview?ignoreNativeCallback:onPurchaseResult;
 w.fromAndroid_UnlockAllRestoreResult=preview?ignoreNativeCallback:onRestoreResult;
 w.fromAndroid_RewardedResult=preview?ignoreNativeCallback:onRewardedResult;
 w.fromiOS_ProductPrice=w.fromAndroid_GooglePlayProductsInfo;
 w.fromiOS_PurchaseResult=w.fromAndroid_GooglePlayResult;
 w.fromiOS_RestoreResult=w.fromAndroid_UnlockAllRestoreResult;
 w.fromiOS_RewardedResult=w.fromAndroid_RewardedResult;
 w.fromiOS_BillingReady=w.fromAndroid_BillingReady;
 ad.onclick=()=>{if(isBusy()||!target||access.canUse(target))return;startBusy('ad');requestId=String(++seq)+'-'+Date.now();try{bridge.showRewardedAd(target,requestId);}catch{clearBusy();notice=6;refresh();}};
 buy.onclick=()=>{if(isBusy()||access.owned||!price)return;startBusy('buy');try{bridge.purchaseUnlockAll();}catch{clearBusy();notice=6;refresh();}};
 retry.onclick=()=>{retries=0;fetchPrice();};
 const restorePurchase=()=>{if(isBusy())return;if(!dialog.open)open();startBusy('restore');try{bridge.restoreUnlockAll();}catch{clearBusy();notice=6;refresh();}};
 recover.onclick=restore.onclick=restorePurchase;entry.onclick=()=>open();cancel.onclick=()=>{if(!isBusy()){dialog.close();target='';}};
 dialog.addEventListener('cancel',e=>{if(isBusy())e.preventDefault();else target='';});
 document.addEventListener('game-language-change',refresh);window.addEventListener('online',()=>{retries=0;fetchPrice();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(!price){retries=0;fetchPrice();}finishOwned();}});
 if((import.meta.env.DEV||import.meta.env.MODE==='developer-preview')&&preview)mountDeveloperPanel(settings,owned=>{
  stop();preview.setOwned(owned);access=new WeaponAccess(true,owned);
  if(!access.canUse(document.querySelector<HTMLElement>('#game')?.dataset.mode??''))select('hammer');
  notice=-1;refresh();if(!owned){retries=0;fetchPrice();}
 });
 refresh();fetchPrice();try{bridge.prepareRewardedAd();}catch{}
 return {choose:(id:string)=>{if(access.canUse(id))select(id);else open(id);}};
}
