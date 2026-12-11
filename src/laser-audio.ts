import type {LaserContactLayer} from './laser-feedback.ts';
export type LaserSound='laser-beam'|'laser-glass'|'laser-lcd'|'laser-backlight'|'laser-board'|'laser-void';
export const LASER_CONTACT_SOUNDS:Record<LaserContactLayer,LaserSound>={1:'laser-glass',2:'laser-lcd',3:'laser-backlight',4:'laser-board',5:'laser-void'};
// Precomputed original game PCM. A soft edge suppresses loop discontinuities.
export function laserSamples(rate:number,kind:LaserSound,random:()=>number=Math.random){
 const n=Math.round(rate*1.6),out=new Float32Array(n);
 let low=0,previous=0,burst=0;
 for(let i=0;i<n;i++){
  const t=i/rate,noise=random()*2-1;low+=.085*(noise-low);const high=noise-previous;previous=noise;
  burst*=kind==='laser-board'?.992:.975;
  if(random()<(kind==='laser-board'?.003:kind==='laser-glass'?.0015:.0005))burst=.35+random()*.65;
  const sin=(hz:number)=>Math.sin(2*Math.PI*hz*t);
  let v=0;
  switch(kind){
   case 'laser-beam':v=.23*sin(265)+.085*sin(530+0)+.055*sin(1060)*(.65+.35*sin(7))+.026*low;break;
   case 'laser-glass':v=.11*high+.07*sin(3100)*(.6+.4*sin(47))+.28*burst*high;break;
   case 'laser-lcd':v=.16*noise+.13*sin(740)*(.4+.6*Math.abs(sin(36)))+.18*burst*noise;break;
   case 'laser-backlight':v=.35*low+.055*sin(145)+.07*noise;break;
   case 'laser-board':v=.22*low+.10*sin(115)+.36*burst*high+.065*noise;break;
   case 'laser-void':v=.07*low+.015*noise;break;
  }
  const edge=Math.min(1,i/(rate*.018),(n-1-i)/(rate*.018));out[i]=Math.max(-.9,Math.min(.9,v))*edge;
 }
 return out;
}
