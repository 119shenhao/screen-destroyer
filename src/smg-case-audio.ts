// Cosmetic SMG shell landing cue; no damage or visual changes.
import type {SMGCase} from './smg.ts';
export const SMG_CASE_AUDIO={variants:4,gainMin:.14,gainMax:.21,maxLate:.20} as const;
export const SMG_CASE_FILES=[
 'audio/smg-case/01_brass_bounce.mp3',
 'audio/smg-case/02_brass_quick.mp3',
 'audio/smg-case/03_brass_tumble.mp3',
 'audio/smg-case/04_brass_light.mp3'
] as const;
export function smgCaseLandingDelay(p:SMGCase,gravity:number,length:number,kickTime:number){
 const a=gravity*p.scale,edge=length*p.scale;
 if(!(a>0))return .45;
 const y=(t:number)=>-p.bottom+p.kickY*(1-Math.exp(-t/kickTime))+p.vy*t+a*t*t;
 let lo=Math.max(.45,-p.vy/(2*a)),hi=Math.max(lo+1,2);
 while(y(hi)<edge)hi+=1;
 if(y(lo)>=edge)return lo;
 for(let i=0;i<22;i++){const m=(lo+hi)/2;if(y(m)>=edge)hi=m;else lo=m;}
 return hi;
}
export class CaseLandingQueue{
 private due:number[]=[];
 get pending(){return this.due.length;}
 add(time:number){this.due.push(time);}
 advance(now:number,play:()=>void){
  if(!this.due.length)return;
  const ready:number[]=[],future:number[]=[];
  for(const t of this.due){if(t>now)future.push(t);else if(now-t<=SMG_CASE_AUDIO.maxLate)ready.push(t);}
  this.due=future;ready.sort((a,b)=>a-b);for(const _ of ready)play();
 }
 clear(){this.due=[];}
}
