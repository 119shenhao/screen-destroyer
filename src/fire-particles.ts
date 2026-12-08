// Particle-driven scalar combustion field: no flame-shaped sprites or solid vector silhouettes.
// Each localized plume accumulates density and heat in a reusable small raster.
const TAU=Math.PI*2,clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const smooth=(n:number)=>{n=clamp(n,0,1);return n*n*(3-2*n);};
const W=64,H=96,LEFT=32,TOP=82;
export type FireParticle={x:number;y:number;vx:number;vy:number;age:number;life:number;size:number;seed:number;angle:number;ember:boolean;ox:number;oy:number;scale:number};
export function fireParticle(x:number,y:number,scale:number,random:()=>number=Math.random):FireParticle{
 const ember=random()<.045;
 return {x:x+(random()-.5)*13*scale,y:y+(random()-.5)*4*scale,vx:(random()-.5)*18*scale,vy:-(ember?75+random()*92:30+random()*55)*scale,age:0,life:ember?.35+random()*.55:.43+random()*.38,size:(ember?.5+random()*.7:4.2+random()*4.6)*scale,seed:random(),angle:(random()-.5)*.65,ember,ox:x,oy:y,scale};
}
export function advanceFire(p:FireParticle,dt:number){
 p.age+=dt;const u=clamp(p.age/p.life,0,1);
 p.vx+=(Math.sin(p.age*19+p.seed*TAU)*31*p.scale-p.vx*1.4)*dt;
 p.vy-=p.scale*dt*(p.ember?8:28);
 p.x+=p.vx*dt;p.y+=p.vy*dt;p.angle+=Math.sin(p.age*17+p.seed*TAU)*dt*.65;
 return u<1;
}
export function fireEnvelope(age:number){const u=clamp(age,0,1);return smooth(u/.065)*(1-smooth((u-.28)/.72));}
function noise(x:number,y:number,seed:number){
 const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy);
 const hash=(a:number,b:number)=>{const v=Math.sin(a*127.1+b*311.7+seed*73.83)*43758.5453;return v-Math.floor(v);};
 return (hash(ix,iy)*(1-fx)+hash(ix+1,iy)*fx)*(1-fy)+(hash(ix,iy+1)*(1-fx)+hash(ix+1,iy+1)*fx)*fy;
}
const N=128;
function noiseMap(){const a=new Float32Array(N*N);for(let y=0;y<N;y++)for(let x=0;x<N;x++)a[y*N+x]=noise(x*.105,y*.105,3)*.57+noise(x*.28,y*.28,8)*.28+noise(x*.65,y*.65,17)*.15;return a;}
const texture=noiseMap();
function sample(x:number,y:number){const xx=Math.floor(x),yy=Math.floor(y),fx=x-xx,fy=y-yy;const at=(a:number,b:number)=>texture[(b&127)*N+(a&127)];return (at(xx,yy)*(1-fx)+at(xx+1,yy)*fx)*(1-fy)+(at(xx,yy+1)*(1-fx)+at(xx+1,yy+1)*fx)*fy;}
const ramp=[[105,13,3],[206,43,5],[255,100,12],[255,174,52],[255,226,141],[255,248,216]];
export function fireColor(heat:number){const p=clamp(heat,0,1)*(ramp.length-1),a=Math.floor(p),b=Math.min(a+1,ramp.length-1),u=p-a;return ramp[a].map((n,j)=>Math.round(n+(ramp[b][j]-n)*u));}
export class FireField{
 particles:FireParticle[]=[];
 private raster:HTMLCanvasElement;
 private ctx:CanvasRenderingContext2D|null;
 private image?:ImageData;
 private density=new Float32Array(W*H);
 private heat=new Float32Array(W*H);
 private clock=0;
 constructor(){this.raster=document.createElement('canvas');this.raster.width=W;this.raster.height=H;this.ctx=this.raster.getContext('2d');this.image=this.ctx?.createImageData(W,H);}
 emit(x:number,y:number,scale:number,count:number){
  for(let j=0;j<count;j++)this.particles.push(fireParticle(x,y,scale));
  if(this.particles.length>260)this.particles.splice(0,this.particles.length-260);
 }
 draw(c:CanvasRenderingContext2D,dt:number){
  this.clock+=dt;this.particles=this.particles.filter(p=>advanceFire(p,dt));
  if(!this.particles.length)return;
  const groups=new Map<string,FireParticle[]>();
  for(const p of this.particles){if(p.ember)continue;const key=Math.round(p.ox)+','+Math.round(p.oy);let group=groups.get(key);if(!group){group=[];groups.set(key,group);}group.push(p);}
  c.save();c.imageSmoothingEnabled=true;
  if(this.ctx&&this.image){
   const pixels=this.image.data;
   for(const group of groups.values()){
    const {ox,oy,scale}=group[0];if(scale<=0)continue;
    this.density.fill(0);this.heat.fill(0);
    for(const p of group){
     const u=p.age/p.life,opacity=fireEnvelope(u),temp=1-u*.82;
     const x=LEFT+(p.x-ox)/scale,y=TOP+(p.y-oy)/scale;
     const radius=p.size/scale*(.75+u*.65)*(1-.46*smooth((u-.62)/.38)),ry=radius*(1.55+u*.45);
     for(let yy=Math.max(0,Math.floor(y-ry));yy<=Math.min(H-1,Math.ceil(y+ry));yy++){
      for(let xx=Math.max(0,Math.floor(x-radius));xx<=Math.min(W-1,Math.ceil(x+radius));xx++){
       const dx=(xx-x)/radius,dy=(yy-y)/ry,z=1-dx*dx-dy*dy;if(z<=0)continue;
       const k=yy*W+xx,m=z*z*opacity*.91;this.density[k]+=m;this.heat[k]+=m*temp;
      }
     }
    }
    const time=this.clock,seed=ox*.19+oy*.13;
    for(let yy=0;yy<H;yy++)for(let xx=0;xx<W;xx++){
     const k=yy*W+xx,j=k*4,m=this.density[k];
     if(m<.012){pixels[j+3]=0;continue;}
     // Advected multi-scale turbulence erodes the density field, opening gaps and wispy edges.
     const n=sample(xx*.92+seed+Math.sin(yy*.17+time*6)*5,yy*1.1+time*47);
     const fine=sample(xx*1.8+seed*2,yy*1.9+time*76);
     const height=clamp((TOP-yy)/68,0,1);
     const threshold=.12+height*.07+(n-.48)*.44+(fine-.5)*.14;
     const field=Math.max(0,m-threshold);
     const opacity=smooth(field/.62)*(.93-height*.31);
     if(opacity<.004){pixels[j+3]=0;continue;}
     const temp=clamp(this.heat[k]/Math.max(.001,m)*.83+Math.min(.16,field*.06)+(n-.5)*.23-height*.10,0,1);
     const p=temp*(ramp.length-1),a=Math.floor(p),b=Math.min(a+1,ramp.length-1),u=p-a;
     pixels[j]=ramp[a][0]+(ramp[b][0]-ramp[a][0])*u;
     pixels[j+1]=ramp[a][1]+(ramp[b][1]-ramp[a][1])*u;
     pixels[j+2]=ramp[a][2]+(ramp[b][2]-ramp[a][2])*u;
     pixels[j+3]=Math.round(opacity*255);
    }
    this.ctx.putImageData(this.image,0,0);c.drawImage(this.raster,ox-LEFT*scale,oy-TOP*scale,W*scale,H*scale);
   }
  }
  // Very small incandescent debris; avoid the previous uniform outer glow.
  for(const p of this.particles){if(!p.ember)continue;const u=p.age/p.life;c.globalAlpha=fireEnvelope(u)*.82;c.strokeStyle=u<.4?'#ffdb91':'#b74d15';c.lineWidth=p.size;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x-p.vx*.015,p.y-p.vy*.015);c.stroke();}
  c.restore();
 }
 reset(){this.particles=[];this.clock=0;}
}
