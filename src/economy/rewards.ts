import type {Bug} from '../bugs.ts';
import type {Fatality} from '../attack.ts';
import {catalog,type openWallet} from './core.ts';

export function eligible(b:Bug){
 return b.band===4&&['initial','first','ordinary','rescue','wave','expansion'].includes(b.birth??'');
}
export function playerKill(event:Fatality){
 const source=event.origin?.source;
 if(!source)return false;
 switch(event.cause){
  case 'fire':return source==='fire'||source==='flamethrower';
  case 'acid':case 'laser':case 'hammer':return source===event.cause;
  case 'blast':return source==='bomb';
  case 'electric':return source==='tesla';
  case 'mechanical':return source==='drill'||source==='saw';
  case 'gun':return source==='smg'||source==='shotgun';
  default:return false;
 }
}

type Account={wallet:Awaited<ReturnType<typeof openWallet>>,now:()=>number|null,firstSync:Promise<void>};
export function rewardScene(account:Promise<Account|null>,celebrate:(x:number,y:number,before:number,after:number)=>void){
 let generation=0;
 const seen=new WeakSet<Bug>(),live=new Map<Bug,HTMLElement>();
 const pending=new WeakMap<Bug,Promise<boolean>>();
 let active:Account|null=null;
 void account.then(a=>{active=a;});
 function birth(b:Bug){
  if(!eligible(b)||seen.has(b))return;
  seen.add(b);
  const round=generation;
  const assign=async()=>{
   const a=active??await account;
   if(!a)return false;
   // Initial spawn coincides with asynchronous cold start. Never retry on later syncs.
   if(b.birth==='initial'&&a.now()===null)await a.firstSync;
   if(round!==generation||b.dead)return false;
   if(!await a.wallet.mark(b,a.now()))return false;
   if(round!==generation){a.wallet.release(b);return false;}
   if(!b.dead){
    const node=document.createElement('i');node.className='reward-coin';node.hidden=true;
    node.setAttribute('aria-hidden','true');document.querySelector('#game')!.append(node);
    live.set(b,node);
   }
   return true;
  };
  pending.set(b,assign().catch(()=>false));
 }
 function death(b:Bug,event:Fatality,x:number,y:number){
  const assigned=pending.get(b);
  if(!assigned)return;
  pending.delete(b);live.get(b)?.remove();live.delete(b);
  const round=generation;
  void assigned.then(async ok=>{
   if(!ok||!active)return;
   if(!playerKill(event)){active.wallet.release(b);return;}
   if(await active.wallet.collect(b)&&round===generation){
    const after=active.wallet.snapshot().balance;
    celebrate(x,y,after-catalog().bug,after);
   }
  }).catch(()=>console.warn('Coin settlement unavailable'));
 }
 function reset(){
  generation++;
  for(const [b,node] of live){node.remove();active?.wallet.release(b);}
  live.clear();
 }
 function draw(){
  for(const [b,node] of live){
   node.hidden=b.escape?.state==='hidden'||!!(b.emergence&&b.escape?.state==='entering');
   if(node.hidden)continue;
   const x=b.x+Math.cos(b.angle)*b.size*.4,y=b.y-(b.air?.z??0)*.78-(b.hover??0)+Math.sin(b.angle)*b.size*.4;
   node.style.transform='translate3d('+(x-9)+'px,'+(y-25)+'px,0)';
  }
 }
 return {birth,death,reset,draw};
}
export function coinBurst(x:number,y:number,destination?:HTMLElement){
 const flights:Animation[]=[];
 const dock=document.querySelector('#tool-dock')!.getBoundingClientRect();
 const target=(destination??document.querySelector('#wallet'))?.getBoundingClientRect();
 const end=target?.width?[target.left+15,target.top+14]:[dock.left+35,dock.top+12];
 const game=document.querySelector('#game')!.getBoundingClientRect();
 x+=game.left;y+=game.top;
 for(let i=0;i<5;i++){
  const node=document.createElement('i');node.className='reward-coin flying';node.setAttribute('aria-hidden','true');
  const move=(a:number,b:number)=>'translate3d('+(a-9)+'px,'+(b-9)+'px,0)';
  const angle=i*Math.PI*.4;
  document.body.append(node);
  const flight=node.animate([{transform:move(x,y),opacity:1},{transform:move(x+40*Math.cos(angle),y-16+34*Math.sin(angle)),offset:.3,easing:'ease-in'},{transform:move(end[0],end[1]),opacity:.9}],{duration:610+i*32,easing:'ease-out'});
  flights.push(flight);
  flight.finished.then(()=>node.remove(),()=>node.remove());
 }
 return {finished:Promise.all(flights.map(f=>f.finished)).then(()=>true,()=>false),cancel:()=>flights.forEach(f=>f.cancel())};
}
export function coinSamples(rate:number){
 return Float32Array.from({length:Math.floor(rate*.32)},(_,i)=>{
  const t=i/rate,note=(s:number,f:number)=>s<0?0:Math.min(1,s*500)*Math.exp(-18*s)*(.6*Math.sin(s*f*Math.PI*2)+.22*Math.sin(s*f*Math.PI*4.03));
  return note(t,1318)+note(t-.063,1976);
 });
}

export const coinFeedbackTiming=Object.freeze({count:2000,visible:5000,fade:300,tick:110});
export function coinCountAt(from:number,to:number,elapsed:number){
 const p=Math.max(0,Math.min(1,elapsed/coinFeedbackTiming.count));
 return p===1?to:Math.floor(from+(to-from)*p);
}
// A display-only counter. Only the already-committed reward callback can start it.
export function createCoinFeedback(openMenu:()=>void,canShow:()=>boolean,format:(n:number)=>string,
 cue:(kind:'coin'|'coin-count',group:object)=>void,stopCue:(group:object)=>void){
 const button=document.createElement('button');
 button.id='coin-reward-hud';button.type='button';button.tabIndex=-1;button.setAttribute('aria-controls','tool-menu');
 button.setAttribute('aria-hidden','true');
 const icon=document.createElement('i');icon.className='gold';icon.textContent='★';icon.setAttribute('aria-hidden','true');
 const number=document.createElement('span');
 button.append(icon,number);document.body.append(button);
 let frame=0,started=0,from=0,to=0,shown=0,lastTick=-Infinity,active=false;
 const group={},pending=new Set<ReturnType<typeof coinBurst>>();
 function cancel(){
  if(frame)cancelAnimationFrame(frame);frame=0;active=false;
  for(const flight of pending)flight.cancel();pending.clear();
  stopCue(group);button.dataset.state='hidden';button.tabIndex=-1;button.setAttribute('aria-hidden','true');
 }
 function display(value:number){shown=value;number.textContent=format(value);}
 function step(now:number){
  frame=0;if(!canShow()){cancel();return;}
  const elapsed=now-started,value=coinCountAt(from,to,elapsed);
  if(value!==shown){
   display(value);
   if(now-lastTick>=coinFeedbackTiming.tick||value===to){cue('coin-count',group);lastTick=now;}
  }
  if(elapsed>=coinFeedbackTiming.visible+coinFeedbackTiming.fade){cancel();return;}
  if(elapsed>=coinFeedbackTiming.visible)button.dataset.state='fading';
  frame=requestAnimationFrame(step);
 }
 function arrive(before:number,after:number){
  if(!canShow())return;
  const now=performance.now();
  // Merge a new reward into the current displayed value, not a stale starting balance.
  from=active&&before===to?coinCountAt(from,to,now-started):before;
  to=after;started=now;active=true;lastTick=-Infinity;
  display(from);button.dataset.state='visible';button.tabIndex=0;button.removeAttribute('aria-hidden');
  if(!frame)frame=requestAnimationFrame(step);
 }
 button.addEventListener('click',()=>{if(active&&canShow()){cancel();openMenu();}});
 for(const event of ['contextmenu','selectstart'])button.addEventListener(event,e=>e.preventDefault());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
 for(const event of ['game-orientation-change','game-restart-change'])document.addEventListener(event,()=>{if(!canShow())cancel();});
 window.addEventListener('pagehide',cancel);
 return {cancel,reward(x:number,y:number,before:number,after:number){
  if(!canShow())return;
  cue('coin',group);
  const flight=coinBurst(x,y,icon);pending.add(flight);
  void flight.finished.then(ok=>{if(pending.delete(flight)&&ok)arrive(before,after);});
 }};
}
// Short metallic counting tick, distinct from the existing burst cue.
export function coinCountSamples(rate:number){
 const out=Float32Array.from({length:Math.ceil(rate*.095)},(_,i)=>{
  const t=i/rate;
  return Math.min(1,t*650)*Math.exp(-42*t)*(.54*Math.sin(t*2*Math.PI*1760)+.16*Math.sin(t*2*Math.PI*3523));
 });
 out[0]=out[out.length-1]=0;return out;
}
