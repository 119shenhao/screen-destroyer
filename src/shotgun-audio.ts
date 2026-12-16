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

export const SHOTGUN_CASE_AUDIO={variants:4,gainMin:.19,gainMax:.26} as const;
export const SHOTGUN_CASE_FILES=[
 'audio/shotgun-case/01_modern_shell_original.mp3',
 'audio/shotgun-case/02_modern_shell_quick.mp3',
 'audio/shotgun-case/03_modern_shell_heavy.mp3',
 'audio/shotgun-case/04_modern_shell_light.mp3'
] as const;
