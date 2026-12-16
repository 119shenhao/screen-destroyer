import {getLocale,t,type Key} from './i18n';
import {shopCopy} from './locales/shop';
import {monetizationText} from './locales/monetization';
import {mountDeveloperPanel} from './developer-preview';
import {economy} from './economy/start';
import {currencyCopy} from './locales/currency';
import {catalog,type Currency} from './economy/core';
import {adSession,type AdBridge} from './economy/ads';
import {prices} from './economy/products';
import {FREE_TOOLS} from './weapon-access';
import './shop.css';
import {orders,endpoint,type Proof,type StoreConfig} from './economy/orders';
import {privacyText} from './locales/privacy';
import {bindMenuButtonCue} from './menu-audio';

// Legacy sales are disconnected at the entry point. See legacy-unlock.ts for the retired flow.
type Native=Pick<AdBridge,'prepareRewardedAd'|'showRewardedAd'>&{
 isAllWeaponsOwned():boolean;restoreUnlockAll():void;
 economy?(key:string,value:string):Promise<string>|string;
 storage?(op:string,key:string,value:string):Promise<string>;
 coinCommand?(op:string,value:string):void;privacyOptions?():void;testCommerce?():boolean;
};
const previewBuild=import.meta.env.DEV||import.meta.env.MODE==='developer-preview';
const parse=(s:string)=>{try{return JSON.parse(s);}catch{return undefined;}};
const coin='<i class="gold" aria-hidden="true">★</i>';
const ruby='<i class="ruby" aria-hidden="true"></i>';
export function setupMonetization(select:(id:string)=>void,stop:()=>void,playCue:(id:string)=>void){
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
 function complete(error:boolean){busy=false;clearTimeout(timeout);notice=error?6:-1;refresh();}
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
   store=orders(account.wallet,cfg,p=>command('finish',{proof:p.proof,productId:p.productId}),account.now,complete);
   store.resume(false);
   void account.firstSync.then(()=>store?.resume());
  }
 }
 function transaction(data:Proof&{status:string}){
  if(!data||!store)return;
  if(data.status==='purchased')void store.receive(data);
  else if(data.status==='finished')void store.finalized(data).catch(()=>complete(true));
  else complete(data.status!=='cancelled');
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
 <p role="status"></p><button data-action="cancel"></button>`;
 document.body.append(panel);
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
 const readOwned=()=>{try{legacy=native?.isAllWeaponsOwned()===true;}catch{/* Preserve confirmed ownership on transient bridge failures. */}};
 const allowed=(id:string)=>FREE_TOOLS.has(id)||legacy||previewOwned||account?.wallet.snapshot().owned.some(k=>k===id);
 const remaining=()=>{const now=account?.now();return now?(canSkipAdCooldown&&skipAdCooldown?0:Math.max(0,(account?.wallet.adState().adUntil??0)-now)):null;};
 function countdown(){
  const c=shopCopy[getLocale()],left=remaining(),secs=Math.ceil((left??0)/1000);
  const text=[Math.floor(secs/60),secs%60].map(n=>String(n).padStart(2,'0')).join(':');
  const ad=button('ad');ad.classList.toggle('cool',secs>0);
  ad.disabled=busy||left===null||!ads||ads.busy;
  el('[data-action=ad] em').textContent=left===null?c[8]:secs?c[9]+' '+text:dialogMode==='shop'?c[7]:'';
  el('.wait strong').textContent=left===null?'—':text;
  if(dialogMode==='wait'&&left===0){dialogMode=back;refresh();}
 }
 function refresh(){
  const l=monetizationText[getLocale()],c=shopCopy[getLocale()],state=account?.wallet.snapshot();
  const d=currencyCopy[getLocale()];
  const sum=coin+' '+(state?.balance??'—')+' '+ruby+' '+(state?.rubies??'—');
  balance.innerHTML=sum;balance.setAttribute('aria-label',d[0]+' '+c[11]+' '+(state?.balance??'—')+' '+d[1]+' '+(state?.rubies??'—'));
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
  el('.coin-sum').innerHTML=sum;el('.coin-sum').hidden=!shop&&!weapon;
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
  el('p').textContent=busy?l[8]:notice<0?'':l[notice];countdown();
 }
 let back='shop';
 function open(mode:string){
  stop();dialogMode=mode;notice=-1;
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
  busy=true;notice=-1;refresh();
  try{
   if(store&&native?.coinCommand){
    const owner=await account.wallet.ensureOwner();
    const price=quotes.get(id);if(!price)throw Error('Quote expired');
    timeout=window.setTimeout(()=>{complete(true);store?.resume(false);},120000);
    command('buy',{productId:id,owner,price});
    return;
   }else throw Error('Store unavailable');
  }catch{notice=6;}
  busy=false;refresh();
 }
 restore.onclick=()=>{
  if(busy)return;
  try{native?.restoreUnlockAll();}catch{notice=6;}
  readOwned();refresh();
 };
 for(const prefix of ['fromAndroid_','fromiOS_']){
  const bind=(name:string,callback:(data:any)=>void)=>Object.assign(w,{[prefix+name]:(raw:string)=>{if(native)callback(parse(raw));}});
  bind('BillingReady',reload);bind('RewardedResult',r=>ads?.result(r));bind('CoinPrices',r=>{configured(r);if(config&&r?.endpoint===config.endpoint&&r?.env===config.env&&r?.platform===config.platform&&r?.autoEnvironment===config.autoEnvironment)gotPrices(r);});
  bind('CoinResult',transaction);bind('Privacy',r=>{privacy.hidden=!(r===true||r?.required===true);});
  for(const name of ['GooglePlayResult','UnlockAllRestoreResult','RestoreResult','PurchaseResult'])bind(name,restoreState);
 }
 if(previewBuild)mountDeveloperPanel(settings,async owned=>{
   stop();if(!owned&&account&&!native)await account.wallet.resetPreviewOwnership();previewOwned=owned;
   if(!allowed(document.querySelector<HTMLElement>('#game')?.dataset.mode??''))select('hammer');
   refresh();
 },canSkipAdCooldown?enabled=>{skipAdCooldown=enabled;refresh();}:undefined);
 void economy.then(a=>{
  if(!a)return;
  account=a;if(native)reload();
  a.wallet.subscribe(refresh);
  const journal=async(op:string,id='')=>{
   if(!native)throw Error('Native reward unavailable');
   const result=await (native?.economy?native.economy(op,id):native?.storage?.('economy',op,id));
   if(!result)throw Error('Reward journal unavailable');
   return result==='none'?'':result;
  };
  if(native)ads=adSession(a,{
   prepareRewardedAd:()=>native?.prepareRewardedAd(),
   showRewardedAd:(weapon,requestId)=>{
    native.showRewardedAd(weapon,requestId);
   },
   earned:()=>journal('-2'),acknowledge:id=>journal('-3',id)
  },error=>{notice=error?6:-1;refresh();});
  refresh();
 });
 document.addEventListener('game-language-change',refresh);window.addEventListener('online',reload);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)reload();});
 reload();try{native?.prepareRewardedAd();}catch{}
 return {choose:(id:string)=>{if(allowed(id))select(id);else {target=id;open('weapon');}}};
}
