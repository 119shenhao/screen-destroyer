import type {DeathCause} from './bug-death.ts';
// One gameplay policy for every current and future weapon. Unknown causes fail closed.
export const BROOD_CAUSES:ReadonlySet<DeathCause>=new Set(['hammer','gun','mechanical','blast']);
export const BROOD_WINDOW=.30,MAX_AUTO_BUGS=64;
export type BroodChild={band:0|1;angle:number;delay:number;speed:number;lift:number};
export function broodPlan(size:number,cause:DeathCause|undefined,random:()=>number=Math.random):BroodChild[]{
 if(!cause||!BROOD_CAUSES.has(cause)||size<37)return [];
 const large=size>=43,probability=large?.70:.40;
 if(random()>=probability)return [];
 const min=large?5:3,max=large?8:5,count=min+Math.min(max-min,Math.floor(random()*(max-min+1)));
 const origin=random()*Math.PI*2;
 return Array.from({length:count},(_,i)=>({
  band:random()<.60?0:1,
  angle:origin+2*Math.PI*i/count+(random()-.5)*.34,
  delay:.025+(BROOD_WINDOW-.025)*i/Math.max(1,count-1),
  speed:65+random()*55,lift:55+random()*35
 }));
}
