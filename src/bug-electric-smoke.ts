// Shared world-space smoke wisps from electrically or thermally overheated insects.
export const ELECTRIC_SMOKE_THRESHOLD=.55,ELECTRIC_CORPSE_SMOKE=2.8,MAX_ELECTRIC_SMOKE=128;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
export function livingSmokeStrength(dose:number){return clamp((dose-ELECTRIC_SMOKE_THRESHOLD)/(1-ELECTRIC_SMOKE_THRESHOLD));}
export function thermalSmokeStrength(thermal:number){return livingSmokeStrength(thermal/1.4);}
export function corpseSmokeStrength(age:number){return clamp(1-age/ELECTRIC_CORPSE_SMOKE);}
type Puff={x:number;y:number;vx:number;vy:number;age:number;life:number;radius:number;spin:number;angle:number;seed:number;opacity:number};
export class ElectricSmokeField{
 readonly puffs:Puff[]=[];
 private carry=new WeakMap<object,number>();
 private sprites:HTMLCanvasElement[]=[];
 step(dt:number){
  dt=Math.max(0,Math.min(.05,dt));
  for(let i=this.puffs.length-1;i>=0;i--){
   const p=this.puffs[i];p.age+=dt;
   if(p.age>=p.life){this.puffs.splice(i,1);continue;}
   p.x+=(p.vx+Math.sin(p.age*4+p.seed)*4)*dt;p.y+=p.vy*dt;p.vy-=3*dt;p.angle+=p.spin*dt;
  }
 }
 emit(source:object,x:number,y:number,size:number,strength:number,dt:number,random:()=>number=Math.random){
  if(strength<=0||dt<=0)return;
  let n=(this.carry.get(source)??.85)+Math.min(.05,dt)*(5+strength*13);
  const scale=Math.max(.55,Math.min(1.5,size/36));
  while(n>=1){
   n--;if(this.puffs.length>=MAX_ELECTRIC_SMOKE)continue;
   this.puffs.push({x:x+(random()-.5)*8*scale,y:y+(random()-.5)*4*scale,vx:(random()-.5)*12*scale,vy:-(17+random()*13)*scale,age:0,life:1+random()*.65,radius:(3+random()*2)*scale,spin:(random()-.5)*1.2,angle:random()*Math.PI*2,seed:random()*6.28,opacity:.30+strength*.48});
  }
  this.carry.set(source,n);
 }
 resize(sx:number,sy:number){for(const p of this.puffs){p.x*=sx;p.y*=sy;}}
 reset(){this.puffs.length=0;this.carry=new WeakMap();}
 private sprite(index:number){
  if(this.sprites[index])return this.sprites[index];
  const cv=document.createElement('canvas');cv.width=cv.height=64;const c=cv.getContext('2d');if(!c)return cv;
  for(let i=0;i<7;i++){
   const a=i*2.39996+index*.7,r=7+Math.sin(i*3+index)*4,x=32+Math.cos(a)*r,y=32+Math.sin(a)*r;
   const rad=15+Math.sin(i*1.3+index)*4,g=c.createRadialGradient(x,y,0,x,y,rad);
   g.addColorStop(0,'rgba(104,103,101,.47)');g.addColorStop(.42,'rgba(74,73,72,.35)');g.addColorStop(.78,'rgba(55,54,53,.13)');g.addColorStop(1,'rgba(55,54,53,0)');
   c.fillStyle=g;c.fillRect(x-rad,y-rad,rad*2,rad*2);
  }
  this.sprites[index]=cv;return cv;
 }
 draw(c:CanvasRenderingContext2D){
  c.save();
  for(const p of this.puffs){const u=p.age/p.life,alpha=clamp(p.age/.07)*Math.pow(1-u,1.45)*p.opacity,r=p.radius*(1+u*2.5);
   c.save();c.translate(p.x,p.y);c.rotate(p.angle);c.globalAlpha=alpha;c.drawImage(this.sprite(Math.floor(p.seed*10)%4),-r,-r,r*2,r*2);c.restore();
  }
  c.restore();
 }
}
