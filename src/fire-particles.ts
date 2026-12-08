// Original textured, buoyant fire particles. No external images or frame-time pixel readback.
const TAU=Math.PI*2,clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const smooth=(n:number)=>{n=clamp(n,0,1);return n*n*(3-2*n);};
export type FireParticle={x:number;y:number;vx:number;vy:number;age:number;life:number;size:number;seed:number;angle:number;ember:boolean};
export function fireParticle(x:number,y:number,scale:number,random:()=>number=Math.random):FireParticle{
 const ember=random()<.065;
 return {x:x+(random()-.5)*15*scale,y:y+(random()-.5)*5*scale,vx:(random()-.5)*27*scale,vy:-(ember?65+random()*100:35+random()*62)*scale,age:0,life:ember?.35+random()*.55:.38+random()*.48,size:(ember?.7+random()*1.0:8+random()*9)*scale,seed:random(),angle:(random()-.5)*.65,ember};
}
export function advanceFire(p:FireParticle,dt:number){
 p.age+=dt;const u=clamp(p.age/p.life,0,1);
 p.vx+=(Math.sin(p.age*21+p.seed*TAU)*38-p.vx*.9)*dt;
 p.vy-=p.size*dt*(p.ember?1.2:2.8);
 p.x+=p.vx*dt;p.y+=p.vy*dt;p.angle+=Math.sin(p.age*17+p.seed*TAU)*dt*.65;
 return u<1;
}
export function fireEnvelope(age:number){const u=clamp(age,0,1);return smooth(u/.09)*(1-smooth((u-.28)/.72));}
function noise(x:number,y:number,seed:number){
 const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy);
 const h=(a:number,b:number)=>{const v=Math.sin(a*127.1+b*311.7+seed*73.83)*43758.5453;return v-Math.floor(v);};
 return (h(ix,iy)*(1-fx)+h(ix+1,iy)*fx)*(1-fy)+(h(ix,iy+1)*(1-fx)+h(ix+1,iy+1)*fx)*fy;
}
const colors=[[255,224,139],[255,170,64],[246,105,22],[205,55,10],[117,24,5]];
// Generate a small atlas once. Irregular, vertically stretched turbulent fields rather than solid flame shapes.
function makeSprite(seed:number,temp:number){
 const cv=document.createElement('canvas');cv.width=48;cv.height=64;const c=cv.getContext('2d');if(!c)return cv;
 const image=c.createImageData(cv.width,cv.height),rgb=colors[temp];
 for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++){
  const v=(y+.5)/cv.height,u=(x+.5)/cv.width*2-1;
  const twist=(noise(v*6,1,seed)-.5)*.42+Math.sin(v*8+seed)*.08;
  const width=.42+.42*Math.sin(v*Math.PI);
  const q=Math.hypot((u-twist)/width,(v-.53)*1.96);
  const n=noise(u*4+8,v*5,seed)*.56+noise(u*9+13,v*12,seed+2)*.29+noise(u*19+20,v*24,seed+8)*.15;
  const field=(1-q)*1.15+(n-.49)*.68;
  const a=smooth(field/.58)*smooth(v/.10)*smooth((1-v)/.10)*smooth((1-Math.abs(u))/.13);
  const core=smooth((field-.27)/.55)*(1-temp*.12),k=(y*cv.width+x)*4;
  image.data[k]=Math.min(255,rgb[0]+(255-rgb[0])*core);
  image.data[k+1]=rgb[1]+(248-rgb[1])*core*.62;
  image.data[k+2]=rgb[2]+(200-rgb[2])*core*.44;
  image.data[k+3]=Math.round(a*225);
 }
 c.putImageData(image,0,0);return cv;
}
export class FireField{
 particles:FireParticle[]=[];
 private atlas:HTMLCanvasElement[][]=[];
 constructor(){this.atlas=Array.from({length:8},(_,j)=>colors.map((_,k)=>makeSprite(j*1.37+1,k)));}
 emit(x:number,y:number,scale:number,count:number){
  for(let j=0;j<count;j++)this.particles.push(fireParticle(x,y,scale));
  if(this.particles.length>260)this.particles.splice(0,this.particles.length-260);
 }
 draw(c:CanvasRenderingContext2D,dt:number){
  this.particles=this.particles.filter(p=>advanceFire(p,dt));
  c.save();
  for(const p of this.particles){
   const u=p.age/p.life,alpha=fireEnvelope(u);
   if(p.ember){c.globalAlpha=alpha*.9;c.strokeStyle=u<.5?'#ffdc86':'#d65b18';c.lineWidth=p.size;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x-p.vx*.025,p.y-p.vy*.025);c.stroke();continue;}
   const temp=Math.min(4,Math.floor(u*5)),size=p.size*(.8+u*.82)*(1-.48*smooth((u-.55)/.45));
   const sprite=this.atlas[Math.floor(p.seed*8)%8][temp];
   c.globalAlpha=alpha*.76;c.save();c.translate(p.x,p.y);c.rotate(p.angle);c.drawImage(sprite,-size,-size*1.55,size*2,size*3.1);c.restore();
  }
  // A subtle incandescent inner layer. The outer layer remains red/orange and transparent.
  c.globalCompositeOperation='lighter';
  for(const p of this.particles){if(p.ember||p.age/p.life>.30)continue;const u=p.age/p.life,s=p.size*.58;
   c.globalAlpha=fireEnvelope(u)*.22;c.drawImage(this.atlas[Math.floor(p.seed*8)%8][0],p.x-s,p.y-s*1.3,s*2,s*2.6);}
  c.restore();
 }
 reset(){this.particles=[];}
}
