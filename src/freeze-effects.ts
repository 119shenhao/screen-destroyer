import {GPUVector} from './gpu-vector.ts';
// Cosmetic cold vapor and surface frost; no additional simulation cells.
export const MIST_WIDTH=160,MIST_HEIGHT=64,MIST_HZ=30,FROST_RADIUS=14,FROST_VARIANTS=8;
const TAU=Math.PI*2;
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(v:number)=>{v=clamp(v);return v*v*(3-2*v);};
function random(seed:number){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
const N=64,table=new Float32Array(N*N),rand=random(71109);
for(let i=0;i<table.length;i++)table[i]=rand();
function noise(x:number,y:number){
 const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy);
 const a=table[(ix&63)+(iy&63)*N],b=table[((ix+1)&63)+(iy&63)*N],c=table[(ix&63)+((iy+1)&63)*N],d=table[((ix+1)&63)+((iy+1)&63)*N];
 return (a+(b-a)*fx)*(1-fy)+(c+(d-c)*fx)*fy;
}
export function renderColdMist(pixels:Uint8ClampedArray,time:number,length:number){
 const span=clamp(length,12,1000);
 for(let x=0;x<MIST_WIDTH;x++){
  const u=x/(MIST_WIDTH-1),flow=u*span*.035-time*18;
  const end=1-smooth((u-.86)/.14),on=smooth(u/.018)*end;
  const center=(noise(flow*.65,13.4)-.5)*(.05+.28*u);
  const radius=(.09+.84*Math.pow(u,.8))*(.88+.24*noise(flow*.8,4.1));
  for(let y=0;y<MIST_HEIGHT;y++){
   const i=(y*MIST_WIDTH+x)*4,v=(y+.5)/MIST_HEIGHT*2-1,lateral=(v-center)/radius;
   if(Math.abs(lateral)>1.25||on<=0){pixels[i+3]=0;continue;}
   const broad=noise(flow+v*1.7,v*4.8+time*.8),fine=noise(flow*2.1,v*11.3-time*2);
   const envelope=smooth(1-Math.abs(lateral)/1.12);
   const density=envelope*(.34+.78*broad+.18*fine);
   const core=Math.exp(-lateral*lateral*5)*(.26+.27*(1-u));
   const alpha=clamp((density*.65+core)*on*(.93-.24*u),0,.87);
   const white=clamp(.42+.45*broad+.13*fine);
   pixels[i]=185+65*white;pixels[i+1]=218+34*white;pixels[i+2]=237+18*white;pixels[i+3]=Math.round(alpha*255);
  }
 }
}
export class ColdMist{
 draw(c:GPUVector,x:number,y:number,X:number,Y:number,t:number){
  const dx=X-x,dy=Y-y,d=Math.hypot(dx,dy);if(d<1)return;
  const half=clamp(13+d*.065,16,35);
  c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));
  c.effect(4,0,-half,d+Math.min(9,d*.05),half*2,0,t,d);
  // A handful of tiny fast-moving angular ice flecks, never large glowing beads.
  c.fillStyle='#f4fcff';
  for(let i=0;i<12;i++){
   const u=(t*(1.65+(i%4)*.23)+i*.61803398875)%1;
   const v=Math.sin(i*12.9898)*half*(.12+.72*u)+Math.sin(t*8+i)*2*u;
   c.globalAlpha=.55*smooth(u/.08)*(1-smooth((u-.72)/.28));
   const r=.45+(i%3)*.24,px=u*d;
   c.beginPath();c.moveTo(px+r*1.8,v);c.lineTo(px-r,v-r*.8);c.lineTo(px-r*.6,v+r);c.closePath();c.fill();
  }
  c.restore();
 }
 reset(){}
}
export const FREEZE_CONTACT_RADIUS=30;
// The cap also falls with distance, so holding forever cannot flatten the gradient.
export function frostWeight(distance:number){return 1-smooth((distance-3)/(FREEZE_CONTACT_RADIUS-3));}
export function frostLevel(ice:number){return ice>0?Math.min(8,Math.ceil(ice*8)):0;}
type FrostCell={x:number;y:number;ice:number;seed:number};
const SIZE=80;
type IceLine={x:number;y:number;X:number;Y:number;width:number;alpha:number};
const crystalCache=new Map<number,IceLine[]>();
function crystalLines(variant:number){
 let lines=crystalCache.get(variant);if(lines)return lines;
 lines=[];const rand=random(991+variant*1021);
 const add=(x:number,y:number,X:number,Y:number,width:number,alpha:number)=>{
  const r=Math.hypot((x+X)*.5-40,(y+Y)*.5-40);
  lines!.push({x,y,X,Y,width,alpha:alpha*clamp((40-r)/26)});
 };
 for(let j=0;j<11;j++){
  const a=rand()*TAU,r=rand()*24,x=SIZE/2+Math.cos(a)*r,y=SIZE/2+Math.sin(a)*r;
  const dir=rand()*TAU,len=7+rand()*15,ux=Math.cos(dir),uy=Math.sin(dir),alpha=.42+rand()*.42;
  add(x,y,x+ux*len,y+uy*len,.75+rand()*.65,alpha);
  for(let k=1;k<=4;k++){
   const f=k/5,px=x+ux*len*f,py=y+uy*len*f;
   for(const sign of [-1,1]){
    if(rand()<.17)continue;
    const ang=dir+sign*(.65+rand()*.45),bl=len*(.22+rand()*.20)*(1-f*.65),bx=px+Math.cos(ang)*bl,by=py+Math.sin(ang)*bl;
    add(px,py,bx,by,.55+rand()*.38,alpha);
    if(bl>3)add((px+bx)/2,(py+by)/2,(px+bx)/2+ux*bl*.35,(py+by)/2+uy*bl*.35,.55,alpha);
   }
  }
 }
 crystalCache.set(variant,lines);return lines;
}
function frostArt(c:GPUVector,v:number,crystals:boolean,x:number,y:number,w:number,h:number){
 if(!crystals){c.effect(5,x,y,w,h,v);return;}
 c.save();c.translate(x,y);c.scale(w/SIZE,h/SIZE);c.lineCap='round';c.lineJoin='round';
 for(const l of crystalLines(v)){if(l.alpha<=0)continue;c.strokeStyle='rgba(249,253,255,'+l.alpha+')';c.lineWidth=l.width;c.beginPath();c.moveTo(l.x,l.y);c.lineTo(l.X,l.Y);c.stroke();}
 c.restore();
}
export class FrostSurface{
 // Paint the same fine frost texture on the actual insect silhouette in local coordinates.
 drawCoat(c:GPUVector,cold:number,seed:number,parts:ReadonlyArray<readonly [number,number,number,number]>){
  const level=frostLevel(cold);if(!level)return;
  c.save();c.globalAlpha=1;c.beginPath();
  for(const [x,y,rx,ry] of parts){c.moveTo(x+rx,y);c.ellipse(x,y,rx,ry,0,0,TAU);}
  c.clip();
  const v=Math.abs(Math.floor(seed))%FROST_VARIANTS;
  c.globalAlpha=.68*Math.pow(cold,1.15);frostArt(c,v,false,-19,-11,39,22);
  c.globalAlpha=.80*smooth((cold-.16)/.70);frostArt(c,v,true,-19,-12,30,24);frostArt(c,(v+3)%FROST_VARIANTS,true,1,-10,21,20);
  c.restore();
 }
 draw(c:GPUVector,cells:FrostCell[]){
  c.save();
  // Two batched texture passes preserve the original haze/crystal order.
  const haze:import('./gpu-effect-atlas.ts').SpriteStamp[]=[],crystals:typeof haze=[];
  for(const b of cells){const level=frostLevel(b.ice);if(!level)continue;const v=Math.floor(b.seed*7)%FROST_VARIANTS,r=FROST_RADIUS;
   haze.push({key:'frost:'+v+':0',x:b.x-r,y:b.y-r,w:2*r,h:2*r,alpha:.79*Math.pow(level/8,1.65)});
   if(level>=3)crystals.push({key:'frost:'+v+':1',x:b.x-r,y:b.y-r,w:2*r,h:2*r,alpha:.85*Math.pow((level-2)/6,1.35)});
  }
  const bake=(key:string,size:number)=>{const [,v,k]=key.split(':');frostArt(c,Number(v),k==='1',0,0,size,size);};
  for(const batch of [haze,crystals])if(!c.stampSprites(batch,bake))for(const b of batch){const [,v,k]=b.key.split(':');c.globalAlpha=b.alpha;frostArt(c,Number(v),k==='1',b.x,b.y,b.w,b.h);}
  c.restore();
 }
}
export function paintBrokenFrost(c:GPUVector,x:number,y:number,seed:number){
 const rand=random(Math.floor(seed*136781)),n=3+Math.floor(rand()*3);
 c.save();c.lineJoin='round';c.lineCap='round';
 for(let i=0;i<n;i++){
  let a=rand()*TAU;const r=5+rand()*8;
  c.beginPath();c.moveTo(x+Math.cos(a)*2,y+Math.sin(a)*2);
  for(let j=1;j<=3;j++){a+=(rand()-.5)*.9;c.lineTo(x+Math.cos(a)*r*j/3,y+Math.sin(a)*r*j/3);}
  c.strokeStyle='rgba(222,244,252,.65)';c.lineWidth=.55+rand()*.4;c.stroke();
 }
 c.restore();
}
