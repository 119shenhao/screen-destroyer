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
/** Local irregular combustion: filtered air noise and short crackles, no motor tone. */
function fireSamples(rate:number,random:()=>number){
 const n=Math.ceil(rate*3.2),out=new Float32Array(n),fast=Math.exp(-170/rate),slowDecay=Math.exp(-68/rate);
 let slow=0,mid=0,last=0,crackle=0,pop=0,flutter=.7;
 for(let i=0;i<n;i++){
  const noise=random()*2-1;
  slow+=(noise-slow)*.035;mid+=(noise-mid)*.21;
  const high=(noise-last)*.5;last=noise;
  flutter+=(.5+random()*.7-flutter)*.004;
  if(random()<36/rate)crackle=Math.max(crackle,.12+random()*.55);
  if(random()<8/rate)pop=Math.max(pop,.12+random()*.34);
  const v=(slow*.43+(mid-slow)*.38+high*.055)*flutter
    +crackle*(high*.85+mid*.23)+pop*(mid*.65+slow*.35);
  crackle*=fast;pop*=slowDecay;
  const edge=Math.min(1,i/(rate*.012),(n-1-i)/(rate*.012));
  out[i]=Math.tanh(v*1.45)*edge;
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
