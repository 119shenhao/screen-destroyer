import {GPUVector} from './gpu-vector.ts';
import type {AcidDrop} from './gpu-acid-drop.ts';
// Fictional corrosive liquid: bounded visual work, separate from thermal damage.
const TAU=Math.PI*2;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export const ACID_IMPACT_RADIUS=18,ACID_SUPPORT=22,ACID_DROPLETS=16,ACID_POOL_LIFE=3.5,ACID_SETTLE_TIME=.24,ACID_SPLASH_COUNT=12;
export function acidRunoffFade(life:number){const f=clamp(life/.95);return f*f*(3-2*f);}
export function acidSplashPose(i:number,age:number,seed:number){const rand=rng(Math.floor(seed)*173+i*7919),a=i*TAU/ACID_SPLASH_COUNT+(rand()-.5)*.65,speed=65+rand()*100,life=.24+rand()*.17;const t=Math.max(0,Math.min(age,life)),drag=(1-Math.exp(-5*t))/5;return {x:Math.cos(a)*speed*drag,y:Math.sin(a)*speed*drag+95*t*t,vx:Math.cos(a)*speed*Math.exp(-5*t),vy:Math.sin(a)*speed*Math.exp(-5*t)+190*t,size:1.25+rand()*1.9,alpha:age<0||age>=life?0:clamp((life-age)/.11)};}
export function acidWeight(d:number){const f=clamp(1-d/ACID_IMPACT_RADIUS);return f*f*(3-2*f);}
export function acidStage(v:number){return v>=.88?4:v>=.56?3:v>=.28?2:v>0?1:0;}
export function acidLevel(v:number){return v>0?Math.min(8,Math.ceil(v*8)):0;}
function rng(seed:number,skip=0){let n=(seed>>>0)||1,a=1664525,b=1013904223;while(skip>0){if(skip&1)n=(Math.imul(a,n)+b)>>>0;b=Math.imul(b,a+1)>>>0;a=Math.imul(a,a)>>>0;skip>>>=1;}return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
type AcidCell={x:number;y:number;acid:number;seed:number};
function outline(c:GPUVector,x:number,y:number,r:number,seed:number,stretch=1){
 const rand=rng(seed);const a0=rand()*TAU;
 for(let i=0;i<18;i++){const a=a0+i*TAU/18,d=r*(.77+rand()*.38),px=x+Math.cos(a)*d,py=y+Math.sin(a)*d*stretch;if(i===0)c.moveTo(px,py);else c.lineTo(px,py);}
 c.closePath();
}
type Pit={x:number;y:number;r:number;ry:number;a:number};
const pitsCache=new Map<number,Pit[]>();
function pits(variant:number,level:number){
 const key=level*8+variant;let out=pitsCache.get(key);if(out)return out;
 const v=level/8,rand=rng(1279+variant*577,96*96),r=28+v*8;
 out=[];for(let i=0;i<30;i++){const a=rand()*TAU,d=Math.sqrt(rand())*r*.78,x=48+Math.cos(a)*d,y=48+Math.sin(a)*d,rr=.7+rand()*(1+v*3);out.push({x,y,r:rr,ry:rr*(.55+rand()*.4),a});}
 pitsCache.set(key,out);return out;
}
function paintScar(c:GPUVector,variant:number,level:number,x:number,y:number,r:number){
 const v=level/8;c.effect(6,x-r,y-r,r*2,r*2,variant,0,v);
 // Reuse the original pit triangles at every identical severity and scale.
 c.cachedSolid('acid-pits:'+variant+':'+level+':'+r,x,y,()=>{
 c.save();c.translate(x-r,y-r);c.scale(r*2/96,r*2/96);
 for(const p of pits(variant,level)){c.beginPath();c.ellipse(p.x,p.y,p.r,p.ry,p.a,0,TAU);c.fillStyle='rgba(15,23,9,'+(.18+v*.62)+')';c.fill();
 if(level>=3){c.beginPath();c.arc(p.x,p.y,p.r,p.a,p.a+1.65);c.strokeStyle='rgba(207,204,112,'+(.16+v*.24)+')';c.lineWidth=.8;c.stroke();}}
 c.restore();});
}
function paintDropLegacy(c:GPUVector,x:number,y:number,w:number,h:number){
 c.save();c.translate(x,y);c.scale(w/40,h/48);
 c.beginPath();c.moveTo(20,2);c.bezierCurveTo(25,15,37,23,37,33);c.bezierCurveTo(37,49,3,49,3,33);c.bezierCurveTo(3,23,14,15,20,2);c.closePath();
 const g=c.createLinearGradient(3,0,37,0);g.addColorStop(0,'rgba(59,85,15,.9)');g.addColorStop(.28,'rgba(172,202,61,.9)');g.addColorStop(.50,'rgba(214,229,117,.85)');g.addColorStop(.74,'rgba(111,150,30,.94)');g.addColorStop(1,'rgba(42,65,14,.95)');c.fillStyle=g;c.fill();
 c.strokeStyle='rgba(225,239,155,.85)';c.lineWidth=1;c.beginPath();c.moveTo(12,19);c.quadraticCurveTo(7,27,9,34);c.stroke();c.restore();
}
function paintDrops(c:GPUVector,items:AcidDrop[]){if(c.acidDrops(items))return;for(const p of items){c.save();c.translate(p.x,p.y);c.rotate(p.angle);c.globalAlpha=p.alpha;paintDropLegacy(c,p.ox,p.oy,p.w,p.h);c.restore();}}
function paintDrop(c:GPUVector,x:number,y:number,w:number,h:number){paintDrops(c,[{x,y,w,h,angle:0,ox:0,oy:0,alpha:c.globalAlpha}]);}
export function acidJetProfile(u:number,t:number){
 const p=clamp(u);
 return {offset:Math.sin(p*15-t*22)*p*2.4+Math.sin(p*31-t*38)*p*1.2,width:3.8+3.6*p+Math.sin(p*20-t*20)*p*.8};
}
export class AcidEffects{
 drawScars(c:GPUVector,cells:AcidCell[]){
  const active=cells.filter(b=>b.acid>0);if(!active.length)return;
  c.save();c.globalAlpha=1;
  const stamps=active.map(b=>{const level=acidLevel(b.acid),v=Math.floor(b.seed*7)%6,r=13+level*.75;return {key:'acid:'+v+':'+level,x:b.x-r,y:b.y-r,w:r*2,h:r*2,alpha:1};});
  if(!c.stampSprites(stamps,(key,size)=>{const [,v,l]=key.split(':');paintScar(c,Number(v),Number(l),size/2,size/2,size/2);}))for(const b of active){const level=acidLevel(b.acid),v=Math.floor(b.seed*7)%6,r=13+level*.75;paintScar(c,v,level,b.x,b.y,r);}
  // Union the dark pits so nearby translucent stains cannot fill an existing hole.
  const pits=active.filter(b=>acidStage(b.acid)>=3),holes=pits.filter(b=>acidStage(b.acid)===4);
  function fill(list:AcidCell[],r:number,color:string){if(!list.length)return;c.beginPath();for(const b of list)outline(c,b.x,b.y,r,Math.floor(b.seed*19331),1.12);c.fillStyle=color;c.fill();}
  fill(pits,7.6,'#65702c');fill(pits,5.9,'#242f15');
  fill(holes,8.1,'#77783a');fill(holes,6.6,'#303621');fill(holes,5.3,'#070b08');
  c.restore();
 }
 drawJet(c:GPUVector,x:number,y:number,X:number,Y:number,t:number){
  const dx=X-x,dy=Y-y,d=Math.hypot(dx,dy);if(d<1)return;
  c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));c.lineJoin='round';c.lineCap='round';
  const profile=Array.from({length:25},(_,i)=>acidJetProfile(i/24,t));
  // One continuous fluid silhouette with darker rims and a narrow refractive highlight.
  c.beginPath();for(let i=0;i<profile.length;i++){const p=profile[i],px=d*i/24,py=p.offset-p.width*.5;if(!i)c.moveTo(px,py);else c.lineTo(px,py);}
  for(let i=profile.length-1;i>=0;i--){const p=profile[i];c.lineTo(d*i/24,p.offset+p.width*.5);}c.closePath();
  const g=c.createLinearGradient(0,-6,0,6);g.addColorStop(0,'rgba(64,98,17,.9)');g.addColorStop(.32,'rgba(184,218,74,.95)');g.addColorStop(.45,'rgba(230,243,155,.9)');g.addColorStop(.65,'rgba(139,184,41,.96)');g.addColorStop(1,'rgba(52,79,13,.94)');c.fillStyle=g;c.fill();
  c.strokeStyle='rgba(43,69,14,.65)';c.lineWidth=.65;c.stroke();
  c.beginPath();for(let i=0;i<profile.length;i++){const p=profile[i],px=d*i/24,py=p.offset-p.width*.17;if(i===0)c.moveTo(px,py);else c.lineTo(px,py);}c.strokeStyle='rgba(244,250,191,.65)';c.lineWidth=.8;c.stroke();
  // Bounded droplets near the turbulent outer stream; no particle allocation.
  const droplets:AcidDrop[]=[];
  for(let i=0;i<ACID_DROPLETS;i++){
   const u=(t*(1.8+(i%3)*.22)+i*.61803398875)%1;
   const side=i%2?1:-1,spread=side*(3+Math.abs(Math.sin(i*2.39996))*12)*u*u;
   const p=acidJetProfile(u,t),r=.9+(i%4)*.37;
   droplets.push({x:u*d,y:p.offset+spread,angle:-Math.PI/2+side*u*.24,alpha:.52+.42*u,ox:-r,oy:-r*2,w:r*2,h:r*4});
  }
  paintDrops(c,droplets);c.restore();
 }
 drawPool(c:GPUVector,x:number,y:number,fade:number,t:number,seed:number,atImpact=false){
  c.save();c.globalAlpha=fade;
  if(atImpact){
   c.beginPath();outline(c,x,y,13,Math.floor(seed),.85);c.fillStyle='rgba(112,153,28,.72)';c.fill();c.strokeStyle='rgba(219,238,138,.9)';c.lineWidth=.9;c.stroke();
  }else paintDrop(c,x-5.5,y-9,11,18);
  // Small rising bubbles with dark cavities and one-sided specular rims.
  const count=atImpact?6:2;
  for(let i=0;i<count;i++){const u=(t*(1.2+i*.11)+i*.618+seed*.017)%1,a=seed+i*2.39996,r=(.7+u*2.1)*(atImpact?1:.65),d=atImpact?3+i*1.4:2;
   const px=x+Math.cos(a)*d,py=y+Math.sin(a)*d-u*2;c.globalAlpha=fade*(1-u*.65);c.beginPath();c.arc(px,py,r,0,TAU);c.fillStyle='rgba(34,57,13,.65)';c.fill();c.beginPath();c.arc(px,py,r,Math.PI,Math.PI*1.8);c.strokeStyle='#edf6c1';c.lineWidth=.7;c.stroke();
  }
  c.restore();
 }
 drawSplash(c:GPUVector,x:number,y:number,age:number,seed:number){
  // An expanding, irregular thin liquid sheet breaks into distinct droplets.
  const u=clamp(age/.17);
  if(age<.20){const r=4+20*Math.pow(u,.60);c.save();c.globalAlpha=(1-u*.75)*.85;c.beginPath();outline(c,x,y,r,Math.floor(seed),.90);c.fillStyle='rgba(143,187,55,.43)';c.fill();c.strokeStyle='rgba(230,244,172,.90)';c.lineWidth=1.2;c.stroke();c.restore();}
  const droplets:AcidDrop[]=[];for(let i=0;i<ACID_SPLASH_COUNT;i++){const p=acidSplashPose(i,age,seed);if(p.alpha<=0)continue;droplets.push({x:x+p.x,y:y+p.y,angle:Math.atan2(p.vy,p.vx)-Math.PI/2,ox:-p.size*.65,oy:-p.size,w:p.size*1.3,h:p.size*2,alpha:p.alpha});}paintDrops(c,droplets);
 }
 drawRunoff(c:GPUVector,x:number,y:number,ox:number,oy:number,age:number,fade:number,t:number,seed:number){
  if(fade<=0)return;
  c.save();c.globalAlpha=fade;
  // Keep the original contact wet while the bulk starts moving down.
  const film=clamp(1-Math.max(0,age-.3)/1.05);
  if(film>0){c.save();c.globalAlpha=fade*film*.86;c.beginPath();outline(c,ox,oy,12+5*clamp(age/.16),Math.floor(seed),.91);c.fillStyle='rgba(126,163,42,.74)';c.fill();c.strokeStyle='rgba(226,239,157,.76)';c.lineWidth=.9;c.stroke();c.restore();}
  if(age>=ACID_SETTLE_TIME){
   const length=Math.min(28,Math.max(0,y-oy)),top=y-length,side=Math.sin(seed)*2,headX=x+side;
   c.lineCap='round';c.beginPath();c.moveTo(headX,top);c.quadraticCurveTo(x-side,top+length*.55,x,y);
   c.strokeStyle='rgba(62,90,22,.67)';c.lineWidth=5.5;c.stroke();c.strokeStyle='rgba(161,199,71,.76)';c.lineWidth=3.4;c.stroke();
   c.beginPath();c.moveTo(headX-.8,top+1);c.quadraticCurveTo(x-side-.8,top+length*.55,x-.8,y);c.strokeStyle='rgba(237,245,178,.75)';c.lineWidth=.75;c.stroke();
   paintDrop(c,x-4.4,y-6,8.8,13.5);
  }
  c.restore();
  if(age<.8)this.drawPool(c,ox,oy,fade*.36*(1-age/.8),t,seed,true);
 }
 drawDrop(c:GPUVector,x:number,y:number,size:number,vx:number,vy:number){
  paintDrops(c,[{x,y,angle:Math.atan2(vy,vx)-Math.PI/2,ox:-size*.65,oy:-size,w:size*1.3,h:size*2,alpha:c.globalAlpha}]);
 }
}
