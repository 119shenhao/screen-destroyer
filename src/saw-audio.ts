export type SawSound='saw-motor'|'saw-glass'|'saw-display'|'saw-board';
export function sawSamples(rate:number,kind:SawSound,random:()=>number=Math.random){
 const n=Math.ceil(rate*.8),out=new Float32Array(n);let low=0,mid=0,prev=0;
 for(let i=0;i<n;i++){
  const t=i/rate,noise=random()*2-1;low+=(noise-low)*.085;mid+=(noise-mid)*.37;
  const edge=(noise-prev)*.5;prev=noise;
  const teeth=(.5+.5*Math.cos(2*Math.PI*125*t))**4;
  const motor=Math.sin(2*Math.PI*185*t)*.21+Math.sin(2*Math.PI*370*t)*.13+Math.sin(2*Math.PI*555*t)*.055;
  const v=kind==='saw-motor'?motor+(mid-low)*(.15+.55*teeth)+low*.26:
   kind==='saw-glass'?edge*.24+(mid-low)*teeth*.35:
   kind==='saw-display'?low*.40+(mid-low)*(.25+.25*teeth):
   low*.55+(mid-low)*.37+edge*teeth*.20;
  out[i]=Math.tanh(v)*Math.min(1,i/(rate*.008),(n-1-i)/(rate*.008));
 }
 out[0]=out[n-1]=0;return out;
}
