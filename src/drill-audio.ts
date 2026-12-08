export type DrillSound='drill-motor'|'drill-glass'|'drill-board'|'drill-bug';
export function drillSamples(rate:number,kind:DrillSound,random:()=>number=Math.random){
 const n=Math.ceil(rate*.4),out=new Float32Array(n);let low=0,previous=0;
 for(let j=0;j<n;j++){const t=j/rate,noise=random()*2-1;low+=(noise-low)*.13;const hi=noise-previous;previous=noise;
  const motor=Math.sin(2*Math.PI*340*t)*.23+Math.sin(2*Math.PI*680*t)*.13+Math.sin(2*Math.PI*1360*t)*.10;
  const v=kind==='drill-motor'?motor+low*.12:kind==='drill-glass'?(noise-low)*.23+Math.sin(2*Math.PI*2550*t)*.12:kind==='drill-board'?low*.38+hi*.09+Math.sin(2*Math.PI*185*t)*.12:low*.22+hi*.12;
  const edge=Math.min(1,j/(rate*.006),(n-1-j)/(rate*.006));out[j]=Math.tanh(v)*edge;
 }
 out[0]=out[n-1]=0;return out;
}
