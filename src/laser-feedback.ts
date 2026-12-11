// Laser impact feedback is transient and separate from irreversible material damage.
import {LAYER,type Layer} from './material-layers.ts';
import type {EffectStamp} from './engine-native/effect-sprites.ts';
export type LaserContactLayer=1|2|3|4|5;
type RGB=readonly [number,number,number];
type Profile={dose:number;smoke:RGB;glow:RGB;opacity:number;size:number;sparks:number;contactGain:number};
export const LASER_PROFILES:Record<LaserContactLayer,Profile>={
 1:{dose:.075,smoke:[.80,.82,.85],glow:[1,.76,.60],opacity:.35,size:6,sparks:0,contactGain:.27},
 2:{dose:.12,smoke:[.47,.46,.52],glow:[1,.38,.24],opacity:.55,size:8,sparks:0,contactGain:.34},
 3:{dose:.12,smoke:[.36,.37,.40],glow:[1,.55,.21],opacity:.66,size:9,sparks:1,contactGain:.38},
 4:{dose:.15,smoke:[.22,.23,.25],glow:[1,.36,.12],opacity:.80,size:11,sparks:3,contactGain:.45},
 5:{dose:.25,smoke:[.36,.36,.39],glow:[.83,.20,.08],opacity:.22,size:7,sparks:0,contactGain:.07}
};
export const laserContactLayer=(depth:number):LaserContactLayer=>Math.max(LAYER.GLASS,Math.min(LAYER.VOID,depth)) as LaserContactLayer;
export const laserContactDose=(depth:Layer)=>LASER_PROFILES[laserContactLayer(depth)].dose;
export const LASER_HOT_LIMIT=24,LASER_PARTICLE_LIMIT=96;
type Hot={x:number;y:number;layer:LaserContactLayer;at:number;next:number};
type Particle={x:number;y:number;vx:number;vy:number;born:number;life:number;size:number;layer:LaserContactLayer;spark:boolean};
export class LaserFeedback{
 private sites=new Map<string,Hot>();
 private particles:Particle[]=[];
 private history=new Set<LaserContactLayer>();
 get stages(){return [...this.history];}
 get smokeCount(){return this.particles.filter(p=>!p.spark).length;}
 get hotCount(){return this.sites.size;}
 get animating(){return this.sites.size>0||this.particles.length>0;}
 contact(x:number,y:number,layer:LaserContactLayer,t:number){
  this.history.add(layer);const key=Math.round(x/10)+':'+Math.round(y/10),old=this.sites.get(key);
  if(!old&&this.sites.size>=LASER_HOT_LIMIT)this.sites.delete(this.sites.keys().next().value!);
  // Do not restart emission timing on every input sample.
  this.sites.delete(key);this.sites.set(key,{x,y,layer,at:t,next:old?.next??t});
 }
 private spawn(s:Hot,t:number,spark=false){
  if(this.particles.length>=LASER_PARTICLE_LIMIT)return;
  const p=LASER_PROFILES[s.layer],a=Math.random()*Math.PI*2,r=s.layer===5?5:1+Math.random()*3;
  this.particles.push({x:s.x+Math.cos(a)*r,y:s.y+Math.sin(a)*r,
   vx:spark?Math.cos(a)*(40+Math.random()*75):(Math.random()-.5)*15,
   vy:spark?Math.sin(a)*(40+Math.random()*75)-18:-18-Math.random()*16,
   born:t,life:spark?.18+Math.random()*.18:.65+Math.random()*.65,size:spark?1:p.size+Math.random()*4,layer:s.layer,spark});
 }
 step(t:number){
  this.particles=this.particles.filter(p=>t-p.born<p.life);
  let emitted=0;
  // Newest sites first; old sites cool naturally, with a bounded global emission rate.
  for(const [key,s] of [...this.sites].reverse()){
   const age=t-s.at;if(age>1.25){this.sites.delete(key);continue;}
   if(age>.40||t<s.next||emitted>=3)continue;
   s.next=t+.11;this.spawn(s,t);emitted++;
   if(age<.12)for(let i=0;i<LASER_PROFILES[s.layer].sparks;i++)this.spawn(s,t,true);
  }
 }
 stamps(t:number):EffectStamp[]{
  const out:EffectStamp[]=[];
  for(const s of this.sites.values()){
   const p=LASER_PROFILES[s.layer],fade=Math.max(0,1-(t-s.at)/1.25),r=[0,8,10,9,7,5][s.layer];
   if(fade>0)out.push({kind:'laser-rim',x:s.x,y:s.y,w:r*2.6,h:r*2.6,angle:0,alpha:fade*fade*(s.layer===5?.35:.8),tint:p.glow});
  }
  for(const p of this.particles){
   const age=Math.max(0,t-p.born),u=age/p.life,profile=LASER_PROFILES[p.layer];
   if(u>=1)continue;
   if(p.spark)out.push({kind:'spark',x:p.x+p.vx*age,y:p.y+p.vy*age+60*age*age,w:3.5,h:1,angle:Math.atan2(p.vy,p.vx),alpha:1-u});
   else {const size=p.size*(1+u*.9)*2;out.push({kind:'laser-vapor',x:p.x+p.vx*age,y:p.y+p.vy*age-9*age*age,w:size,h:size,angle:age*.3,alpha:profile.opacity*Math.min(1,.25+u*5)*(1-u),tint:profile.smoke});}
  }
  return out;
 }
 reset(){this.sites.clear();this.particles=[];this.history.clear();}
}
