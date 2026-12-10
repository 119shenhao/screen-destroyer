// Cosmetic, directional fire texture. Independent of impact combustion and damage.
// Fixed-size CPU raster; no per-frame gradients, canvas readbacks or growing particle lists.
export const JET_WIDTH=176,JET_HEIGHT=64,JET_HZ=30;
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(v:number)=>{v=clamp(v);return v*v*(3-2*v);};
const N=64,noise=new Float32Array(N*N);
let seed=17431;
for(let i=0;i<noise.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;noise[i]=seed/4294967296;}
export function flameJetNoise(){return noise;}
function sample(x:number,y:number){
 const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy);
 const a=(ix&63)+(iy&63)*N,b=((ix+1)&63)+(iy&63)*N,c=(ix&63)+((iy+1)&63)*N,d=((ix+1)&63)+((iy+1)&63)*N;
 return (noise[a]+(noise[b]-noise[a])*fx)*(1-fy)+(noise[c]+(noise[d]-noise[c])*fx)*fy;
}
const colors=[[91,16,4],[191,40,5],[249,89,9],[255,157,37],[255,218,113],[255,247,213]];
// Texture coordinates point away from the muzzle. Advect noise downstream, with
// a tight luminous root, asymmetric rolling folds, and fragmented cooler edges.
export function renderFlameJet(pixels:Uint8ClampedArray,time:number,length:number){
 const span=clamp(length,12,1000),width=JET_WIDTH,height=JET_HEIGHT;
 for(let x=0;x<width;x++){
  const u=x/(width-1),distance=u*span,flow=distance*.044-time*19;
  const taper=smooth((1-u)/.19);
  const center=(sample(flow*.72,11.3)-.5)*(.06+.28*u)+(sample(flow*1.15,32.7)-.5)*.12*u;
  const radius=(.12+.68*Math.pow(u,.64))*(.78+.38*sample(flow*.83,5.2))*(.48+.52*taper);
  const axial=smooth(u/.022)*(1-smooth((u-.87)/.13));
  for(let y=0;y<height;y++){
   const i=(y*width+x)*4,v=(y+.5)/height*2-1;
   const lateral=(v-center)/radius;
   if(Math.abs(lateral)>1.42||axial<=0){pixels[i+3]=0;continue;}
   const n=sample(flow+v*2.8,v*5.2+time*2.2);
   const fine=sample(flow*2.6+v*4.8,v*13.1-time*4);
   const fold=sample(flow*1.4-v*2.3,v*8.4+6.1);
   const density=1-Math.abs(lateral)+(.7*n+.3*fine-.5)*(.36+.8*u);
   const broken=smooth((density-.025)/.44);
   const alpha=broken*axial*(.97-.20*u)*(.78+.22*fold);
   if(alpha<.004){pixels[i+3]=0;continue;}
   const heat=clamp(.24+.55*(1-Math.min(1,Math.abs(lateral)))+.17*(1-u)+(n-.5)*.43+(fine-.5)*.17-(1-fold)*.12);
   const h=heat*(colors.length-1),lo=Math.floor(h),hi=Math.min(lo+1,colors.length-1),f=h-lo;
   for(let k=0;k<3;k++)pixels[i+k]=colors[lo][k]+(colors[hi][k]-colors[lo][k])*f;
   pixels[i+3]=Math.round(alpha*255);
  }
 }
}
export class FlameJet{
 private canvas?:HTMLCanvasElement;
 private ctx?:CanvasRenderingContext2D;
 private frame?:ImageData;
 private last=-Infinity;
 private length=0;
 draw(c:CanvasRenderingContext2D,x:number,y:number,targetX:number,targetY:number,t:number){
  const dx=targetX-x,dy=targetY-y,d=Math.hypot(dx,dy);
  if(d<1)return;
  if(!this.canvas){
   this.canvas=document.createElement('canvas');this.canvas.width=JET_WIDTH;this.canvas.height=JET_HEIGHT;
   this.ctx=this.canvas.getContext('2d')??undefined;
   this.frame=this.ctx?.createImageData(JET_WIDTH,JET_HEIGHT);
  }
  if(!this.ctx||!this.frame)return;
  if(t<this.last||t-this.last>=1/JET_HZ||Math.abs(d-this.length)>24){
   renderFlameJet(this.frame.data,t,d);
   this.ctx.putImageData(this.frame,0,0);this.last=t;this.length=d;
  }
  const halfWidth=clamp(13+d*.085,16,38);
  c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));c.imageSmoothingEnabled=true;
  c.drawImage(this.canvas,0,-halfWidth,d+Math.min(10,d*.06),halfWidth*2);
  c.restore();
 }
 reset(){this.last=-Infinity;this.length=0;}
}
