import {getLocale,t} from './i18n.ts';
import {feedbackText} from './locales/feedback.ts';
import {economy} from './economy/start.ts';
import {queue,type Port,type Notice} from './feedback-queue.ts';
import {gameClock} from './game-clock.ts';
import {bindMenuButtonCue} from './menu-audio.ts';

import {feedbackMode} from './feedback-mode.ts';
const previewBuild=import.meta.env.DEV||import.meta.env.MODE==='developer-preview';
const version=document.querySelector<HTMLElement>('#game')?.dataset.version??'unknown';
const labels=()=>feedbackText[getLocale()].split('|');
export async function installFeedback(pause:()=>void,resume:()=>void,idle:()=>boolean,play:()=>void){
 const host=window as unknown as {jsbridge_ios?:{feedback:Port},jsbridge_android?:{feedback:Port}};
 const port=(host.jsbridge_ios??host.jsbridge_android)?.feedback;
 let capability:unknown=false;
 try{capability=await port?.('enabled','');}catch{/* older or unavailable bridge */}
 const mode=feedbackMode(previewBuild,capability);
 if(mode==='hidden')return;
 const preview=mode==='simulate';
 const account=mode==='full'?await economy:null;
 const trigger=document.createElement('button'),modal=document.createElement('dialog');
 trigger.type='button';trigger.id='support';modal.id='support-modal';
 document.querySelector('#settings-close')!.before(trigger);
 modal.innerHTML='<h2 id="support-title"></h2><textarea rows="5" dir="auto" aria-labelledby="support-title"></textarea><small></small><button class="privacy"></button><p role="status"></p><footer><button class="cancel"></button><button class="send"></button></footer>';
 modal.setAttribute('aria-labelledby','support-title');document.body.append(modal);
 const input=modal.querySelector('textarea')!,info=modal.querySelector('small')!,status=modal.querySelector('p')!;
 const [privacy,cancel,send]=Array.from(modal.querySelectorAll('button'));
 let busy=false,notice=false,weapon:string|null=null;
 const update=()=>{
  const l=labels();
  trigger.textContent=modal.querySelector('h2')!.textContent=l[0];
  privacy.textContent=l[3];cancel.textContent=t('restartCancel');
  send.textContent=notice?t('done'):l[1];
  info.textContent=l[2];modal.dir=document.documentElement.dir;
 };
 document.addEventListener('game-language-change',update);update();
 const show=(text?:string)=>{
  if(gameClock.paused||document.hidden||document.querySelector('dialog[open]'))return;
  weapon=document.querySelector<HTMLElement>('#game')!.dataset.mode??null;
  pause();notice=!!text;input.value='';status.textContent=text??'';
  input.hidden=info.hidden=cancel.hidden=privacy.hidden=notice;
  update();modal.showModal();
 };
 const close=()=>{if(!busy){modal.close();input.value='';resume();}};
 trigger.onclick=()=>{show();play();};
 bindMenuButtonCue(modal,play);
 cancel.onclick=close;modal.oncancel=e=>{e.preventDefault();close();};
 privacy.onclick=()=>{
  if(preview)status.textContent=labels()[2]+' · '+t('simulation');
  else void port!('privacy','').catch(()=>{status.textContent=labels()[5];});
 };
 const q=preview?null:mode==='ordinary'?queue(port!,null):account?queue(port!,account.wallet):null;
 const safe=()=>idle()&&!gameClock.paused&&!document.hidden&&!document.querySelector('dialog[open]');
 const notify=(n:Notice)=>{
  const index:Record<string,number>={invalid:6,expired:7,disabled:8,exhausted:9,claimed:10,confirmed:10,credited:11};
  const text=labels()[index[n.status]??5]+(n.status==='credited'?'  🪙 +'+n.coins+'  💎 +'+n.rubies:'');
  if(safe())show(text);
  else {
   const wait=window.setInterval(()=>{if(safe()){clearInterval(wait);show(text);}},500);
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
   notice=input.hidden=info.hidden=cancel.hidden=privacy.hidden=true;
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
