// Short original menu cues; all synthesis happens once during loading.
export type MenuCue='ui-tap'|'ui-hammer'|'ui-smg'|'ui-bugs'|'ui-new'|'ui-drill'|'ui-saw'|'ui-bomb'|'ui-tesla'|'ui-purchase-coins'|'ui-purchase-rubies';
export function menuCue(id:string):MenuCue{
 switch(id){case 'purchase-coins':return 'ui-purchase-coins';case 'purchase-rubies':return 'ui-purchase-rubies';case 'hammer':return 'ui-hammer';case 'smg':return 'ui-smg';case 'drill':return 'ui-drill';case 'saw':return 'ui-saw';case 'bomb':return 'ui-bomb';case 'tesla':return 'ui-tesla';case 'bugs':return 'ui-bugs';case 'repair':case 'restart-accept':return 'ui-new';default:return 'ui-tap';}
}
// Independent dialogs are outside the dock's existing bubble listener. Capture
// before an action can hide or disable its own button (e.g. a store purchase).
export function bindMenuButtonCue(root:HTMLElement,play:(id:string)=>void){
 root.addEventListener('click',e=>{
  const button=e.target instanceof Element?e.target.closest<HTMLButtonElement>('button'):null;
  if(button&&root.contains(button)&&!button.disabled)play(button.id);
 },{capture:true});
}
export function menuSamples(rate:number,kind:MenuCue,random:()=>number=Math.random){
 const duration=kind==='ui-purchase-coins'||kind==='ui-purchase-rubies'?.5:kind==='ui-new'?.18:kind==='ui-smg'?.105:kind==='ui-bugs'?.11:.075;
 const out=new Float32Array(Math.ceil(rate*duration));
 let low=0,previous=0;
 const phase=random()*Math.PI*2,variation=.95+random()*.1;
 for(let j=0;j<out.length;j++){
  const t=j/rate,n=random()*2-1;low+=(n-low)*.27;const edge=n-previous;previous=n;
  const tap=(n-low)*Math.exp(-t*175)*.28+Math.sin(2*Math.PI*920*variation*t)*Math.exp(-t*115)*.27;
  let v=tap;
  if(kind==='ui-purchase-coins'||kind==='ui-purchase-rubies'){
   const notes=kind==='ui-purchase-coins'?[660,830,1040,1320]:[880,1175,1568,1760];v=0;
   for(let i=0;i<notes.length;i++){const age=t-i*.085;if(age>=0){const f=notes[i];v+=(Math.sin(2*Math.PI*f*age)+.22*Math.sin(2*Math.PI*f*2.01*age))*Math.exp(-age*(kind==='ui-purchase-coins'?24:15))*Math.min(1,age/.006)*.33;}}
  }else if(kind==='ui-hammer'){
   v+=(low*.55+Math.sin(2*Math.PI*210*variation*t)*.36)*Math.exp(-t*63);
  }else if(kind==='ui-smg'){
   const age=t-.026;
   v+=(low*.26+Math.sin(2*Math.PI*530*variation*t)*.22)*Math.exp(-t*88);
   if(age>=0)v+=(edge*.23+Math.sin(2*Math.PI*1800*variation*age)*.32)*Math.exp(-age*95);
  }else if(kind==='ui-tesla'){
   v+=(edge*.23+Math.sin(2*Math.PI*(620*t+3300*t*t))*.35)*Math.exp(-t*49);
  }else if(kind==='ui-bomb'){
   v+=(low*.43+Math.sin(2*Math.PI*170*t)*.35)*Math.exp(-t*45);
  }else if(kind==='ui-saw'){
   v+=(low*.36+Math.sin(2*Math.PI*(155*t+1450*t*t))*.32)*Math.exp(-t*36);
  }else if(kind==='ui-drill'){
   v+=Math.sin(2*Math.PI*(280*t+2200*t*t))*Math.exp(-t*42)*.38;
  }else if(kind==='ui-bugs'){
   v+=Math.sin(2*Math.PI*(660*t+2100*t*t)+phase)*Math.exp(-t*54)*.23;
   const age=t-.029;if(age>=0)v+=(n-low)*Math.exp(-age*120)*.23;
  }else if(kind==='ui-new'){
   for(const [at,f] of [[0,520],[.039,710],[.078,940]]){
    const age=t-at;if(age>=0)v+=Math.sin(2*Math.PI*f*variation*age)*Math.exp(-age*49)*Math.min(1,age/.004)*.25;
   }
  }
  out[j]=Math.tanh(v)*Math.max(0,Math.min(1,t/.0015,(out.length-1-j)/(rate*.009)));
 }
 // Canonical silent endpoints: avoid IEEE-754 negative zero at the fade boundary.
 out[0]=0;out[out.length-1]=0;
 return out;
}
