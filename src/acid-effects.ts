// Fictional corrosive liquid: bounded visual work, separate from thermal damage.
const TAU=Math.PI*2;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export const ACID_IMPACT_RADIUS=18,ACID_SUPPORT=22,ACID_DROPLETS=16,ACID_POOL_LIFE=3.5,ACID_SETTLE_TIME=.24,ACID_SPLASH_COUNT=12;
export function acidRunoffFade(life:number){const f=clamp(life/.95);return f*f*(3-2*f);}
export function acidSplashPose(i:number,age:number,seed:number){const rand=rng(Math.floor(seed)*173+i*7919),a=i*TAU/ACID_SPLASH_COUNT+(rand()-.5)*.65,speed=65+rand()*100,life=.24+rand()*.17;const t=Math.max(0,Math.min(age,life)),drag=(1-Math.exp(-5*t))/5;return {x:Math.cos(a)*speed*drag,y:Math.sin(a)*speed*drag+95*t*t,vx:Math.cos(a)*speed*Math.exp(-5*t),vy:Math.sin(a)*speed*Math.exp(-5*t)+190*t,size:1.25+rand()*1.9,alpha:age<0||age>=life?0:clamp((life-age)/.11)};}
export function acidWeight(d:number){const f=clamp(1-d/ACID_IMPACT_RADIUS);return f*f*(3-2*f);}
export function acidStage(v:number){return v>=.88?4:v>=.56?3:v>=.28?2:v>0?1:0;}
export function acidLevel(v:number){return v>0?Math.min(8,Math.ceil(v*8)):0;}
function rng(seed:number){let n=(seed>>>0)||1;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
type AcidCell={x:number;y:number;acid:number;seed:number};
export function acidOutline(x:number,y:number,r:number,seed:number,stretch=1):[number,number][]{
 const rand=rng(seed);const a0=rand()*TAU,points:[number,number][]=[];
 for(let i=0;i<18;i++){const a=a0+i*TAU/18,d=r*(.77+rand()*.38),px=x+Math.cos(a)*d,py=y+Math.sin(a)*d*stretch;points.push([px,py]);}
 return points;
}
function outline(c:CanvasRenderingContext2D,x:number,y:number,r:number,seed:number,stretch=1){const p=acidOutline(x,y,r,seed,stretch);c.moveTo(...p[0]);for(let i=1;i<p.length;i++)c.lineTo(...p[i]);c.closePath();}
export function makeScar(variant:number,level:number){
 const cv=document.createElement('canvas');cv.width=cv.height=96;
 const c=cv.getContext('2d');if(!c)return cv;
 const v=level/8,rand=rng(1279+variant*577),r=28+v*8;
 const im=c.createImageData(96,96);
 for(let y=0;y<96;y++)for(let x=0;x<96;x++){
  const dx=(x+.5-48)/r,dy=(y+.5-48)/r,a=Math.atan2(dy,dx),d=Math.hypot(dx,dy);
  const edge=1+.12*Math.sin(a*5+variant)+.08*Math.cos(a*9+variant*2);
  const f=clamp((edge-d)/.40),grain=rand(),m=clamp(.7+grain*.3);
  const q=(y*96+x)*4,deep=v*.65+clamp(1-d)*.35;
  im.data[q]=(143-99*deep)*m;im.data[q+1]=(164-115*deep)*m;im.data[q+2]=(49-25*deep)*m;
  im.data[q+3]=Math.round(f*(.50+v*.44)*255);
 }
 c.putImageData(im,0,0);
 // Pitting stays registered to the surface and does not flicker.
 for(let i=0;i<30;i++){
  const a=rand()*TAU,d=Math.sqrt(rand())*r*.78,px=48+Math.cos(a)*d,py=48+Math.sin(a)*d;
  const rr=.7+rand()*(1+v*3);
  c.beginPath();c.ellipse(px,py,rr,rr*(.55+rand()*.4),a,0,TAU);
  c.fillStyle='rgba(15,23,9,'+(.18+v*.62)+')';c.fill();
  if(level>=3){c.beginPath();c.arc(px,py,rr,a,a+1.65);c.strokeStyle='rgba(207,204,112,'+(.16+v*.24)+')';c.lineWidth=.8;c.stroke();}
 }
 return cv;
}
export function makeDrop(){
 const cv=document.createElement('canvas');cv.width=40;cv.height=48;const c=cv.getContext('2d');if(!c)return cv;
 c.beginPath();c.moveTo(20,2);c.bezierCurveTo(25,15,37,23,37,33);c.bezierCurveTo(37,49,3,49,3,33);c.bezierCurveTo(3,23,14,15,20,2);c.closePath();
 const g=c.createLinearGradient(3,0,37,0);g.addColorStop(0,'rgba(59,85,15,.9)');g.addColorStop(.28,'rgba(172,202,61,.9)');g.addColorStop(.50,'rgba(214,229,117,.85)');g.addColorStop(.74,'rgba(111,150,30,.94)');g.addColorStop(1,'rgba(42,65,14,.95)');c.fillStyle=g;c.fill();
 c.strokeStyle='rgba(225,239,155,.85)';c.lineWidth=1;c.beginPath();c.moveTo(12,19);c.quadraticCurveTo(7,27,9,34);c.stroke();
 return cv;
}
export function acidJetProfile(u:number,t:number){
 const p=clamp(u);
 return {offset:Math.sin(p*15-t*22)*p*2.4+Math.sin(p*31-t*38)*p*1.2,width:3.8+3.6*p+Math.sin(p*20-t*20)*p*.8};
}
export class AcidEffects{
 private scars=new Map<number,HTMLCanvasElement>();private drop?:HTMLCanvasElement;
 private getDrop(){return this.drop??(this.drop=makeDrop());}
 private scar(level:number,variant:number){const k=level*8+variant;let cv=this.scars.get(k);if(!cv){cv=makeScar(variant,level);this.scars.set(k,cv);}return cv;}
 drawScars(c:CanvasRenderingContext2D,cells:AcidCell[]){
  const active=cells.filter(b=>b.acid>0);if(!active.length)return;
  c.save();c.globalAlpha=1;
  for(const b of active){const level=acidLevel(b.acid),v=Math.floor(b.seed*7)%6,r=13+level*.75;c.drawImage(this.scar(level,v),b.x-r,b.y-r,r*2,r*2);}
  // Union the dark pits so nearby translucent stains cannot fill an existing hole.
  const pits=active.filter(b=>acidStage(b.acid)>=3),holes=pits.filter(b=>acidStage(b.acid)===4);
  function fill(list:AcidCell[],r:number,color:string){if(!list.length)return;c.beginPath();for(const b of list)outline(c,b.x,b.y,r,Math.floor(b.seed*19331),1.12);c.fillStyle=color;c.fill();}
  fill(pits,7.6,'#65702c');fill(pits,5.9,'#242f15');
  fill(holes,8.1,'#77783a');fill(holes,6.6,'#303621');fill(holes,5.3,'#070b08');
  c.restore();
 }
 drawJet(c:CanvasRenderingContext2D,x:number,y:number,X:number,Y:number,t:number){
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
  for(let i=0;i<ACID_DROPLETS;i++){
   const u=(t*(1.8+(i%3)*.22)+i*.61803398875)%1;
   const side=i%2?1:-1,spread=side*(3+Math.abs(Math.sin(i*2.39996))*12)*u*u;
   const p=acidJetProfile(u,t),r=.9+(i%4)*.37;
   c.save();c.translate(u*d,p.offset+spread);c.rotate(-Math.PI/2+side*u*.24);c.globalAlpha=.52+.42*u;c.drawImage(this.getDrop(),-r,-r*2,r*2,r*4);c.restore();
  }
  c.restore();
 }
 drawPool(c:CanvasRenderingContext2D,x:number,y:number,fade:number,t:number,seed:number,atImpact=false){
  c.save();c.globalAlpha=fade;
  if(atImpact){
   c.beginPath();outline(c,x,y,13,Math.floor(seed),.85);c.fillStyle='rgba(112,153,28,.72)';c.fill();c.strokeStyle='rgba(219,238,138,.9)';c.lineWidth=.9;c.stroke();
  }else c.drawImage(this.getDrop(),x-5.5,y-9,11,18);
  // Small rising bubbles with dark cavities and one-sided specular rims.
  const count=atImpact?6:2;
  for(let i=0;i<count;i++){const u=(t*(1.2+i*.11)+i*.618+seed*.017)%1,a=seed+i*2.39996,r=(.7+u*2.1)*(atImpact?1:.65),d=atImpact?3+i*1.4:2;
   const px=x+Math.cos(a)*d,py=y+Math.sin(a)*d-u*2;c.globalAlpha=fade*(1-u*.65);c.beginPath();c.arc(px,py,r,0,TAU);c.fillStyle='rgba(34,57,13,.65)';c.fill();c.beginPath();c.arc(px,py,r,Math.PI,Math.PI*1.8);c.strokeStyle='#edf6c1';c.lineWidth=.7;c.stroke();
  }
  c.restore();
 }
 drawSplash(c:CanvasRenderingContext2D,x:number,y:number,age:number,seed:number){
  // An expanding, irregular thin liquid sheet breaks into distinct droplets.
  const u=clamp(age/.17);
  if(age<.20){const r=4+20*Math.pow(u,.60);c.save();c.globalAlpha=(1-u*.75)*.85;c.beginPath();outline(c,x,y,r,Math.floor(seed),.90);c.fillStyle='rgba(143,187,55,.43)';c.fill();c.strokeStyle='rgba(230,244,172,.90)';c.lineWidth=1.2;c.stroke();c.restore();}
  for(let i=0;i<ACID_SPLASH_COUNT;i++){const p=acidSplashPose(i,age,seed);if(p.alpha<=0)continue;c.save();c.globalAlpha=p.alpha;this.drawDrop(c,x+p.x,y+p.y,p.size,p.vx,p.vy);c.restore();}
 }
 drawRunoff(c:CanvasRenderingContext2D,x:number,y:number,ox:number,oy:number,age:number,fade:number,t:number,seed:number){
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
   c.drawImage(this.getDrop(),x-4.4,y-6,8.8,13.5);
  }
  c.restore();
  if(age<.8)this.drawPool(c,ox,oy,fade*.36*(1-age/.8),t,seed,true);
 }
 drawDrop(c:CanvasRenderingContext2D,x:number,y:number,size:number,vx:number,vy:number){
  c.save();c.translate(x,y);c.rotate(Math.atan2(vy,vx)-Math.PI/2);c.drawImage(this.getDrop(),-size*.65,-size,size*1.3,size*2);c.restore();
 }
}
