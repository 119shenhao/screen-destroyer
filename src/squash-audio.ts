// Offline, randomized wet impact. No external audio file or network dependency.
export function squashSamples(rate:number,random:()=>number=Math.random):Float32Array{
 const duration=.24+random()*.065,out=new Float32Array(Math.ceil(rate*duration));
 const pitch=85+random()*48,wet=380+random()*220;
 const pops=Array.from({length:5},(_,i)=>({at:i===0?0:.012+i*.014+random()*.012,f:250+random()*1250,g:.12+random()*.18}));
 let low=0,mid=0,prev=0,phase=0;
 for(let i=0;i<out.length;i++){
  const t=i/rate,n=random()*2-1;
  low+=Math.min(1,2*Math.PI*280/rate)*(n-low);mid+=Math.min(1,2*Math.PI*2600/rate)*(n-mid);
  phase+=2*Math.PI*(wet*Math.exp(-t*13)+65)/rate;
  const thud=Math.sin(2*Math.PI*(pitch*t-70*t*t))*Math.exp(-t*40)*.5;
  const snap=(n-prev)*Math.exp(-t*115)*.28;prev=n;
  const squish=(mid-low)*(.65+.35*Math.sin(phase))*Math.exp(-t*19)*.95+low*Math.exp(-t*14)*.55;
  let crackle=0;for(const p of pops){const age=t-p.at;if(age>=0)crackle+=p.g*Math.exp(-age*105)*(Math.sin(2*Math.PI*(p.f*age-400*age*age))*.55+n*.45);}
  const edge=Math.min(1,i/(rate*.0015),(out.length-1-i)/(rate*.018));
  out[i]=Math.tanh((thud+snap+squish+crackle)*1.15)*Math.max(0,edge);
 }
 return out;
}
export function playSquash(ctx:AudioContext,strength=1){
 const samples=squashSamples(ctx.sampleRate),buffer=ctx.createBuffer(1,samples.length,ctx.sampleRate);
 buffer.getChannelData(0).set(samples);
 const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffer;gain.gain.value=.40+.43*Math.max(0,Math.min(1,strength));source.connect(gain).connect(ctx.destination);source.start();
}
