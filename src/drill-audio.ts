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
/** Dry combustion: a quiet air bed under irregular, sharply decaying resin-like snaps.
 * Render once at load; no watery modulation, resonant tones or per-frame synthesis. */
function fireSamples(rate:number,random:()=>number){
 const n=Math.ceil(rate*6.4),out=new Float32Array(n);
 let bass=0,mid=0;
 for(let i=0;i<n;i++){
  const noise=random()*2-1;bass+=(noise-bass)*.024;mid+=(noise-mid)*.18;
  out[i]=bass*.13+(mid-bass)*.065;
 }
 // Sparse uneven clusters with gaps. A few stronger dry pops punctuate finer sizzling.
 for(let time=.025;time<6.35;time+=.055+random()*.24){
  const count=1+Math.floor(random()*5);
  for(let j=0;j<count;j++){
   const at=Math.floor((time+j*(.009+random()*.014))*rate);
   const strong=random()<.22,amp=strong?.42+random()*.43:.09+random()*.27;
   const life=strong?.020+random()*.021:.007+random()*.011;
   const decay=strong?155+random()*100:340+random()*200;
   let lo=0,body=0;
   for(let k=0;k<life*rate&&at+k<n;k++){
    const noise=random()*2-1;lo+=(noise-lo)*.10;body+=(noise-body)*.40;
    const t=k/rate,attack=Math.min(1,t*rate/2),env=attack*Math.exp(-t*decay);
    out[at+k]+=amp*env*((noise-body)*.77+(body-lo)*.55+lo*(strong?.63:.22));
   }
  }
 }
 for(let i=0;i<n;i++)out[i]=Math.tanh(out[i]*1.9)*Math.min(1,i/(rate*.015),(n-1-i)/(rate*.015));
 out[0]=out[n-1]=0;return out;
}
export function drillGlassBurst(material:number,emitted:number,t:number,next:number){
 return (material===1||material===2)&&emitted>0&&t>=next;
}
export function drillFireVolume(fires:number,particles:number){
 if(particles<=0)return 0;
 return Math.min(.62,.48*Math.min(1,particles/32)*Math.min(1.3,Math.max(.75,Math.sqrt(fires))));
}
