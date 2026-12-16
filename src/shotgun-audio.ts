// Original arcade sound, with foreground discharge and a quieter delayed brittle layer.
// Samples are precomputed by the existing SoundBank, not synthesized on pointer events.
import {shotSamples,glassImpactSamples} from './smg.ts';
export function shotgunCue(glass:boolean){return glass?'shotgun-glass' as const:'shotgun-blast' as const;}
export function shotgunSamples(rate:number,random:()=>number=Math.random,glass=false){
 const dry=shotSamples(rate,random,false),fragments=glass?glassImpactSamples(rate,random):undefined;
 const out=new Float32Array(Math.ceil(rate*.36));
 let soft=0;
 const lag=1-Math.exp(-2*Math.PI*340/rate),pitch=68+random()*18,delay=Math.ceil(rate*.028);
 for(let i=0;i<out.length;i++){
  const t=i/rate,v=dry[i]??0;soft+=(v-soft)*lag;
  const attack=Math.min(1,t/.0015),tail=Math.min(1,(out.length-1-i)/(rate*.025));
  const body=(Math.sin(2*Math.PI*(pitch*t-17*t*t))*.50+soft*.8)*Math.exp(-t*15)*attack;
  const impact=fragments&&i>=delay?(fragments[i-delay]??0)*.30:0;
  out[i]=Math.tanh(v*1.3+body+impact)*tail;
 }
 return out;
}

export const SHOTGUN_CASE_AUDIO={variants:6,gainMin:.19,gainMax:.26} as const;
// Original arcade plastic/metal shell: a low, dry knock with a short metallic
// accent, optional lighter rebound, and occasional very quiet rolling ticks.
export function shotgunCaseLandingSamples(rate:number,random:()=>number=Math.random){
 const out=new Float32Array(Math.ceil(rate*.24)),pitch=.88+random()*.24;
 const contacts=[{at:0,gain:1}];
 if(random()<.72)contacts.push({at:.034+random()*.028,gain:.22+random()*.20});
 if(random()<.38){const start=.09+random()*.018;for(let i=0;i<3;i++)contacts.push({at:start+i*.021,gain:.085*(1-i*.23)});}
 const modes=[{f:470,g:.42,d:100},{f:970,g:.25,d:82},{f:1850,g:.21,d:105},{f:2960,g:.10,d:135}];
 let low=0,prev=0;
 const lp=1-Math.exp(-2*Math.PI*1250/rate);
 for(let j=0;j<out.length;j++){
  const t=j/rate,n=random()*2-1;low+=(n-low)*lp;const edge=low-prev;prev=low;let v=0;
  for(const c of contacts){const age=t-c.at;if(age<0)continue;
   let body=0;for(const m of modes)body+=Math.sin(2*Math.PI*m.f*pitch*age)*m.g*Math.exp(-age*m.d);
   v+=c.gain*Math.min(1,age/.0012)*(body+(low*.31+edge*.19)*Math.exp(-age*125));
  }
  out[j]=Math.tanh(v)*Math.min(1,(out.length-1-j)/(rate*.014));
 }
 out[0]=out[out.length-1]=0;return out;
}
