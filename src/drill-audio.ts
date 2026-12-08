export type DrillSound='drill-motor'|'drill-glass'|'drill-board'|'drill-bug'|'drill-shards'|'drill-fire';
export function drillSamples(rate:number,kind:DrillSound,random:()=>number=Math.random){
 if(kind==='drill-shards')return shardSamples(rate,random);
 if(kind==='drill-fire')return fireSamples(rate,random);
 const n=Math.ceil(rate*.4),out=new Float32Array(n);let low=0,previous=0;
 for(let j=0;j<n;j++){const t=j/rate,noise=random()*2-1;low+=(noise-low)*.13;const hi=noise-previous;previous=noise;
  const motor=Math.sin(2*Math.PI*340*t)*.23+Math.sin(2*Math.PI*680*t)*.13+Math.sin(2*Math.PI*1360*t)*.10;
  const v=kind==='drill-motor'?motor+low*.12:kind==='drill-glass'?(noise-low)*.23+Math.sin(2*Math.PI*2550*t)*.12:kind==='drill-board'?low*.38+hi*.09+Math.sin(2*Math.PI*185*t)*.12:low*.22+hi*.12;
  const edge=Math.min(1,j/(rate*.006),(n-1-j)/(rate*.006));out[j]=Math.tanh(v)*edge;
 }
 out[0]=out[n-1]=0;return out;
}

/** Brief clusters of brittle glass fractures and tiny ringing fragments. */
function shardSamples(rate:number,random:()=>number){
 const n=Math.ceil(rate*.125),out=new Float32Array(n);
 const cracks=Array.from({length:4},(_,i)=>({at:i*.019+random()*.009,amp:.36+random()*.40,hz:2100+random()*3200,phase:random()*Math.PI*2}));
 let prev=0;
 for(let i=0;i<n;i++){
  const t=i/rate,noise=random()*2-1,hi=(noise-prev)*.5;prev=noise;
  let v=0;
  for(const c of cracks){const age=t-c.at;if(age<0)continue;
   const attack=Math.min(1,age*3200);
   v+=c.amp*attack*(hi*Math.exp(-age*230)*.88+Math.sin(age*Math.PI*2*c.hz+c.phase)*Math.exp(-age*105)*.38);
  }
  out[i]=Math.tanh(v)*Math.min(1,i/(rate*.001),(n-1-i)/(rate*.005));
 }
 out[0]=out[n-1]=0;return out;
}
/** Reference-inspired combustion: very low turbulent body, isolated dry snaps.
 * No broadband noise bed; all bright energy comes from short, irregular crackles. */
function fireSamples(rate:number,random:()=>number){
 const n=Math.ceil(rate*6.4),out=new Float32Array(n);
 // Band-limited random pressure, not a pitched hum or a broad rushing hiss.
 const band=(hz:number,q:number)=>{
  const w=2*Math.PI*hz/rate,alpha=Math.sin(w)/(2*q),a0=1+alpha,b=alpha/a0,a1=-2*Math.cos(w)/a0,a2=(1-alpha)/a0;
  let x1=0,x2=0,y1=0,y2=0;
  return (x:number)=>{const y=b*(x-x2)-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;return y;};
 };
 const low=band(91,1.15),upper=band(166,1.1);
 const smooth=1-Math.exp(-2*Math.PI*2.2/rate);
 let drift=0,soft=0,bodyLow=0;
 const cutoff=1-Math.exp(-2*Math.PI*240/rate);
 for(let i=0;i<n;i++){
  drift+=(random()*2-1-drift)*smooth;
  const noise=random()*2-1;
  soft+=(low(noise)*.46+upper(noise)*.16-soft)*cutoff;
  bodyLow+=(soft-bodyLow)*cutoff;out[i]=bodyLow*(1+drift*2);
 }
 // Reference has about 10 distinct snaps/second, most small, a few sharp.
 for(let time=.018;time<6.37;time+=.035+random()*.135){
  const strong=random()<.16,amp=strong?.46+random()*.44:.09+random()*.23;
  const life=strong?.012+random()*.014:.004+random()*.010;
  const at=Math.floor(time*rate),hz=3300+random()*1600;
  const crack=band(hz,.85),body=band(550+random()*380,.75);
  for(let k=0;k<life*rate&&at+k<n;k++){
   const noise=random()*2-1,t=k/rate,attack=Math.min(1,k/2);
   const env=attack*Math.exp(-t*(strong?390:580));
   out[at+k]+=amp*env*(crack(noise)*.90+body(noise)*.18);
  }
 }
 for(let i=0;i<n;i++){
  const edge=Math.min(1,i/(rate*.025),(n-1-i)/(rate*.025));
  out[i]=Math.tanh(out[i]*1.65)*edge;
 }
 out[0]=out[n-1]=0;return out;
}
export function drillGlassBurst(material:number,emitted:number,t:number,next:number){
 return (material===1||material===2)&&emitted>0&&t>=next;
}
export function drillFireVolume(fires:number,particles:number){
 if(particles<=0)return 0;
 return Math.min(.62,.48*Math.min(1,particles/32)*Math.min(1.3,Math.max(.75,Math.sqrt(fires))));
}
