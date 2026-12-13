// Original, short, aperiodic material cues; synthesized only during loading.
export type GrowthSound='growth-strain'|'growth-crack'|'growth-break';
export function growthSamples(rate:number,kind:GrowthSound,random:()=>number=Math.random){
 const strain=kind==='growth-strain',final=kind==='growth-break';
 const duration=strain?.085:final?.19:.145;
 const out=new Float32Array(Math.ceil(rate*duration));
 const snaps=strain?[]:Array.from({length:final?6:4},(_,i)=>({
  at:i===0?0:.018+(i-1)*.019+random()*.013,
  amp:i===0?(final?.86:.70):(.11+random()*.24)*(final?1.15:1),
  hz:1900+random()*3500,decay:110+random()*125,phase:random()*Math.PI*2
 }));
 let low=0,previous=0;
 for(let i=0;i<out.length;i++){
  const t=i/rate,n=random()*2-1;low+=(n-low)*.16;
  const high=(n-previous)*.5;previous=n;
  // Dry, unpitched pressure and rough contact, with a short natural envelope.
  const squeeze=Math.sin(Math.PI*Math.min(1,t/(strain?duration:.035)))**2;
  let v=(low*.52+high*.17)*squeeze*(strain?1:.46);
  for(const s of snaps){
   const a=t-s.at;if(a<0)continue;
   const attack=Math.min(1,a/.0007);
   v+=s.amp*attack*(high*Math.exp(-a*s.decay)*.95+
      Math.sin(a*Math.PI*2*s.hz+s.phase)*Math.exp(-a*155)*.32);
  }
  out[i]=Math.tanh(v*1.5)*Math.min(1,i/(rate*.001),(out.length-1-i)/(rate*.006));
 }
 out[0]=out[out.length-1]=0;
 return out;
}
