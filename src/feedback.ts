import {isDeveloperBuild} from './build-mode.ts';
import {prepareDialog} from './webkit.ts';
import {savedPort} from './profile.ts';
import {getLocale,t,formatNumber} from './i18n.ts';
import {currencyIcons} from './economy/currency-icons.ts';
import {currencyCopy} from './locales/currency.ts';
import {shopCopy} from './locales/shop.ts';
import {feedbackText} from './locales/feedback.ts';
import {economy} from './economy/start.ts';
import {queue,type Port,type Notice} from './feedback-queue.ts';
import {gameClock} from './game-clock.ts';
import {bindMenuButtonCue} from './menu-audio.ts';

import {feedbackMode} from './feedback-mode.ts';
const previewBuild=isDeveloperBuild();
const version=document.querySelector<HTMLElement>('#game')?.dataset.version??'unknown';
const labels=()=>feedbackText[getLocale()].split('|');
export async function installFeedback(pause:()=>void,resume:()=>void,idle:()=>boolean,play:()=>void,playReward:()=>void){
 const host=window as unknown as {jsbridge_ios?:{feedback:Port},jsbridge_android?:{feedback:Port}};
 const port=(host.jsbridge_ios??host.jsbridge_android)?.feedback;
 let capability:unknown=false;
 try{capability=await port?.('enabled','');}catch{/* older or unavailable bridge */}
 const mode=feedbackMode(previewBuild,capability);
 if(mode==='hidden')return;
 const preview=mode==='simulate';
 const account=mode==='full'||mode==='ordinary'?await economy:null;
 const trigger=document.createElement('button'),modal=document.createElement('dialog');
 trigger.type='button';trigger.id='support';modal.id='support-modal';
 document.querySelector('#settings-close')!.before(trigger);
 modal.innerHTML='<h2 id="support-title"></h2><textarea rows="5" dir="auto" aria-labelledby="support-title"></textarea><p role="status"></p><div class="support-rewards" hidden><div class="support-reward coins-reward" hidden><span class="reward-icon"></span><div><span class="reward-label"></span><strong dir="ltr"></strong></div></div><div class="support-reward rubies-reward" hidden><span class="reward-icon"></span><div><span class="reward-label"></span><strong dir="ltr"></strong></div></div></div><footer><button class="cancel"></button><button class="send"></button></footer>';
 modal.setAttribute('aria-labelledby','support-title');document.body.append(modal);prepareDialog(modal);
 const input=modal.querySelector('textarea')!,status=modal.querySelector('p')!;
 const [cancel,send]=Array.from(modal.querySelectorAll('button'));
 const rewards=modal.querySelector<HTMLElement>('.support-rewards')!;
 const rewardRows=(['coins','rubies'] as const).map(currency=>{
  const row=rewards.querySelector<HTMLElement>('.'+currency+'-reward')!;
  row.querySelector('.reward-icon')!.innerHTML=currencyIcons[currency];
  return {currency,row,label:row.querySelector('.reward-label')!,amount:row.querySelector('strong')!};
 });
 let currentReward:Notice|undefined;
 const paintRewards=()=>{
  const locale=getLocale();
  rewards.hidden=currentReward?.status!=='credited';
  modal.classList.toggle('reward-success',!rewards.hidden);
  for(const {currency,row,label,amount} of rewardRows){
   const n=currentReward?.[currency]??0;
   row.hidden=rewards.hidden||n<=0;
   label.textContent=currency==='coins'?shopCopy[locale][11]:currencyCopy[locale][1];
   amount.textContent='+'+formatNumber(n);
  }
 };
 let busy=false,notice=false,weapon:string|null=null;
 const update=()=>{
  const l=labels();
  trigger.textContent=modal.querySelector('h2')!.textContent=l[0];
  cancel.textContent=t('restartCancel');
  send.textContent=notice?t('done'):l[1];
  modal.dir=document.documentElement.dir;
  paintRewards();
 };
 document.addEventListener('game-language-change',update);update();
 const show=(text?:string,reward?:Notice)=>{
  if(gameClock.paused||document.hidden||document.querySelector('dialog[open]'))return;
  weapon=document.querySelector<HTMLElement>('#game')!.dataset.mode??null;
  pause();notice=!!text;currentReward=reward;input.value='';status.textContent=text??'';
  input.hidden=cancel.hidden=notice;
  update();modal.showModal();
  if(currentReward?.status==='credited')playReward();
 };
 const close=()=>{if(!busy){modal.close();input.value='';resume();}};
 trigger.onclick=()=>{show();play();};
 bindMenuButtonCue(modal,play);
 cancel.onclick=close;modal.oncancel=e=>{e.preventDefault();close();};
 const q=preview?null:mode==='ordinary'?queue(savedPort(port!),account?.wallet??null,!!account):account?queue(savedPort(port!),account.wallet):null;
 const safe=()=>idle()&&!gameClock.paused&&!document.hidden&&!document.querySelector('dialog[open]');
 const notify=(n:Notice)=>{
  const index:Record<string,number>={invalid:6,expired:7,disabled:8,exhausted:9,claimed:10,confirmed:10,credited:11};
  const text=labels()[index[n.status]??5];
  if(safe())show(text,n);
  else {
   const wait=window.setInterval(()=>{if(safe()){clearInterval(wait);show(text,n);}},500);
  }
 };
 const pump=()=>{if(!document.hidden)void q?.tick(safe,notify).catch(()=>{});};
 send.onclick=async()=>{
  if(busy)return;
  if(notice){close();return;}
  const message=input.value;
  if(!message.trim()||[...message].length>2000){status.textContent=[...message].length+' / 2000';input.focus();return;}
  busy=send.disabled=cancel.disabled=input.disabled=true;
  try{
   if(preview){
    sessionStorage.setItem('support-preview',JSON.stringify({message,weapon,language:getLocale(),version}));
    sessionStorage.removeItem('support-preview');
   }else if(q)await q.enqueue(message,getLocale(),weapon,version);
   else throw Error('Storage unavailable');
   notice=input.hidden=cancel.hidden=true;
   status.textContent=preview?t('simulation')+' · '+labels()[4]:labels()[4];
   update();send.focus();pump();
  }catch{status.textContent=labels()[5];}
  finally{busy=send.disabled=cancel.disabled=input.disabled=false;}
 };
 if(q){
  window.addEventListener('online',pump);document.addEventListener('visibilitychange',pump);
  window.setInterval(pump,2500);pump();
 }
}
