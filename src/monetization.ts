import {prepareDialog} from './webkit.ts';
import {getLocale,t,type Key} from './i18n';
import {shopCopy,adLoadingCopy} from './locales/shop';
import {monetizationText} from './locales/monetization';
import {mountDeveloperPanel} from './developer-preview';
import {economy} from './economy/start';
import {currencyCopy} from './locales/currency';
import {currencyIcons} from './economy/currency-icons';
import {catalog,type Currency} from './economy/core';
import {adSession,type AdBridge} from './economy/ads';
import {prices} from './economy/products';
import {FREE_TOOLS} from './weapon-access';
import './shop.css';
import {orders,endpoint,orderKey,validProof,type Proof,type StoreConfig} from './economy/orders';
import {privacyText} from './locales/privacy';
import {bindMenuButtonCue} from './menu-audio';
import {purchaseCopy} from './locales/purchase';
import {purchaseBalanceAt,newlyCredited,newlyRewardedAd,type Balances} from './economy/purchase-feedback';

// Legacy non-consumable restore remains native.
type Native=Pick<AdBridge,'prepareRewardedAd'|'showRewardedAd'>&{
 isAllWeaponsOwned():boolean;restoreUnlockAll():void;
 adJournal?(op:string,id:string):Promise<string>|string;
 storageProtocol?():number;coinCommand?(op:string,value:string):void;privacyOptions?():void;testCommerce?():boolean;
};
const previewBuild=__SD_DEVELOPER_BUILD__;
const parse=(s:string)=>{try{return JSON.parse(s);}catch{return undefined;}};
const {coins:coin,rubies:ruby}=currencyIcons;
export function setupMonetization(select:(id:string)=>void,stop:()=>void,playCue:(id:string)=>void,playRewardCue:()=>void,onAdAudio:(active:boolean)=>void=()=>{},previewRound?:()=>void){
 const w=window as Window & {jsbridge_android?:Native;jsbridge_ios?:Native};
 const host=w.jsbridge_android??w.jsbridge_ios;
 const native=(!previewBuild||host?.testCommerce?.()===true)?host:undefined;
 if(!previewBuild&&!native)return {choose:select};
 let account:Awaited<typeof economy>=null,ads:ReturnType<typeof adSession>|undefined;
 let tab:Currency='coins';
 const canSkipAdCooldown=previewBuild&&host?.testCommerce?.()===true;
 let skipAdCooldown=false;
 let previewOwned=previewBuild,legacy=false,dialogMode='weapon',target='',busy=false,notice=-1,interval=0;
 let store:ReturnType<typeof orders>|undefined,config:StoreConfig|undefined,timeout=0;
 const command=(op:string,data:object={})=>native?.coinCommand?.(op,JSON.stringify(data));
 let phase:''|'launch'|'verify'|'grant'|'success'|'cancel'='',purchaseId='',purchaseKey='';
 let previous:Balances|undefined,priorOrders=new Map<string,string>(),priorAdPaid:string|undefined;
 let pendingAd:{from:Balances;to:Balances}|undefined;
 let audioAdRequest='';
 let animation:{from:Balances;to:Balances;start:number}|undefined,frame=0;
 function stopAnimation(){cancelAnimationFrame(frame);frame=0;animation=undefined;}
 function paintBalance(state:Balances|undefined){
  const shown=animation?purchaseBalanceAt(animation.from,animation.to,performance.now()-animation.start):state;
  const sum=coin+' '+(shown?.balance??'—')+' '+ruby+' '+(shown?.rubies??'—');
  balance.innerHTML=sum;el('.coin-sum').innerHTML=sum;
 }
 function animateBalance(from:Balances,to:Balances){
  stopAnimation();animation={from,to,start:performance.now()};
  function tick(){
   if(!animation)return;
   const done=performance.now()-animation.start>=500;
   if(done)animation=undefined;
   paintBalance(to);frame=done?0:requestAnimationFrame(tick);
  }
  tick();
 }
 function complete(error:boolean,p?:Proof){
  if(purchaseId&&p&&(p.productId!==purchaseId||(purchaseKey&&orderKey(p)!==purchaseKey)))return;
  busy=false;clearTimeout(timeout);
  if(phase!=='success'&&phase!=='cancel'){phase='';notice=error?6:-1;}
  purchaseId='';purchaseKey='';refresh();
 }
 function walletChanged(){
  if(!account)return;
  const state=account.wallet.snapshot(),list=account.wallet.orders();
  const credits=newlyCredited(priorOrders,list);
  priorOrders=new Map(list.map(o=>[orderKey(o),o.state]));
  const adPaid=account.wallet.adState().adPaid;
  const adCredit=!!previous&&newlyRewardedAd(priorAdPaid,adPaid,previous,state);
  priorAdPaid=adPaid;
  if(previous&&(previous.balance!==state.balance||previous.rubies!==state.rubies))pendingAd=undefined;
  if(previous&&adCredit){
   const from=animation?purchaseBalanceAt(animation.from,animation.to,performance.now()-animation.start):previous;
   if(document.hidden){stopAnimation();pendingAd={from,to:state};}
   else {animateBalance(from,state);playRewardCue();}
  }else if(previous&&credits.length){
   const from=animation?purchaseBalanceAt(animation.from,animation.to,performance.now()-animation.start):previous;
   if(state.balance>previous.balance||state.rubies>previous.rubies){
    if(!document.hidden){animateBalance(from,state);
     if(state.balance>previous.balance)playCue('purchase-coins');
     if(state.rubies>previous.rubies)playCue('purchase-rubies');
    }else stopAnimation();
    if(credits.some(o=>o.productId===purchaseId&&(!purchaseKey||orderKey(o)===purchaseKey)))phase='success';
   }
  }else if(animation&&previous&&(previous.balance!==state.balance||previous.rubies!==state.rubies))stopAnimation();
  previous=state;refresh();
 }
 function verified(p:Proof){
  if(p.productId===purchaseId&&(!purchaseKey||purchaseKey===orderKey(p))&&phase!=='success'){
   phase='grant';refresh();
  }
 }
 function restoreState(){
  const prior=legacy;readOwned();
  const current=document.querySelector<HTMLElement>('#game')?.dataset.mode;
  if(prior&&!legacy&&current&&!allowed(current))select('hammer');
  if(legacy&&target&&panel.open){panel.close();target='';clearInterval(interval);}
  refresh();
 }
 function configured(cfg:StoreConfig){
  if(!account||!cfg||!endpoint(cfg.endpoint)||!['production','test'].includes(cfg.env)||
    cfg.platform!==(w.jsbridge_android?'android':'ios'))return;
  if(!config){
   config=cfg;
   store=orders(account.wallet,cfg,p=>command('finish',{proof:p.proof,productId:p.productId}),account.now,complete,undefined,verified);
   store.resume(false);
   void account.firstSync.then(()=>store?.resume());
  }
 }
 function transaction(data:Proof&{status:string}){
  if(!data||!store)return;
  if(data.status==='purchased'){
   if(validProof(data)&&data.productId===purchaseId&&data.platform===config?.platform&&data.env===config.env&&(!purchaseKey||purchaseKey===orderKey(data))&&phase!=='success'){
    purchaseKey=orderKey(data);phase='verify';refresh();
   }
   void store.receive(data);
  }
  else if(data.status==='finished')void store.finalized(data).catch(()=>complete(true,data));
  else {
   if(purchaseId&&data.productId&&data.productId!==purchaseId)return;
   if(data.status==='cancelled'&&purchaseId)phase='cancel';
   complete(data.status!=='cancelled');
  }
 }
 let quotes=new Map<string,string>(),retry=0,attempt=0;
 const locks=Array.from(document.querySelectorAll<HTMLButtonElement>('.weapon-row button'));
 const settings=document.querySelector('#settings-panel')!;
 const privacy=document.createElement('button');privacy.hidden=true;
 privacy.onclick=()=>native?.privacyOptions?.();settings.insertBefore(privacy,settings.querySelector('#settings-close'));
 const restore=document.createElement('button'),balance=document.createElement('button');
 restore.id='restore-purchases';settings.insertBefore(restore,settings.querySelector('#settings-close'));
 balance.id='wallet';document.querySelector('#tool-menu')!.prepend(balance);
 const panel=document.createElement('dialog');panel.className='weapon-unlock coins';panel.setAttribute('aria-labelledby','coin-title');
 panel.innerHTML=`<header><span class="coin-sum"></span><h2 id="coin-title"></h2><button data-action="close">×</button></header>
 <section class="product"><img alt=""><h3></h3><div class="pair"><button data-action="buy"></button><button data-action="buyRuby"></button></div></section>
 <button data-action="ad"><b aria-hidden="true">▶</b><span></span><strong></strong><em></em></button>
 <button data-action="shop"></button><section class="offers"><div class="pair"><button data-action="coins"></button><button data-action="rubies"></button></div><div class="packs"></div><button data-action="retry"></button></section>
 <section class="wait"><b>▶</b><h3></h3><strong></strong><button data-action="ok"></button></section>
 <p role="status"><span class="purchase-message"></span><span class="purchase-dots" aria-hidden="true">...</span></p><button data-action="cancel"></button>`;
 document.body.append(panel);prepareDialog(panel);
 bindMenuButtonCue(panel,playCue);
 const el=(s:string)=>panel.querySelector<HTMLElement>(s)!;
 const button=(s:string)=>panel.querySelector<HTMLButtonElement>('[data-action='+s+']')!;
 const packs=catalog().packs.filter(p=>p.active);
 for(const [i,p] of packs.entries()){
  const card=document.createElement('button');card.dataset.sku=p.productId;
  card.innerHTML='<div aria-hidden="true" class="stack stack'+(i%3)+'">'+(p.currency==='coins'?coin:ruby).repeat([2,4,6][i%3])+'</div><strong></strong><span dir="auto"></span>';
  card.onclick=()=>void purchase(p.productId);
  el('.packs').append(card);
 }
 const offers=Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-sku]'));
 const readOwned=()=>{try{legacy=(native??(host?.storageProtocol?.()===1?host:undefined))?.isAllWeaponsOwned()===true;}catch{/* Preserve confirmed ownership on transient bridge failures. */}};
 const allowed=(id:string)=>FREE_TOOLS.has(id)||legacy||previewOwned||account?.wallet.snapshot().owned.some(k=>k===id);
 const remaining=()=>{const now=account?.now();return now?(canSkipAdCooldown&&skipAdCooldown?0:Math.max(0,(account?.wallet.adState().adUntil??0)-now)):null;};
 function countdown(){
  const c=shopCopy[getLocale()],left=remaining(),secs=Math.ceil((left??0)/1000);
  const text=[Math.floor(secs/60),secs%60].map(n=>String(n).padStart(2,'0')).join(':');
  const ad=button('ad');ad.classList.toggle('cool',secs>0);
  ad.disabled=busy||left===null||!ads||ads.busy;
  el('[data-action=ad] em').textContent=ads?.watching?adLoadingCopy[getLocale()]+'…':left===null?c[8]:secs?c[9]+' '+text:dialogMode==='shop'?c[7]:'';
  el('.wait strong').textContent=left===null?'—':text;
  if(dialogMode==='wait'&&left===0){dialogMode=back;refresh();}
 }
 function refresh(){
  const l=monetizationText[getLocale()],c=shopCopy[getLocale()],state=account?.wallet.snapshot();
  const d=currencyCopy[getLocale()];
  paintBalance(state);balance.setAttribute('aria-label',d[0]+' '+c[11]+' '+(state?.balance??'—')+' '+d[1]+' '+(state?.rubies??'—'));
  privacy.textContent=privacyText[getLocale()];restore.textContent=l[4];restore.disabled=busy;
  for(const b of locks){
   const locked=!allowed(b.id);
   b.classList.toggle('weapon-locked',locked);b.dataset.locked=String(locked);
   b.setAttribute('aria-label',t(b.id as Key)+(locked?' · '+l[0]:''));
  }
  if(!panel.open)return;
  const weapon=dialogMode==='weapon',shop=dialogMode==='shop';
  panel.dataset.mode=dialogMode;panel.dir=document.documentElement.dir||'ltr';
  el('#coin-title').textContent=weapon?l[0]:shop?d[0]:c[8];
  el('.coin-sum').hidden=!shop&&!weapon;
  el('.coin-sum').setAttribute('aria-label',balance.getAttribute('aria-label')!);
  panel.dataset.currency=tab;
  button('coins').innerHTML=coin+' '+c[4];
  button('rubies').innerHTML=ruby+' '+d[2];
  for(const id of ['coins','rubies'])button(id).setAttribute('aria-pressed',String(tab===id));
  el('.product').hidden=!weapon;el('.offers').hidden=!shop;el('.wait').hidden=dialogMode!=='wait';
  button('ad').hidden=!weapon&&(!shop||tab==='rubies');button('shop').hidden=button('cancel').hidden=!weapon;
  button('close').hidden=weapon;button('close').setAttribute('aria-label',l[3]);
  if(weapon){
   const price=catalog().prices[target as keyof ReturnType<typeof catalog>['prices']];
   const img=document.querySelector<HTMLImageElement>('#'+target+' img');
   (el('.product img') as HTMLImageElement).src=img?.src??'';
   el('.product h3').textContent=t(target as Key);
   const rp=catalog().rubyPrices[target];
   for(const [action,icon,n,unit,short,label] of [
    ['buy',coin,price,c[11],(state?.balance??0)<price,c[4]],
    ['buyRuby',ruby,rp,d[1],(state?.rubies??0)<rp,d[2]]
   ] as const){
    const pay=button(action);
    pay.innerHTML=icon+' '+n+' '+unit+(short?' ↗':'')+(action==='buyRuby'?'<small>'+d[3]+'</small>':'');
    pay.setAttribute('aria-label',(short?label:c[3])+' · '+n+' '+unit+(action==='buyRuby'?' '+d[3]:''));
    pay.disabled=busy||!state||!!allowed(target);
   }
  }
  button('shop').textContent=d[0];
  button('cancel').textContent=l[3];button('ok').textContent=c[10];
  el('.wait h3').textContent=c[9];
  el('[data-action=ad] span').textContent=shop?c[6]:c[5];
  el('[data-action=ad] strong').innerHTML=coin+' +'+catalog().ad;
  offers.forEach((card,i)=>{
   const p=packs[i],label=quotes.get(p.productId);
   card.hidden=p.currency!==tab;
   card.querySelector('strong')!.textContent=p.amount.toLocaleString(getLocale())+' '+(tab==='coins'?c[11]:d[1]);
   card.querySelector('span')!.textContent=label??(attempt>1?l[6]:l[5]);
   card.disabled=card.hidden||busy||!label||!state;
  });
  button('retry').textContent=l[10];button('retry').hidden=packs.every(p=>p.currency!==tab||quotes.has(p.productId));
  const copy=purchaseCopy[getLocale()],pack=packs.find(p=>p.productId===purchaseId);
  const adStatus=notice===6&&ads?.failureStatus&&ads.failureStatus!=='closed'?' ('+ads.failureStatus+')':'';
  const message=phase==='launch'?copy[0]:phase==='verify'?copy[1]:phase==='grant'?copy[2].replace('{currency}',pack?.currency==='rubies'?d[1]:c[11]):phase==='success'?copy[3]:phase==='cancel'?copy[4]:busy?l[8].replace(/[…\.]+$/,''):ads?.watching?adLoadingCopy[getLocale()]:notice<0?'':l[notice]+adStatus;
  const status=el('p'),label=el('.purchase-message');
  if(label.textContent!==message)label.textContent=message;
  status.dataset.pending=String((busy||!!ads?.watching)&&phase!=='success'&&phase!=='cancel');
  status.dataset.success=String(phase==='success');status.hidden=!message;countdown();
 }
 let back='shop';
 function open(mode:string){
  stop();dialogMode=mode;if(!busy){notice=-1;phase='';}
  if(!panel.open){panel.showModal();interval=window.setInterval(countdown,500);}
  refresh();panel.scrollTop=0;
 }
 function close(){
  if(dialogMode==='wait')open(back);
  else if(dialogMode==='shop'&&target)open('weapon');
  else {panel.close();target='';clearInterval(interval);}
 }
 panel.oncancel=e=>{e.preventDefault();close();};
 button('close').onclick=button('ok').onclick=button('cancel').onclick=close;
 function shop(currency:Currency){tab=currency;open('shop');}
 balance.onclick=()=>{target='';shop('coins');};
 button('shop').onclick=button('coins').onclick=()=>shop('coins');
 button('rubies').onclick=()=>shop('rubies');
 button('buy').onclick=()=>void unlock('coins');
 button('buyRuby').onclick=()=>void unlock('rubies');
 async function unlock(currency:Currency){
  if(!account||busy||allowed(target))return;
  const id=target,state=account.wallet.snapshot(),c=catalog();
  if(currency==='coins'?state.balance<c.prices[id as keyof typeof c.prices]:state.rubies<c.rubyPrices[id]){
   shop(currency);return;
  }
  busy=true;refresh();
  try{if(await account.wallet.buy(id,currency)&&target===id&&panel.open){close();select(id);}}
  catch{notice=6;}finally{busy=false;refresh();}
 };
 button('ad').onclick=async()=>{
  if(remaining()){back=dialogMode;open('wait');return;}
  notice=-1;const done=ads?.watch(canSkipAdCooldown&&skipAdCooldown);countdown();await done;countdown();
 };
 function gotPrices(data:unknown){
  quotes=prices(data);
  if(quotes.size===packs.length)clearTimeout(retry);
  refresh();
 }
 function query(){
  clearTimeout(retry);attempt++;quotes.clear();
  if(!native){attempt=2;refresh();return;}
  if(attempt<=5)retry=window.setTimeout(query,Math.min(60000,5000*2**attempt));
  try{if(account)command('query');}catch{notice=6;}
  refresh();
 }
 const reload=()=>{attempt=0;restoreState();query();store?.resume();};
 button('retry').onclick=reload;
 async function purchase(id:string){
  if(!account||busy||!quotes.has(id))return;
  busy=true;notice=-1;phase='launch';purchaseId=id;purchaseKey='';refresh();
  try{
   if(store&&native?.coinCommand){
    const owner=await account.wallet.ensureOwner();
    const price=quotes.get(id);if(!price)throw Error('Quote expired');
    timeout=window.setTimeout(()=>{complete(true);store?.resume(false);},120000);
    command('buy',{productId:id,owner,price});
    return;
   }else throw Error('Store unavailable');
  }catch{complete(true);}
 }
 restore.onclick=()=>{
  if(busy)return;
  try{native?.restoreUnlockAll();}catch{notice=6;}
  readOwned();refresh();
 };
 for(const prefix of ['fromAndroid_','fromiOS_']){
  const bind=(name:string,callback:(data:any)=>void)=>Object.assign(w,{[prefix+name]:(raw:string)=>{if(native)callback(parse(raw));}});
  bind('BillingReady',reload);bind('RewardedResult',r=>{
   // The iOS earned event settles the wallet while the video can still own audio.
   if(audioAdRequest&&r?.requestId===audioAdRequest&&typeof r?.earned==='boolean'&&
      !(prefix==='fromiOS_'&&r.status==='earned')){
    if(prefix==='fromiOS_')audioAdRequest='';
    onAdAudio(false);
   }
   ads?.result(r);
  });bind('CoinPrices',r=>{configured(r);if(config&&r?.endpoint===config.endpoint&&r?.env===config.env&&r?.platform===config.platform&&r?.autoEnvironment===config.autoEnvironment)gotPrices(r);});
  bind('CoinResult',transaction);bind('Privacy',r=>{privacy.hidden=!(r===true||r?.required===true);});
  for(const name of ['GooglePlayResult','UnlockAllRestoreResult','RestoreResult','PurchaseResult'])bind(name,restoreState);
 }
 if(previewBuild)mountDeveloperPanel(settings,async owned=>{
   stop();previewOwned=owned;
   if(!allowed(document.querySelector<HTMLElement>('#game')?.dataset.mode??''))select('hammer');
   refresh();
 },canSkipAdCooldown?enabled=>{skipAdCooldown=enabled;refresh();}:undefined,previewRound);
 void economy.then(a=>{
  if(!a)return;
  account=a;if(native)reload();
  previous=a.wallet.snapshot();priorAdPaid=a.wallet.adState().adPaid;priorOrders=new Map(a.wallet.orders().map(o=>[orderKey(o),o.state]));
  a.wallet.subscribe(walletChanged);
  const journal=async(op:string,id='')=>{
   if(!native)throw Error('Native reward unavailable');
   const result=await native.adJournal?.(op,id);
   if(!result)throw Error('Reward journal unavailable');
   return result==='none'?'':result;
  };
  if(native)ads=adSession(a,{
   prepareRewardedAd:()=>native?.prepareRewardedAd(),
   showRewardedAd:(weapon,requestId)=>{
    audioAdRequest=requestId;onAdAudio(true);
    try{native.showRewardedAd(weapon,requestId);}catch(error){onAdAudio(false);throw error;}
   },
   earned:()=>journal('read'),acknowledge:id=>journal('ack',id)
  },error=>{notice=error?6:-1;refresh();});
  refresh();
 });
 document.addEventListener('game-language-change',refresh);window.addEventListener('online',reload);
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){stopAnimation();refresh();return;}
  // Native ads may settle while the WebView is hidden. Show the feedback once on return.
  const reward=pendingAd;pendingAd=undefined;
  if(reward){animateBalance(reward.from,reward.to);playRewardCue();}
  reload();
 });
 reload();try{native?.prepareRewardedAd();}catch{}
 return {choose:(id:string)=>{if(allowed(id))select(id);else {target=id;open('weapon');}}};
}
