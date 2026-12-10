// Cached original aerodynamic swing. A short turbulent gust builds toward
// the strike, with a moving band of air noise rather than a tonal whistle.
import {HAMMER_CONTACT_MS} from './hammer-motion.ts';
export function hammerWindSamples(rate:number,random:()=>number=Math.random){
 const duration=HAMMER_CONTACT_MS/1000+.014,out=new Float32Array(Math.ceil(rate*duration));let low=0,mid=0,body=0;
 const variation=.86+.28*random(),tau=2*Math.PI;
 for(let i=0;i<out.length;i++){
  const t=i/rate,u=t/duration,n=random()*2-1;
  const sweep=1-Math.exp(-tau*(270+1100*u)*variation/rate),slow=1-Math.exp(-tau*(100+220*u)/rate);
  mid+=(n-mid)*sweep;low+=(n-low)*slow;body+=(n-body)*.035;
  const envelope=Math.pow(Math.sin(Math.PI*Math.min(1,u)),1.35)*(.35+.85*u);
  out[i]=Math.tanh((mid-low)*2.15+body*.52)*envelope;
 }
 out[0]=0;out[out.length-1]=0;return out;
}
