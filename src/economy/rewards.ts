import type {Bug} from '../bugs.ts';
import type {Fatality} from '../attack.ts';
import type {openWallet} from './core.ts';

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
export function rewardScene(account:Promise<Account|null>,celebrate:(x:number,y:number)=>void){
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
   if(await active.wallet.collect(b)&&round===generation)celebrate(x,y);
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
export function coinBurst(x:number,y:number){
 const dock=document.querySelector('#tool-dock')!.getBoundingClientRect();
 const target=document.querySelector('#wallet')?.getBoundingClientRect();
 const end=target?.width?[target.left+15,target.top+14]:[dock.left+35,dock.top+12];
 const game=document.querySelector('#game')!.getBoundingClientRect();
 x+=game.left;y+=game.top;
 for(let i=0;i<5;i++){
  const node=document.createElement('i');node.className='reward-coin flying';node.setAttribute('aria-hidden','true');
  const move=(a:number,b:number)=>'translate3d('+(a-9)+'px,'+(b-9)+'px,0)';
  const angle=i*Math.PI*.4;
  document.body.append(node);
  const flight=node.animate([{transform:move(x,y),opacity:1},{transform:move(x+40*Math.cos(angle),y-16+34*Math.sin(angle)),offset:.3,easing:'ease-in'},{transform:move(end[0],end[1]),opacity:.9}],{duration:610+i*32,easing:'ease-out'});
  flight.finished.then(()=>node.remove(),()=>node.remove());
 }
}
export function coinSamples(rate:number){
 return Float32Array.from({length:Math.floor(rate*.32)},(_,i)=>{
  const t=i/rate,note=(s:number,f:number)=>s<0?0:Math.min(1,s*500)*Math.exp(-18*s)*(.6*Math.sin(s*f*Math.PI*2)+.22*Math.sin(s*f*Math.PI*4.03));
  return note(t,1318)+note(t-.063,1976);
 });
}
