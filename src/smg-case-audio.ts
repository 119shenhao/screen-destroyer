// Cosmetic SMG shell landing cue; no damage or visual changes.
import type {SMGCase} from './smg.ts';
export const SMG_CASE_AUDIO={variants:6,gainMin:.14,gainMax:.21,maxLate:.20} as const;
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
// Original metallic tap, damped inharmonic ringing and occasional softer bounces.
export function caseLandingSamples(rate:number,random:()=>number=Math.random){
 const out=new Float32Array(Math.ceil(rate*.19)),pitch=.86+random()*.28;
 const contacts=[{at:0,gain:1}];
 if(random()<.76)contacts.push({at:.027+random()*.026,gain:.23+random()*.21});
 if(contacts.length>1&&random()<.32)contacts.push({at:.076+random()*.024,gain:.12});
 const modes=[{f:1520,g:.20,d:65},{f:2670,g:.32,d:43},{f:3890,g:.27,d:58},{f:5370,g:.11,d:92}];
 let prev=0;
 for(let j=0;j<out.length;j++){
  const t=j/rate,n=random()*2-1,edge=n-prev;prev=n;let v=0;
  for(const c of contacts){const age=t-c.at;if(age<0)continue;
   let metal=0;for(const m of modes)metal+=Math.sin(2*Math.PI*m.f*pitch*age)*m.g*Math.exp(-age*m.d);
   v+=c.gain*Math.min(1,age/.0009)*(metal+edge*.12*Math.exp(-age*230));
  }
  out[j]=Math.tanh(v)*Math.min(1,(out.length-1-j)/(rate*.010));
 }
 out[0]=out[out.length-1]=0;return out;
}
