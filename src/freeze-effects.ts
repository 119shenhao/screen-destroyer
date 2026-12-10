// Cosmetic cold vapor and surface frost; no additional simulation cells.
export const MIST_WIDTH=160,MIST_HEIGHT=64,MIST_HZ=30,FROST_RADIUS=14,FROST_VARIANTS=8;
const TAU=Math.PI*2;
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(v:number)=>{v=clamp(v);return v*v*(3-2*v);};
function random(seed:number){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
const N=64,table=new Float32Array(N*N),rand=random(71109);
for(let i=0;i<table.length;i++)table[i]=rand();
export function coldMistNoise(){return table;}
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
 private canvas?:HTMLCanvasElement;private ctx?:CanvasRenderingContext2D;private frame?:ImageData;
 private last=-Infinity;private length=0;
 draw(c:CanvasRenderingContext2D,x:number,y:number,X:number,Y:number,t:number){
  const dx=X-x,dy=Y-y,d=Math.hypot(dx,dy);if(d<1)return;
  if(!this.canvas){this.canvas=document.createElement('canvas');this.canvas.width=MIST_WIDTH;this.canvas.height=MIST_HEIGHT;this.ctx=this.canvas.getContext('2d')??undefined;this.frame=this.ctx?.createImageData(MIST_WIDTH,MIST_HEIGHT);}
  if(!this.ctx||!this.frame)return;
  if(t<this.last||t-this.last>=1/MIST_HZ||Math.abs(d-this.length)>24){renderColdMist(this.frame.data,t,d);this.ctx.putImageData(this.frame,0,0);this.last=t;this.length=d;}
  const half=clamp(13+d*.065,16,35);
  c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));c.imageSmoothingEnabled=true;
  c.drawImage(this.canvas,0,-half,d+Math.min(9,d*.05),half*2);
  this.drawFlecks(c,d,half,t);c.restore();
 }
 drawFlecks(c:CanvasRenderingContext2D,d:number,half:number,t:number){
  c.fillStyle='#f4fcff';
  for(let i=0;i<12;i++){
   const u=(t*(1.65+(i%4)*.23)+i*.61803398875)%1;
   const v=Math.sin(i*12.9898)*half*(.12+.72*u)+Math.sin(t*8+i)*2*u;
   c.globalAlpha=.55*smooth(u/.08)*(1-smooth((u-.72)/.28));
   const r=.45+(i%3)*.24,px=u*d;
   c.beginPath();c.moveTo(px+r*1.8,v);c.lineTo(px-r,v-r*.8);c.lineTo(px-r*.6,v+r);c.closePath();c.fill();
  }
 }
 reset(){this.last=-Infinity;this.length=0;}
}
export const FREEZE_CONTACT_RADIUS=30;
// The cap also falls with distance, so holding forever cannot flatten the gradient.
export function frostWeight(distance:number){return 1-smooth((distance-3)/(FREEZE_CONTACT_RADIUS-3));}
export function frostLevel(ice:number){return ice>0?Math.min(8,Math.ceil(ice*8)):0;}
type FrostCell={x:number;y:number;ice:number;seed:number};
const SIZE=80;
export function frostTexture(variant:number,crystals:boolean){
 const cv=document.createElement('canvas');cv.width=cv.height=SIZE;
 const c=cv.getContext('2d');if(!c)return cv;
 const rand=random(991+variant*1021);
 if(!crystals){
  const im=c.createImageData(SIZE,SIZE);
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
   const i=(y*SIZE+x)*4,dx=(x+ .5-SIZE/2)/(SIZE/2),dy=(y+.5-SIZE/2)/(SIZE/2),r=Math.hypot(dx,dy);
   const n=noise(x*.09+variant*7,y*.09+variant*11),fine=noise(x*.47+variant*5,y*.47);
   const edge=smooth((1-r)/.40);
   const coverage=edge*clamp((1-r*.55)*(.49+n*.51)+(fine-.5)*.27);
   im.data[i]=202+fine*39;im.data[i+1]=228+fine*23;im.data[i+2]=242+fine*13;im.data[i+3]=Math.round(coverage*205);
  }
  c.putImageData(im,0,0);
 }else{
  // Small dendritic fern-like growths with asymmetric side branches, not snowflake icons.
  c.lineCap='round';c.lineJoin='round';
  for(let j=0;j<11;j++){
   const a=rand()*TAU,r=rand()*24,x=SIZE/2+Math.cos(a)*r,y=SIZE/2+Math.sin(a)*r;
   const dir=rand()*TAU,len=7+rand()*15;
   const ux=Math.cos(dir),uy=Math.sin(dir);
   c.strokeStyle='rgba(249,253,255,'+(.42+rand()*.42)+')';c.lineWidth=.75+rand()*.65;
   c.beginPath();c.moveTo(x,y);c.lineTo(x+ux*len,y+uy*len);c.stroke();
   for(let k=1;k<=4;k++){
    const f=k/5,px=x+ux*len*f,py=y+uy*len*f;
    for(const sign of [-1,1]){
     if(rand()<.17)continue;
     const ang=dir+sign*(.65+rand()*.45),bl=len*(.22+rand()*.20)*(1-f*.65);
     const bx=px+Math.cos(ang)*bl,by=py+Math.sin(ang)*bl;
     c.lineWidth=.55+rand()*.38;c.beginPath();c.moveTo(px,py);c.lineTo(bx,by);c.stroke();
     if(bl>3){c.lineWidth=.55;c.beginPath();c.moveTo((px+bx)/2,(py+by)/2);c.lineTo((px+bx)/2+ux*bl*.35,(py+by)/2+uy*bl*.35);c.stroke();}
    }
   }
  }
  // Fade both the texture and fine crystals smoothly at the cell edge.
  const mask=c.createRadialGradient(40,40,14,40,40,40);mask.addColorStop(0,'#fff');mask.addColorStop(1,'rgba(255,255,255,0)');
  c.globalCompositeOperation='destination-in';c.fillStyle=mask;c.fillRect(0,0,SIZE,SIZE);
 }
 return cv;
}
export class FrostSurface{
 private cache=new Map<number,HTMLCanvasElement>();
 private texture(v:number,crystals:boolean){const key=v+(crystals?FROST_VARIANTS:0);let cv=this.cache.get(key);if(!cv){cv=frostTexture(v,crystals);this.cache.set(key,cv);}return cv;}
 // Paint the same fine frost texture on the actual insect silhouette in local coordinates.
 drawCoat(c:CanvasRenderingContext2D,cold:number,seed:number,parts:ReadonlyArray<readonly [number,number,number,number]>){
  const level=frostLevel(cold);if(!level)return;
  c.save();c.globalAlpha=1;c.beginPath();
  for(const [x,y,rx,ry] of parts){c.moveTo(x+rx,y);c.ellipse(x,y,rx,ry,0,0,TAU);}
  c.clip();
  const v=Math.abs(Math.floor(seed))%FROST_VARIANTS;
  c.globalAlpha=.68*Math.pow(cold,1.15);c.drawImage(this.texture(v,false),-19,-11,39,22);
  c.globalAlpha=.80*smooth((cold-.16)/.70);c.drawImage(this.texture(v,true),-19,-12,30,24);c.drawImage(this.texture((v+3)%FROST_VARIANTS,true),1,-10,21,20);
  c.restore();
 }
 draw(c:CanvasRenderingContext2D,cells:FrostCell[]){
  c.save();c.globalCompositeOperation='source-over';
  // Two passes ensure the overlapping haze cannot wash out previously drawn crystals.
  for(const b of cells){const level=frostLevel(b.ice);if(!level)continue;const v=Math.floor(b.seed*7)%FROST_VARIANTS,r=FROST_RADIUS;c.globalAlpha=.79*Math.pow(level/8,1.65);c.drawImage(this.texture(v,false),b.x-r,b.y-r,2*r,2*r);}
  for(const b of cells){const level=frostLevel(b.ice);if(level<3)continue;const v=Math.floor(b.seed*7)%FROST_VARIANTS,r=FROST_RADIUS;c.globalAlpha=.85*Math.pow((level-2)/6,1.35);c.drawImage(this.texture(v,true),b.x-r,b.y-r,2*r,2*r);}
  c.restore();
 }
}
export function brokenFrostPaths(x:number,y:number,seed:number){
 const rand=random(Math.floor(seed*136781)),n=3+Math.floor(rand()*3),paths:{points:[number,number][];width:number}[]=[];
 for(let i=0;i<n;i++){
  let a=rand()*TAU;const r=5+rand()*8;
  const points:[number,number][]=[[x+Math.cos(a)*2,y+Math.sin(a)*2]];
  for(let j=1;j<=3;j++){a+=(rand()-.5)*.9;points.push([x+Math.cos(a)*r*j/3,y+Math.sin(a)*r*j/3]);}
  paths.push({points,width:.55+rand()*.4});
 }
 return paths;
}
export function paintBrokenFrost(c:CanvasRenderingContext2D,x:number,y:number,seed:number){
 c.save();c.lineJoin='round';c.lineCap='round';
 for(const p of brokenFrostPaths(x,y,seed)){c.beginPath();c.moveTo(...p.points[0]);for(let i=1;i<p.points.length;i++)c.lineTo(...p.points[i]);c.strokeStyle='rgba(222,244,252,.65)';c.lineWidth=p.width;c.stroke();}
 c.restore();
}
