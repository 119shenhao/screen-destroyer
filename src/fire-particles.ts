// Particle-driven scalar combustion field: no flame-shaped sprites or solid vector silhouettes.
// Stable world-space tiles combine adjacent plumes before coloring.
const TAU=Math.PI*2,clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const smooth=(n:number)=>{n=clamp(n,0,1);return n*n*(3-2*n);};
const TILE=64,PAD=1,W=TILE+PAD*2,H=W;
export const FIRE_RATE_BUDGET=1100;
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
export function combustionNoise(){return texture;}
function sample(x:number,y:number){const xx=Math.floor(x),yy=Math.floor(y),fx=x-xx,fy=y-yy;const at=(a:number,b:number)=>texture[(b&127)*N+(a&127)];return (at(xx,yy)*(1-fx)+at(xx+1,yy)*fx)*(1-fy)+(at(xx,yy+1)*(1-fx)+at(xx+1,yy+1)*fx)*fy;}
const ramp=[[105,13,3],[206,43,5],[255,100,12],[255,174,52],[255,226,141],[255,248,216]];
export function fireColor(heat:number){const p=clamp(heat,0,1)*(ramp.length-1),a=Math.floor(p),b=Math.min(a+1,ramp.length-1),u=p-a;return ramp[a].map((n,j)=>Math.round(n+(ramp[b][j]-n)*u));}
// Source identity is independent of the tool tip and particle position.
export type FireSource={id:string|object;x:number;y:number;scale:number;rate:number;fade:number};
type Emission={rate:number;credit:number};
export class FireSimulation{
 particles:FireParticle[]=[];
 private emissions=new Map<FireSource['id'],Emission>();private nextEmissions=new Map<FireSource['id'],Emission>();
 private random:()=>number;
 constructor(random:()=>number=Math.random){this.random=random;}
 step(sources:FireSource[],dt:number){
  dt=clamp(dt,0,.12);
  let write=0;for(const p of this.particles)if(advanceFire(p,dt))this.particles[write++]=p;this.particles.length=write;
  const demand=sources.reduce((sum,s)=>sum+clamp(s.rate,0,200),0),factor=Math.min(1,FIRE_RATE_BUDGET/Math.max(1,demand));
  const next=this.nextEmissions;next.clear();
  for(const s of sources){
   if(s.scale<=0||s.fade<=0)continue;
   const target=clamp(s.rate,0,200)*factor;
   const e=this.emissions.get(s.id)??{rate:target,credit:this.random()};
   // No source-count threshold: ease existing emitters into their new budgets.
   e.rate+=(target-e.rate)*(1-Math.exp(-dt/.22));
   e.credit+=e.rate*clamp(s.fade,0,1)*dt;
   const count=Math.floor(e.credit);e.credit-=count;next.set(s.id,e);
   for(let j=0;j<count;j++){
    const p=fireParticle(s.x,s.y,s.scale,this.random);
    advanceFire(p,dt*(j+.5)/count);this.particles.push(p);
   }
  }
  this.nextEmissions=this.emissions;this.emissions=next;
 }
 reset(){this.particles.length=0;this.emissions.clear();this.nextEmissions.clear();}
}
type Blob={x:number;y:number;radius:number;ry:number;opacity:number;temp:number;originY:number};
type Tile={x:number;y:number;blobs:Blob[]};
// Bin by actual support, not emitter: neighboring flames add density in the same field.
function fireTiles(particles:FireParticle[],scale:number){
 const tiles=new Map<string,Tile>();
 for(const p of particles){
  if(p.ember)continue;
  const u=p.age/p.life,radius=p.size/scale*(.75+u*.65)*(1-.46*smooth((u-.62)/.38)),ry=radius*(1.55+u*.45);
  const b={x:p.x/scale,y:p.y/scale,radius,ry,opacity:fireEnvelope(u),temp:1-u*.82,originY:p.oy/scale};
  if(b.opacity<=0)continue;
  for(let ty=Math.floor((b.y-ry-PAD)/TILE);ty<=Math.floor((b.y+ry+PAD)/TILE);ty++){
   for(let tx=Math.floor((b.x-radius-PAD)/TILE);tx<=Math.floor((b.x+radius+PAD)/TILE);tx++){
    const key=tx+','+ty;let tile=tiles.get(key);if(!tile){tile={x:tx*TILE,y:ty*TILE,blobs:[]};tiles.set(key,tile);}tile.blobs.push(b);
   }
  }
 }
 return tiles;
}
export class FireField extends FireSimulation{
 private raster:HTMLCanvasElement;
 private ctx:CanvasRenderingContext2D|null;
 private image?:ImageData;
 private frame?:ImageData;
 private density=new Float32Array(W*H);
 private heat=new Float32Array(W*H);
 private origin=new Float32Array(W*H);
 private clock=0;
 constructor(){super();this.raster=document.createElement('canvas');this.raster.width=W;this.raster.height=H;this.ctx=this.raster.getContext('2d');this.image=this.ctx?.createImageData(W,H);}
 draw(c:CanvasRenderingContext2D,dt:number,sources:FireSource[],scale:number){
  this.clock+=clamp(dt,0,.12);this.step(sources,dt);
  if(!this.particles.length||scale<=0)return;
  c.save();c.imageSmoothingEnabled=true;
  if(this.ctx&&this.image){
   const pixels=this.image.data,time=this.clock,tiles=[...fireTiles(this.particles,scale).values()];
   // Assemble one complete raster in CPU memory before submitting it to Canvas.
   // Avoid repeatedly mutating a shared canvas between drawImage calls, which can
   // expose incorrectly reused tile contents on mobile deferred compositors.
   let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
   for(const tile of tiles){left=Math.min(left,tile.x);top=Math.min(top,tile.y);right=Math.max(right,tile.x+TILE);bottom=Math.max(bottom,tile.y+TILE);}
   if(tiles.length){
    const width=right-left,height=bottom-top;
    if(!this.frame||this.frame.width!==width||this.frame.height!==height){
     this.raster.width=width;this.raster.height=height;
     this.frame=this.ctx.createImageData(width,height);
    }
    const frame=this.frame.data;frame.fill(0);
    for(const tile of tiles){
    const ox=tile.x-PAD,oy=tile.y-PAD;
    this.density.fill(0);this.heat.fill(0);this.origin.fill(0);
    for(const b of tile.blobs){
     const x=b.x-ox,y=b.y-oy;
     for(let yy=Math.max(0,Math.floor(y-b.ry));yy<=Math.min(H-1,Math.ceil(y+b.ry));yy++){
      const dy=(yy-y)/b.ry;
      for(let xx=Math.max(0,Math.floor(x-b.radius));xx<=Math.min(W-1,Math.ceil(x+b.radius));xx++){
       const dx=(xx-x)/b.radius,z=1-dx*dx-dy*dy;if(z<=0)continue;
       const k=yy*W+xx,m=z*z*b.opacity*.91;this.density[k]+=m;this.heat[k]+=m*b.temp;this.origin[k]+=m*b.originY;
      }
     }
    }
    for(let yy=0;yy<H;yy++){
     const wy=oy+yy,swirl=Math.sin(wy*.17+time*6)*5;
     for(let xx=0;xx<W;xx++){
      const k=yy*W+xx,j=k*4,m=this.density[k];
      if(m<.012){pixels[j+3]=0;continue;}
      const wx=ox+xx;
      // World-space turbulence stays continuous across tile boundaries and source changes.
      const n=sample(wx*.92+swirl,wy*1.1+time*47),fine=sample(wx*1.8,wy*1.9+time*76);
      const height=clamp((this.origin[k]/m-wy)/68,0,1);
      const threshold=.12+height*.07+(n-.48)*.44+(fine-.5)*.14;
      const field=Math.max(0,m-threshold),opacity=smooth(field/.62)*(.93-height*.31);
      if(opacity<.004){pixels[j+3]=0;continue;}
      const temp=clamp(this.heat[k]/Math.max(.001,m)*.83+Math.min(.16,field*.06)+(n-.5)*.23-height*.10,0,1);
      const p=temp*(ramp.length-1),a=Math.floor(p),b=Math.min(a+1,ramp.length-1),u=p-a;
      pixels[j]=ramp[a][0]+(ramp[b][0]-ramp[a][0])*u;
      pixels[j+1]=ramp[a][1]+(ramp[b][1]-ramp[a][1])*u;
      pixels[j+2]=ramp[a][2]+(ramp[b][2]-ramp[a][2])*u;
      pixels[j+3]=Math.round(opacity*255);
     }
    }
    // Copy the core to its world-space position, then sample all seams from one image.
    for(let row=0;row<TILE;row++){
     const start=((row+PAD)*W+PAD)*4,end=start+TILE*4;
     const dest=((tile.y-top+row)*width+tile.x-left)*4;
     frame.set(pixels.subarray(start,end),dest);
    }
    }
    this.ctx.putImageData(this.frame,0,0);
    c.drawImage(this.raster,left*scale,top*scale,width*scale,height*scale);
   }
  }
  for(const p of this.particles){if(!p.ember)continue;const u=p.age/p.life;c.globalAlpha=fireEnvelope(u)*.82;c.strokeStyle=u<.4?'#ffdb91':'#b74d15';c.lineWidth=p.size;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x-p.vx*.015,p.y-p.vy*.015);c.stroke();}
  c.restore();
 }
 reset(){super.reset();this.clock=0;this.frame=undefined;}
}
