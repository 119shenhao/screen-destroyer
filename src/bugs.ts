import {ElectricSmokeField,livingSmokeStrength,thermalSmokeStrength,corpseSmokeStrength} from './bug-electric-smoke.ts';
import {chargeElectric,advanceElectric,releaseElectric,electricMobility,electricPower,paintBodyElectric,type ElectricState} from './bug-electric.ts';
import {igniteBody,advanceBodyBurn,extinguishBody,bodyFirePower,bodySmokePower,paintBodyBurn,type BodyBurn} from './bug-burn.ts';
import {chooseDeath,deathPose,deathLimb,advanceDeath,type DeathAnimation,type DeathCause} from './bug-death.ts';
import {FrostSurface} from './freeze-effects.ts';
import {renderRatio,renderSize} from './resolution.ts';
import {nativeScene} from './engine-native/scene.ts';
import {NativeLines} from './engine-native/lines.ts';
import {bakeArt,type ModelPose} from './engine-native/models.ts';
import {ink,type Point} from './engine-native/shapes.ts';
// Persistent crawling insects, independent of selected tool. Coordinates are CSS pixels.
export const palettes=[
 {name:'amber',light:'#bc824c',mid:'#89512b',dark:'#4d2916',edge:'#2c170d',shield:'#d2a168',leg:'#a66e40'},
 {name:'chestnut',light:'#9b593b',mid:'#713820',dark:'#3d2116',edge:'#24150f',shield:'#b97a50',leg:'#955e39'},
 {name:'dark-brown',light:'#76513d',mid:'#513323',dark:'#302017',edge:'#1c130e',shield:'#926b4b',leg:'#78543a'},
 {name:'near-black',light:'#504139',mid:'#352822',dark:'#211916',edge:'#140f0d',shield:'#74604f',leg:'#634c38'},
 {name:'reddish',light:'#b26a41',mid:'#803c24',dark:'#4b2318',edge:'#2b170e',shield:'#c78b56',leg:'#a76039'}
] as const;
type Flight={z:number;vz:number;vx:number;vy:number;spin:number;roll:number;bounces:number;blast?:boolean;limbTime?:number;limbSeed?:number};
export type Bug={x:number;y:number;angle:number;turn:number;speed:number;size:number;phase:number;flee:number;fear?:number;escapeAngle?:number;palette:number;pause:number;untilPause:number;shape:number;antenna:number;dead?:boolean;deathCause?:DeathCause;cold?:number;thermal?:number;laserSmokeHeat?:number;burn?:BodyBurn;acidCoat?:number;acidTime?:number;acidDamage?:number;electric?:ElectricState;electricalDeath?:boolean;thermalDeath?:boolean;air?:Flight;damage?:number[];injury?:{remaining:number;total:number;headless:boolean;steer:number;nextTurn:number}};
type Spray={angle:number;distance:number;radius:number;stretch:number;duration:number;spin:number;rotation:number;kind:'drop'|'shell'|'leg';tone:number;ballistic?:boolean;startHeight?:number};
type Mark={x:number;y:number;angle:number;size:number;age:number;palette:number;pattern:number;spray:Spray[];rim:number[];flatten:number;shift:number;body:'full'|'head'|'stain'|'collapse';headless:boolean;lostLegs:number[];electricalSmoke?:boolean;thermalSmoke?:boolean;burn?:BodyBurn;death?:DeathAnimation;cold?:number};
const TAU=Math.PI*2;
const rand=(a:number,b:number)=>a+Math.random()*(b-a);
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const insectFrost=new FrostSurface();
const coldPaletteCache=new Map<number,{name:string;light:string;mid:string;dark:string;edge:string;shield:string;leg:string}>();
function tintHex(a:string,b:string,f:number){const x=parseInt(a.slice(1),16),y=parseInt(b.slice(1),16);const mix=(shift:number)=>Math.round(((x>>shift)&255)*(1-f)+((y>>shift)&255)*f);return '#'+((mix(16)<<16)|(mix(8)<<8)|mix(0)).toString(16).padStart(6,'0');}
export function frozenPalette(index:number,cold:number){const p=palettes[index],level=Math.round(clamp(cold,0,1)*16);if(!level)return p;const key=index*17+level;let result=coldPaletteCache.get(key);if(result)return result;const f=Math.pow(level/16,.82);result={name:p.name,light:tintHex(p.light,'#f1f9fc',f),mid:tintHex(p.mid,'#c8e3ef',f),dark:tintHex(p.dark,'#a3c6d7',f),edge:tintHex(p.edge,'#789eb3',f),shield:tintHex(p.shield,'#f4fbff',f),leg:tintHex(p.leg,'#d8eff8',f)};coldPaletteCache.set(key,result);return result;}
export const BUG_ACID_DURATION=2.8,BUG_ACID_FATAL=1.4;
export function acidMobility(b:Bug){return clamp(1-(b.acidDamage??0)*.42-(b.acidCoat??0)*.20,.24,1);}
export function coldMotion(cold:number){return cold>=.92?0:Math.pow(Math.max(0,1-cold/.92),1.2);}
const bands=[[17,23],[24,30],[31,36],[37,42],[43,49]] as const;
export function spawnBug(w:number,h:number,band=Math.floor(rand(0,bands.length)),palette=Math.floor(rand(0,palettes.length)),point?:{x:number;y:number}):Bug{
 const [lo,hi]=bands[band],size=rand(lo,hi),m=size*.65;
 const x=point?clamp(point.x,0,w):rand(Math.min(m,w/2),Math.max(w/2,w-m));
 const y=point?clamp(point.y,0,h):rand(Math.min(m,h/2),Math.max(h/2,h-m));
 return {x,y,angle:rand(-Math.PI,Math.PI),turn:rand(-1,1),speed:rand(36,79)*(1.15-size/150),size,phase:rand(0,TAU),flee:0,palette,pause:0,untilPause:rand(.8,4),shape:rand(.85,1.12),antenna:rand(.85,1.2)};
}
function shuffleFive(){
 const order=[0,1,2,3,4];for(let i=order.length-1;i>0;i--){const j=Math.floor(rand(0,i+1));[order[i],order[j]]=[order[j],order[i]];}
 return order;
}
// Anatomy is measured in the same local coordinates as the drawn insect.
export const PARTS=['head','thorax','abdomen','leftFront','leftMiddle','leftRear','rightFront','rightMiddle','rightRear'] as const;
const anatomy=[[14,0,4.4,3.8],[7,0,7,6.5],[-6,0,12,7],[11,-9,6,5],[0,-10,6,5],[-11,-10,7,5],[11,9,6,5],[0,10,6,5],[-11,10,7,5]] as const;
const damageOf=(b:Bug,k:number)=>b.damage?.[k]??0;
const lost=(b:Bug,k:number)=>damageOf(b,k)>=.82;
// Fear determines desired speed; anatomical capacity independently limits actual speed.
export function panicLevel(b:Bug){if(b.dead)return 0;return clamp((b.fear??1)*Math.min(1,b.flee/1.6),0,1);}
export function crawlCapacity(b:Bug){
 const legs=[3,4,5,6,7,8].reduce((n,k)=>n+(lost(b,k)?1:damageOf(b,k)*.8),0)/6;
 const left=[3,4,5].filter(k=>lost(b,k)).length,right=[6,7,8].filter(k=>lost(b,k)).length;
 return clamp((1-legs*.82)*(1-damageOf(b,1)*.70)*(1-damageOf(b,2)*.42)*(1-Math.abs(left-right)*.10),.035,1);
}
export function crawlDrive(b:Bug){
 if(b.dead||((b.electric?.stun??0)>0))return 0;
 const recovery=electricMobility(b.electric),panic=recovery<1?0:panicLevel(b),stop=b.injury?clamp(b.injury.remaining/.85,0,1):1;
 return b.speed*(1+2.1*panic)*crawlCapacity(b)*stop*coldMotion(b.cold??0)*acidMobility(b)*recovery;
}
export function frightenBug(b:Bug,x:number,y:number,radius=13,direct=false,random:()=>number=Math.random){
 if(b.dead)return false;
 const distance=Math.hypot(b.x-x,b.y-y),range=radius*15;
 if(!direct&&distance>=range)return false;
 const alarm=direct?1:Math.max(.16,Math.pow(1-distance/range,.65));
 const duration=direct?4.4+random()*1.8:2.3+alarm*2.4+random()*.7;
 b.fear=Math.max(panicLevel(b),alarm);b.flee=Math.max(b.flee,duration);b.pause=0;
 if(distance>.01)b.escapeAngle=Math.atan2(b.y-y,b.x-x);
 else b.escapeAngle=b.angle+(random()-.5)*1.5;
 return true;
}
// Life is independent of ballistic motion. A corpse may still rotate and bounce.
export function killBug(b:Bug){
 if(b.dead)return false;
 b.dead=true;b.flee=0;b.fear=0;b.escapeAngle=undefined;
 if(b.injury){b.injury.remaining=0;b.injury.total=0;}
 return true;
}
// Airborne muscle capacity is separate from crawling capacity: losing one leg
// must not prevent the other five from moving. Fear cannot overcome body trauma.
export function airborneEnergy(b:Bug){
 if(b.dead)return 0;
 const body=(1-damageOf(b,1)*.87)*(1-damageOf(b,2)*.65)*(1-damageOf(b,0)*.34);
 const j=b.injury;
 const terminal=j&&Number.isFinite(j.remaining)?clamp(j.remaining/1.6,0,1):1;
 return clamp(body*terminal,0,1);
}
export function limbMotion(b:Bug){
 if(b.dead)return 0;
 if((b.electric?.stun??0)>0)return .18*coldMotion(b.cold??0);
 if(b.air?.blast)return airborneEnergy(b)*(.65+.55*panicLevel(b))*coldMotion(b.cold??0)*electricMobility(b.electric);
 return coldMotion(b.cold??0)*electricMobility(b.electric);
}
// Independent, continuous, seeded strokes in body-local coordinates. No
// frame-by-frame random jitter and no feedback into x/y, spin or velocity.
export function airborneLimbPose(b:Bug,k:number){
 const a=b.air;
 if(!a?.blast)return {swing:0,flex:0};
 if(k>=3&&k<=8&&lost(b,k))return {swing:0,flex:0};
 if(k>=9&&b.injury?.headless)return {swing:0,flex:0};
 const seed=(a.limbSeed??b.phase)+k*2.399963;
 const t=a.limbTime??0;
 // A dead limb has only small inertial lag while its body is still moving.
 const passive=clamp((Math.abs(a.spin)*.025+Math.abs(a.vz)*.0006+Math.hypot(a.vx,a.vy)*.00035),0,.34);
 const lag=passive===0?0:passive*Math.sin(a.roll+seed);
 if(b.dead)return {swing:-.34+lag,flex:lag*.65};
 const energy=airborneEnergy(b),panic=panicLevel(b);
 const local=k<=8?1-damageOf(b,k)*.9:1-damageOf(b,0)*.85;
 const strength=clamp(energy*local,0,1);
 // Lower capacity causes slower, separated bursts instead of a slowed gait.
 const frequency=(25+42*panic)*(.24+.76*strength)*(.83+.30*(.5+.5*Math.sin(seed*1.71)));
 const phase=seed+t*frequency+.45*Math.sin(t*(2.4+k*.19)+seed);
 const gate=.5+.5*Math.sin(t*(2.8+1.7*Math.abs(Math.sin(seed)))+seed*1.37);
 const threshold=(1-strength)*.78;
 const envelope=clamp((gate-threshold)/.24,0,1);
 const activity=strength*(.65+.65*panic)*(strength+(1-strength)*envelope)*coldMotion(b.cold??0)*electricMobility(b.electric);
 return {swing:clamp(lag+activity*(Math.sin(phase)+.22*Math.sin(phase*1.73+seed)),-1.5,1.5),
  flex:clamp(lag*.65+activity*Math.sin(phase+.95),-1.3,1.3)};
}
const visualY=(b:Bug)=>b.y-(b.air?.z??0)*.78;
const liftScale=(b:Bug)=>1+Math.min(.24,(b.air?.z??0)*.005);
export function impactCoverage(b:Bug,x:number,y:number,radius=13){
 const c=Math.cos(b.angle),s=Math.sin(b.angle),scale=b.size/36*liftScale(b);
 return anatomy.map(([cx,cy,rx,ry],k)=>{
  if(lost(b,k)&&(k===0||k>=3))return 0;
  let all=0,covered=0;
  // Fixed deterministic grid integration; hammer radius is in screen CSS pixels.
  for(let ix=-4;ix<=4;ix++)for(let iy=-4;iy<=4;iy++){
   if(ix*ix+iy*iy>16)continue;
   all++;
   const px=(cx+rx*ix/4)*scale,py=(cy+ry*iy/4)*scale*b.shape;
   if(Math.hypot(b.x+px*c-py*s-x,visualY(b)+px*s+py*c-y)<=radius)covered++;
  }
  return covered/all;
 });
}
export function hitBug(b:Bug,x:number,y:number,radius=13){return impactCoverage(b,x,y,radius).some(n=>n>0);}
export function applyLocalImpact(b:Bug,x:number,y:number,radius=13,random:()=>number=Math.random){
 return applyCoverage(b,x,y,radius,impactCoverage(b,x,y,radius),random);
}
function applyCoverage(b:Bug,x:number,y:number,radius:number,coverage:number[],random:()=>number){
 const before=b.damage??Array(9).fill(0) as number[];
 const force=1.12+random()*.19;
 const after=before.map((n,k)=>clamp(n+coverage[k]*force,0,1));
 const delta=after.map((n,k)=>n-before[k]);b.damage=after;
 const detachedHead=before[0]<.82&&after[0]>=.82;
 const detachedLegs=after.map((n,k)=>k>=3&&n>=.82&&before[k]<.82?k:-1).filter(k=>k>=3);
 const lostLegs=after.slice(3).filter(n=>n>=.82).length;
 const weighted=.12*after[0]+.43*after[1]+.30*after[2]+.15*after.slice(3).reduce((a,n)=>a+n,0)/6;
 const dead=after[1]>=.96||weighted>=.69||(after[1]>=.66&&after[2]>=.76)||lostLegs===6;
 // Only major body damage makes the struggle terminal; peripheral injury can persist.
 const fatalRate=Math.max(after[0]>=.82?.8:0,after[1]>.60?(after[1]-.60)*2.8:0,after[2]>.74?(after[2]-.74)*2.8:0,weighted>.48?(weighted-.48)*3:0);
 const total=fatalRate>0?clamp((3.6+random()*2.1)/fatalRate,1.1,8):Infinity;
 const prev=b.injury?.remaining??Infinity;
 const remaining=Math.min(prev,total);
 b.injury={remaining,total:remaining,headless:after[0]>=.82,steer:rand(-4,4),nextTurn:.12};
 frightenBug(b,x,y,radius,true,random);
 return {dead,detachedHead,detachedLegs,delta,coverage,intensity:clamp(delta.reduce((a,n,k)=>a+n*(k<3?1:.24),0)/1.8,.12,1),weighted};
}
// Hammer strikes the glass plane, not the air. A fresh launch has z=0
// until the next physics tick; do not mistake that for renewed contact.
// After a real bounce, a small near-glass tolerance covers low rebounds.
function hammerContact(b:Bug,radius:number){
 const a=b.air;
 return !a||(a.z<=3*radius/13&&(a.bounces>0||(a.z===0&&a.vz<=0)));
}
// Radial impulse in screen space; virtual height is integrated separately from the crawling plane.
export function shockBug(b:Bug,x:number,y:number,radius=13,random:()=>number=Math.random){
 const dx=b.x-x,dy=b.y-y,distance=Math.hypot(dx,dy),range=radius*8.6;
 if(distance>=range||distance<.01)return false;
 const falloff=Math.pow(1-distance/range,1.35);
 if(falloff<.075)return false;
 const massFactor=clamp(Math.pow(29/b.size,1.28),.48,1.65),variation=.88+.24*random();
 const impulse=falloff*massFactor*variation;
 // Vertical lift has a gentler mass response than lateral knockback; even large roaches visibly leave the glass.
 const liftMass=clamp(Math.pow(29/b.size,.48),.78,1.20);
 const lift=Math.sqrt(falloff)*liftMass*variation;
 const angle=Math.atan2(dy,dx)+(random()-.5)*.28;
 const air=b.air??{z:0,vz:0,vx:0,vy:0,spin:0,roll:0,bounces:0};
 air.vx=clamp(air.vx*.65+Math.cos(angle)*360*impulse,-470,470);
 air.vy=clamp(air.vy*.65+Math.sin(angle)*360*impulse,-470,470);
 air.vz=Math.min(350,Math.max(0,air.vz*.45)+345*lift);
 air.spin=(random()-.5)*15*impulse;air.roll=(random()-.5)*9*impulse;air.bounces=0;
 b.air=air;frightenBug(b,x,y,radius,false,random);return true;
}
// Virtual blast pressure falls off separately at each anatomical part.
export function blastBug(b:Bug,x:number,y:number,scale=1,random:()=>number=Math.random){
 const distance=Math.hypot(b.x-x,visualY(b)-y)/scale;
 if(distance>=170)return undefined;
 const angle=distance<.01?b.angle:Math.atan2(b.y-y,b.x-x);
 // Reuse the existing flight integrator, including edge bounce and landing.
 const originX=distance<.01?x-Math.cos(angle)*scale:x;
 const originY=distance<.01?y-Math.sin(angle)*scale:y;
 const airborne=shockBug(b,originX,originY,22*scale,random);
 if(airborne&&b.air){
  b.air.vx=clamp(b.air.vx*1.65,-650*scale,650*scale);
  b.air.vy=clamp(b.air.vy*1.65,-650*scale,650*scale);
  b.air.vz=Math.min(480,b.air.vz*1.35);
  b.air.spin*=1.5;b.air.blast=true;
  b.air.limbTime??=0;b.air.limbSeed??=b.phase+b.palette*.67+b.size*.13;
 }
 if(b.dead)return {airborne};
 const c=Math.cos(b.angle),s=Math.sin(b.angle),size=b.size/36;
 const mass=clamp(Math.pow(32/b.size,.48),.8,1.3);
 const coverage=anatomy.map(([px,py],k)=>{
  if(lost(b,k)&&(k===0||k>=3))return 0;
  const dx=b.x+(px*c-py*b.shape*s)*size-x,dy=visualY(b)+(px*s+py*b.shape*c)*size-y;
  const d=Math.hypot(dx,dy)/scale;
  const pressure=Math.max(0,1-d/102);
  return clamp(Math.pow(pressure,1.2)*1.65*mass*(k>=3?1.25:1)*(.82+random()*.36),0,1);
 });
 if(Math.max(...coverage)<.09){frightenBug(b,x,y,22*scale,false,random);return {airborne};}
 const impact=applyCoverage(b,x,y,22*scale,coverage,random);
 b.deathCause='blast';if(impact.dead)killBug(b);
 return {airborne,impact};
}
function advanceFlight(b:Bug,dt:number,w:number,h:number){
 const a=b.air!;const gravity=680;
 a.z+=a.vz*dt-.5*gravity*dt*dt;a.vz-=gravity*dt;
 const margin=b.size*.32,mx=Math.min(margin,w/2),my=Math.min(margin,h/2);
 let x=b.x+a.vx*dt,y=b.y+a.vy*dt;
 if(x<mx||x>w-mx){a.vx*=-.38;x=clamp(x,mx,w-mx);}
 if(y<my||y>h-my){a.vy*=-.38;y=clamp(y,my,h-my);}
 b.x=x;b.y=y;b.angle+=a.spin*dt;a.roll+=a.spin*dt*.8;
 if(!b.dead&&a.blast)a.limbTime=(a.limbTime??0)+dt;
 b.phase+=dt*35*limbMotion(b);
 const friction=Math.exp(-dt*(a.z>0?.65:12));a.vx*=friction;a.vy*=friction;a.spin*=Math.exp(-dt*2);
 if(a.z<=0){
  a.z=0;
  if(a.vz< -55&&a.bounces<1){a.vz*=-.26;a.vx*=.63;a.vy*=.63;a.bounces++;}
  else{a.vz=0;a.spin*=.25;if(Math.hypot(a.vx,a.vy)<12){if(!b.dead&&!a.blast)b.angle=Math.atan2(a.vy,a.vx);b.air=undefined;if(panicLevel(b)>0)b.flee=Math.max(b.flee,1.8);}}
 }
}
export function electrocuteBug(b:Bug,x:number,y:number,scale=1,random:()=>number=Math.random){
 if(b.dead)return false;
 const distance=Math.hypot(b.x-x,visualY(b)-y)/Math.max(.1,scale);
 if(distance>=52)return false;
 const strength=1-distance/52,e=chargeElectric(b.electric,strength,clamp(34/b.size,.65,1.5),random);b.electric=e;
 frightenBug(b,x,y,13*scale,true);
 if(e.dose>=1){b.deathCause='electric';b.electricalDeath=true;killBug(b);}
 return true;
}
export function advanceBug(b:Bug,dt:number,w:number,h:number){
 dt=clamp(dt,0,.05);
 const burnHeat=advanceBodyBurn(b.burn,dt);
 if(!b.dead&&burnHeat>0){b.thermal=(b.thermal??0)+burnHeat;if(b.thermal>=1.4){b.deathCause='fire';b.thermalDeath=true;killBug(b);}}
 if(b.dead){if(b.air)advanceFlight(b,dt,w,h);return;}
 // Residual liquid travels with the insect and damages it even outside the spray.
 if((b.acidTime??0)>0){const active=Math.min(dt,b.acidTime??0),coat=b.acidCoat??0;b.acidDamage=(b.acidDamage??0)+active*.58*coat;b.acidTime=Math.max(0,(b.acidTime??0)-active);b.acidCoat=b.acidTime>0?Math.max(0,coat*(b.acidTime/(b.acidTime+active))):0;if((b.acidDamage??0)>=BUG_ACID_FATAL){b.deathCause='acid';killBug(b);if(b.air)advanceFlight(b,dt,w,h);return;}}
 if(b.electric)advanceElectric(b.electric,dt);
 if(b.cold){b.cold=Math.max(0,b.cold-dt*.055);if(b.cold>=.92&&!b.air)return;}
 if(b.thermal)b.thermal=Math.max(0,b.thermal-dt*.025);
 if(b.laserSmokeHeat)b.laserSmokeHeat=Math.max(0,b.laserSmokeHeat-dt*.025);
 if((b.electric?.stun??0)>0&&!b.air){if(b.injury){b.injury.remaining=Math.max(0,b.injury.remaining-dt);if(b.injury.remaining<=0){killBug(b);return;}}b.phase+=dt*100;return;}
 b.flee=Math.max(0,b.flee-dt*(b.air?.z? .28:1));
 if(b.air){if(b.injury){b.injury.remaining=Math.max(0,b.injury.remaining-dt);if(b.injury.remaining<=0)killBug(b);}advanceFlight(b,dt,w,h);return;}
 if(b.injury){
  const j=b.injury;j.remaining=Math.max(0,j.remaining-dt);if(j.remaining<=0){killBug(b);return;}
  j.nextTurn-=dt;
  if(j.nextTurn<=0){j.steer=rand(-5,5);j.nextTurn=rand(.12,.42);}
  const energy=Number.isFinite(j.total)?clamp(j.remaining/Math.max(.001,j.total),0,1):1,stop=clamp(j.remaining/.65,0,1);
  const left=[3,4,5].reduce((n,k)=>n+damageOf(b,k),0)/3,right=[6,7,8].reduce((n,k)=>n+damageOf(b,k),0)/3;
  const mobility=crawlCapacity(b),panic=panicLevel(b);
  const erratic=j.headless?1.8:damageOf(b,1)*.8+.28;
  b.angle+=(j.steer*erratic+Math.sin(b.phase*.74)*erratic+(right-left)*4.8)*dt;
  if(!j.headless&&panic>.15&&b.escapeAngle!==undefined){const diff=Math.atan2(Math.sin(b.escapeAngle-b.angle),Math.cos(b.escapeAngle-b.angle));b.angle+=clamp(diff,-2.4*dt,2.4*dt)*panic;}
  const m=b.size*.46,mx=Math.min(m,w/2),my=Math.min(m,h/2);
  const speed=crawlDrive(b)*(.74+.26*Math.abs(Math.sin(b.phase*.4)));
  const x=b.x+Math.cos(b.angle)*speed*dt,y=b.y+Math.sin(b.angle)*speed*dt;
  if(x<mx||x>w-mx)b.angle=Math.PI-b.angle+rand(-.22,.22);
  if(y<my||y>h-my)b.angle=-b.angle+rand(-.22,.22);
  b.x=clamp(x,mx,w-mx);b.y=clamp(y,my,h-my);b.phase+=dt*(18+28*panic)*stop*Math.max(.28,mobility)*(.75+.25*energy)*coldMotion(b.cold??0)*electricMobility(b.electric);
  return;
 }
 if(b.flee>0){b.pause=0;b.untilPause=Math.max(b.untilPause,1);}else{if(b.pause>0){b.pause=Math.max(0,b.pause-dt);return;}b.untilPause-=dt;if(b.untilPause<=0){b.pause=rand(.12,.55);b.untilPause=rand(1.1,4.8);return;}}
 b.turn=clamp(b.turn+rand(-1,1)*dt*4,-1.7,1.7);
 const m=b.size*.62,cx=w/2,cy=h/2;
 if(b.x<m||b.x>w-m||b.y<m||b.y>h-m){
  const target=Math.atan2(cy-b.y,cx-b.x),diff=Math.atan2(Math.sin(target-b.angle),Math.cos(target-b.angle));b.angle+=clamp(diff,-4*dt,4*dt);
 }else{
  b.angle+=b.turn*dt;
  if(panicLevel(b)>.1&&b.escapeAngle!==undefined){const diff=Math.atan2(Math.sin(b.escapeAngle-b.angle),Math.cos(b.escapeAngle-b.angle));b.angle+=clamp(diff,-4*dt,4*dt)*panicLevel(b);}
 }
 const speed=crawlDrive(b)*(.83+.17*Math.sin(b.phase*.31));
 b.x=clamp(b.x+Math.cos(b.angle)*speed*dt,Math.min(m,cx),Math.max(w-m,cx));b.y=clamp(b.y+Math.sin(b.angle)*speed*dt,Math.min(m,cy),Math.max(h-m,cy));b.phase+=dt*(19+27*panicLevel(b))*coldMotion(b.cold??0)*electricMobility(b.electric);
}
function ellipse(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=fill;c.fill();
}
const healthyShells=new Map<number,HTMLCanvasElement>();
function paintHealthyShell(c:CanvasRenderingContext2D,p:ReturnType<typeof frozenPalette>){const body=c.createLinearGradient(0,-8,0,8);body.addColorStop(0,p.edge);body.addColorStop(.20,p.light);body.addColorStop(.4,p.mid);body.addColorStop(.75,p.dark);body.addColorStop(1,p.edge);ellipse(c,-4,0,13,7.2,body);const shield=c.createRadialGradient(8,-2,1,8,0,8);shield.addColorStop(0,p.shield);shield.addColorStop(.55,p.mid);shield.addColorStop(1,p.edge);ellipse(c,8,0,7,6.7,shield);ellipse(c,14,0,4.4,3.8,p.dark);ellipse(c,15,-2.4,1.2,1.1,'#18100c');ellipse(c,15,2.4,1.2,1.1,'#18100c');}
// Native moving skeleton for ordinary crawling bugs. All original leg and
// antenna phase equations are preserved. Exceptional art remains on the
// original renderer until its own visual parity gate passes.
function canNativeBugs(scene:BugScene){if(scene.marks.length||scene.electricSmoke.puffs.length)return false;
 for(const b of scene.bugs){if(b.injury||b.air||b.dead||(b.cold??0)>0||(b.acidCoat??0)>.025||bodyFirePower(b.burn)>0||bodySmokePower(b.burn)>0||(b.electric?.stun??0)>0||electricPower(b.electric)>0||[1,2,3,4,5,6,7,8].some(k=>damageOf(b,k)>0))return false;}
 for(let i=0;i<scene.bugs.length;i++)for(let j=i+1;j<scene.bugs.length;j++){const a=scene.bugs[i],b=scene.bugs[j];if(Math.hypot(a.x-b.x,a.y-b.y)<(a.size+b.size)*1.25)return false;}
 return true;
}
function paintNativeShell(c:CanvasRenderingContext2D,p:ReturnType<typeof frozenPalette>){paintHealthyShell(c,p);c.strokeStyle=p.edge;c.lineWidth=.8;c.beginPath();c.moveTo(3,0);c.quadraticCurveTo(-7,.6,-16,0);c.stroke();c.strokeStyle=p.shield;c.globalAlpha=.24;c.lineWidth=.55;for(const side of [-1,1])for(let i=0;i<4;i++){c.beginPath();c.moveTo(-1-i*3,side*1.5);c.lineTo(-5-i*2.7,side*5.2);c.stroke();}c.globalAlpha=1;}
function nativeBugPass(host:ReturnType<typeof nativeScene>,lines:NativeLines,bugs:readonly Bug[],cssW:number,clock:number){const gl=host.gl,batch=host.modelAtlas,s=390/cssW,h=host.canvas.height/host.canvas.width*390,shadows:ModelPose[]=[],bodies:ModelPose[]=[];
 const shadow=batch.asset('bug-shadow',()=>bakeArt(38,20,19,10,c=>ellipse(c,0,0,17,8,'#000')));
 for(const b of bugs){const scale=b.size/36*s,sy=scale*b.shape,p=frozenPalette(b.palette,0),a=b.angle,C=Math.cos(a),S=Math.sin(a),x=b.x*s,y=visualY(b)*s,transform=(X:number,Y:number):Point=>[x+C*X*scale-S*Y*sy,y+S*X*scale+C*Y*sy],path=(points:Point[],width:number,color:string)=>lines.path(points.map(q=>transform(q[0],q[1])),width*Math.sqrt(scale*sy),ink(parseInt(color.slice(1),16)));
  shadows.push({asset:shadow,x:(b.x+1.5)*s,y:(b.y+2.5)*s,left:-19,top:-10,w:38,h:20,angle:a,sx:scale,sy,alpha:.29});
  for(const side of [-1,1]){for(let i=0;i<3;i++){const X=8-i*8,step=Math.sin(b.phase+i*Math.PI+(side===1?0:Math.PI))*limbMotion(b),knee=X+(i===0?5:i===2?-6:0)+step*3,toe=knee+(i===0?5:-5)+step*2.7;const pts:Point[]=[[X,side*3],[knee,side*9],[toe,side*(14+step*1.8)]];path(pts,1.6,p.dark);path(pts.slice(0,2),.65,p.leg);}
   const wave=b.phase*.36+clock*.004,motion=limbMotion(b),A:Point=[14,side*2],B:Point=[20,side*(2+Math.sin(wave)*motion*2)],D:Point=[29*b.antenna,side*(8+Math.sin(wave+.8)*motion*4)],E:Point=[36*b.antenna,side*(12+Math.sin(wave+1.2)*motion*5)],pts:Point[]=[];for(let i=0;i<=12;i++){const t=i/12,u=1-t;pts.push([u*u*u*A[0]+3*u*u*t*B[0]+3*u*t*t*D[0]+t*t*t*E[0],u*u*u*A[1]+3*u*u*t*B[1]+3*u*t*t*D[1]+t*t*t*E[1]]);}path(pts,.75,p.dark);
  }
  const asset=batch.asset('bug-body-'+b.palette,()=>bakeArt(40,20,20,10,c=>paintNativeShell(c,p)));bodies.push({asset,x,y,left:-20,top:-10,w:40,h:20,angle:a,sx:scale,sy});
 }
 batch.draw(shadows,390,h);lines.draw(390,h,390/host.canvas.width);batch.draw(bodies,390,h);
}
function drawBug(c:CanvasRenderingContext2D,b:Bug){
 const z=b.air?.z??0,scale=b.size/36;
 c.save();c.translate(b.x+1.5+z*.20,b.y+2.5+z*.16);c.rotate(b.angle);c.scale(scale*(1+z*.006),scale*b.shape*(1+z*.006));
 c.globalAlpha=.29/(1+z*.017);c.shadowColor='rgba(0,0,0,.4)';c.shadowBlur=z*.13;ellipse(c,0,0,17,8,'#000');c.restore();
 c.save();c.translate(b.x,visualY(b));c.rotate(b.angle+((b.electric?.stun??0)>0?Math.sin((b.electric?.clock??0)*72)*.045:0)+(b.injury&&!b.dead&&!b.air?.blast?Math.sin(b.phase*1.3)*.09*limbMotion(b):0));
 const tilt=b.air?1-.30*Math.abs(Math.sin(b.air.blast?b.air.roll:b.phase*.23+b.air.roll))*Math.min(1,z/8):1;
 c.scale(scale*liftScale(b),scale*b.shape*liftScale(b)*tilt);const cold=b.cold??0,p=frozenPalette(b.palette,cold);
 c.lineCap='round';c.lineJoin='round';
 for(const side of [-1,1]){
  for(let i=0;i<3;i++){
   const k=(side===-1?3:6)+i;if(lost(b,k))continue;
   const pose=b.air?.blast?airborneLimbPose(b,k):undefined;
   const x=8-i*8,step=pose?.swing??(b.dead?-.34:Math.sin(b.phase+i*Math.PI+(side===1?0:Math.PI))*(1-damageOf(b,k)*.75)*limbMotion(b));
   const flex=pose?.flex??0;
   const knee=x+(i===0?5:i===2?-6:0)+step*3;
   const toe=knee+(i===0?5:-5)+step*2.7+flex*2;
   const kneeY=side*(9+flex*1.4),toeY=side*(14+step*1.8+flex*3);
   c.strokeStyle=p.dark;c.lineWidth=1.6+.35*cold;c.beginPath();c.moveTo(x,side*3);c.lineTo(knee,kneeY);c.lineTo(toe,toeY);c.stroke();
   c.strokeStyle=p.leg;c.lineWidth=.65;c.beginPath();c.moveTo(x,side*3);c.lineTo(knee,kneeY);c.stroke();
  }
  if(!b.injury?.headless){
   c.strokeStyle=cold>.15?p.leg:p.dark;c.lineWidth=.75+.27*cold;c.beginPath();c.moveTo(14,side*2);
   const pose=b.air?.blast?airborneLimbPose(b,side===-1?9:10):undefined;
   const wave=b.dead?0:b.phase*.36+performance.now()*.004;
   const a=pose?pose.swing:Math.sin(wave)*limbMotion(b);
   const m=pose?pose.flex:Math.sin(wave+.8)*limbMotion(b);
   const tip=pose?pose.swing*.55+pose.flex*.45:Math.sin(wave+1.2)*limbMotion(b);
   c.bezierCurveTo(20,side*(2+a*2),29*b.antenna,side*(8+m*4),36*b.antenna,side*(12+tip*5));c.stroke();
  }
 }
 const healthy=!b.injury&&cold===0;
 if(healthy){let sprite=healthyShells.get(b.palette);if(!sprite){sprite=document.createElement('canvas');sprite.width=120;sprite.height=60;const ctx=sprite.getContext('2d')!;ctx.scale(3,3);ctx.translate(20,10);paintHealthyShell(ctx,p);healthyShells.set(b.palette,sprite);}c.drawImage(sprite,-20,-10,40,20);}
 else{
 const body=c.createLinearGradient(0,-8,0,8);body.addColorStop(0,p.edge);body.addColorStop(.20,p.light);body.addColorStop(.4,p.mid);body.addColorStop(.75,p.dark);body.addColorStop(1,p.edge);
 ellipse(c,-4,0,13*(1-damageOf(b,2)*.35),7.2*(1-damageOf(b,2)*.45),body);
 const shield=c.createRadialGradient(8,-2,1,8,0,8);shield.addColorStop(0,p.shield);shield.addColorStop(.55,p.mid);shield.addColorStop(1,p.edge);
 ellipse(c,8,0,(b.injury?.headless?5.2:7)*(1-damageOf(b,1)*.18),6.7*(1-damageOf(b,1)*.42),shield);
 if(!b.injury?.headless){ellipse(c,14,0,4.4,3.8,p.dark);ellipse(c,15,-2.4,1.2,1.1,tintHex('#18100c','#accbd9',cold));ellipse(c,15,2.4,1.2,1.1,tintHex('#18100c','#accbd9',cold));}
 else{ellipse(c,12,0,2.5,3.1,'#765027');ellipse(c,12.7,0,1.35,1.6,'#34261a');}
 }
 if(damageOf(b,1)>.15||damageOf(b,2)>.15){c.strokeStyle=p.edge;c.lineWidth=1.3;c.beginPath();c.moveTo(5,-5);c.lineTo(0,-1);c.lineTo(-2,2);c.lineTo(-7,4);c.stroke();ellipse(c,3,-2,3,1.6,'rgba(159,114,47,.55)');}
 c.strokeStyle=p.edge;c.lineWidth=.8;c.beginPath();c.moveTo(3,0);c.quadraticCurveTo(-7,.6,-16,0);c.stroke();
 c.strokeStyle=p.shield;c.globalAlpha=.24;c.lineWidth=.55;
 for(const side of [-1,1])for(let i=0;i<4;i++){c.beginPath();c.moveTo(-1-i*3,side*1.5);c.lineTo(-5-i*2.7,side*5.2);c.stroke();}
 const coat=b.acidCoat??0;
 if(coat>.025){c.save();c.globalAlpha=coat*.75;ellipse(c,-4,0,12*(1-damageOf(b,2)*.35),6.2*(1-damageOf(b,2)*.45),'#879b40');ellipse(c,8,0,5.5,5.5,'#a4b64f');c.globalAlpha=coat*.7;c.strokeStyle='#e6edac';c.lineWidth=.65;c.beginPath();c.moveTo(-13,-3);c.quadraticCurveTo(-6,-6,1,-3);c.stroke();c.restore();}
 if(cold>.05){
  const parts:[number,number,number,number][]=[[-4,0,13*(1-damageOf(b,2)*.35),7.2*(1-damageOf(b,2)*.45)],[8,0,(b.injury?.headless?5.2:7)*(1-damageOf(b,1)*.18),6.7*(1-damageOf(b,1)*.42)]];
  if(!b.injury?.headless)parts.push([14,0,4.4,3.8]);
  insectFrost.drawCoat(c,cold,b.palette+Math.round(b.size),parts);
  // Frosted shell contour without a painted-on symbol.
  if(cold>.55){c.globalAlpha=(cold-.55)/.45*.65;c.strokeStyle='#e8f7ff';c.lineWidth=.55;for(const [x,y,rx,ry] of parts){c.beginPath();c.ellipse(x,y,rx,ry,0,Math.PI*1.05,Math.PI*1.83);c.stroke();}}
 }
 if(!b.dead&&b.electric&&electricPower(b.electric)>0)paintBodyElectric(c,b.electric,!!b.injury?.headless,[3,4,5,6,7,8].filter(k=>lost(b,k)));
 c.restore();
}
// Sample all variation once per impact. Landed drops never jitter between frames.
export function makeSquash(b:Bug,body:Mark['body']='full',intensity=1,point?:{x:number;y:number},legFragments=0):Mark{
 const pattern=Math.floor(rand(0,4)),direction=rand(0,TAU),spray:Spray[]=[];
 const scale=b.size/36, count=Math.max(3,Math.round(rand(12,25)*Math.sqrt(scale)*(.4+.6*intensity)));
 for(let i=0;i<count;i++){
  const a=pattern===0?rand(0,TAU):pattern===1?direction+rand(-.62,.62):pattern===2?direction+(i%2)*Math.PI+rand(-.52,.52):direction+(i%3)*TAU/3+rand(-.42,.42);
  spray.push({angle:a,distance:rand(13,pattern===1?65:52)*scale*(.45+.55*intensity),radius:rand(.8,3.6)*scale*(.55+.45*intensity),stretch:rand(1.1,3.1),duration:rand(.13,.42),spin:0,rotation:a,kind:'drop',tone:Math.floor(rand(0,3))});
 }
 // Some strikes leave an intact crushed shell; others scatter irregular chitin and leg fragments.
 if(Math.random()<.72*intensity){
  const n=Math.floor(rand(2,7));
  for(let i=0;i<n;i++)spray.push({angle:rand(0,TAU),distance:rand(19,54)*scale,radius:rand(1.5,4.1)*scale,stretch:rand(1.3,2.4),duration:rand(.21,.48),spin:rand(-8,8),rotation:rand(0,TAU),kind:i%3===0?'leg':'shell',tone:i%3});
 }
 for(let n=0;n<legFragments;n++)spray.push({angle:rand(0,TAU),distance:rand(16,46)*scale,radius:rand(2,3.7)*scale,stretch:2.3,duration:rand(.2,.4),spin:rand(-8,8),rotation:rand(0,TAU),kind:'leg',tone:0});
 const head=body==='head',offset=head?b.size*14/36:0;
 return {x:point?.x??b.x+Math.cos(b.angle)*offset,y:point?.y??b.y+Math.sin(b.angle)*offset,angle:b.angle,size:b.size,age:0,palette:b.palette,pattern,spray:body==='collapse'?[]:spray,rim:Array.from({length:16},()=>rand(.65,1.38)),flatten:rand(.42,.67),shift:rand(-3,3),body,death:body==='collapse'?chooseDeath(b.deathCause??'unknown',Math.random,(b.cold??0)>=.92,crawlCapacity(b)):undefined,cold:b.cold,electricalSmoke:body==='collapse'&&!!b.electricalDeath,thermalSmoke:body==='collapse'&&!!b.thermalDeath,burn:body==='collapse'||body==='full'?b.burn:undefined,headless:!!b.injury?.headless,lostLegs:[3,4,5,6,7,8].filter(k=>lost(b,k))};
}
// Each detached fragment follows its own gravity arc and freezes at its landing pose.
export function fragmentPose(f:Spray,age:number,s:number){
 const u=clamp(age/f.duration,0,1),t=u*f.duration;
 const travel=f.ballistic?u:1-Math.pow(1-u,2.4);
 const height=f.ballistic?(f.startHeight??0)*(1-u)+.5*540*t*(f.duration-t):Math.sin(u*Math.PI)*(f.kind==='drop'?2:7)*s;
 return {x:Math.cos(f.angle)*f.distance*travel,y:Math.sin(f.angle)*f.distance*travel+(f.ballistic?(f.startHeight??0):0)-height,rotation:f.rotation+f.spin*u};
}
function drawMark(c:CanvasRenderingContext2D,m:Mark){
 const fade=Math.max(0,Math.min(1,(5-m.age)/1.4)),s=m.size/36,p=palettes[m.palette];
 const grow=.35+.65*(1-Math.pow(1-clamp(m.age/.095,0,1),3));
 c.save();c.translate(m.x,m.y);c.globalAlpha=fade;
 // An asymmetric translucent wet stain expands rapidly under the collapsed shell.
 c.save();c.rotate(m.angle);const stainScale=m.body==='head'?.57:m.body==='stain'?.73:1;c.scale(s*grow*stainScale,s*grow*stainScale);
 c.beginPath();
 for(let j=0;j<m.rim.length;j++){
  const a=j*TAU/m.rim.length,rad=m.rim[j],x=Math.cos(a)*20*rad,y=Math.sin(a)*12*rad;
  if(j===0)c.moveTo(x,y);else c.lineTo(x,y);
 }
 c.closePath();c.fillStyle='rgba(151,118,42,.48)';c.fill();c.strokeStyle='rgba(89,65,25,.34)';c.lineWidth=.75;c.stroke();
 ellipse(c,-3,1,12,6,'rgba(205,176,80,.42)');
 c.restore();
 // Projectiles leave from the point of contact, decelerate and then stay on the glass.
 for(const f of m.spray){
  const u=clamp(m.age/f.duration,0,1),pose=fragmentPose(f,m.age,s);
  c.save();c.translate(pose.x,pose.y);c.rotate(pose.rotation);c.globalAlpha=fade;
  if(f.kind==='drop'){
   const color=['rgba(169,135,47,.76)','rgba(211,181,83,.68)','rgba(105,75,28,.68)'][f.tone];
   ellipse(c,0,0,f.radius*(1+(f.stretch-1)*(1-u*.65)),f.radius*.75,color);
   if(f.radius>1.4)ellipse(c,-f.radius*.35,-f.radius*.28,f.radius*.42,f.radius*.19,'rgba(255,236,167,.45)');
  }else if(f.kind==='shell'){
   const z=f.radius;c.beginPath();c.moveTo(-z*f.stretch,-z*.35);c.lineTo(-z*.25,-z);c.lineTo(z*f.stretch,-z*.25);c.lineTo(z*.65,z*.85);c.lineTo(-z*.7,z*.45);c.closePath();
   c.fillStyle=f.tone===1?p.mid:p.dark;c.fill();c.strokeStyle=p.edge;c.lineWidth=.55;c.stroke();c.strokeStyle=p.light;c.lineWidth=.7;c.beginPath();c.moveTo(-z,-z*.35);c.lineTo(z*.65,-z*.5);c.stroke();
  }else{
   const z=f.radius;c.lineCap='round';c.strokeStyle=p.dark;c.lineWidth=Math.max(.7,z*.34);c.beginPath();c.moveTo(-z*f.stretch,-z*.5);c.lineTo(0,z*.3);c.lineTo(z*f.stretch,z*.7);c.stroke();
  }
  c.restore();
 }
 if(m.body==='stain'){c.restore();return;}
 c.rotate(m.angle);c.scale(s,s);
 if(m.body==='head'){
  ellipse(c,0,0,5,3.2,p.dark);ellipse(c,-1,-1,3,1.5,p.mid);
  for(const side of [-1,1]){c.strokeStyle=p.edge;c.lineWidth=.75;c.beginPath();c.moveTo(2,side*1.4);c.quadraticCurveTo(8,side*3,12,side*7);c.stroke();}
  c.restore();return;
 }
 if(m.death){
  const pose=deathPose(m.death,m.age),roll=Math.cos(pose.roll),belly=roll<0;
  c.translate(0,pose.shake);c.scale(1,Math.max(.28,Math.abs(roll))); 
  const skin=frozenPalette(m.palette,m.cold??0);
  // The visible underside has transverse segments, rather than the dorsal wing seam.
  ellipse(c,-4,0,13,7.2,belly?skin.mid:skin.dark);
  ellipse(c,7,0,m.headless?4.5:6.5,5.7,belly?skin.light:skin.mid);
  if(!m.headless)ellipse(c,14,0,4,3.3,skin.dark);
  c.strokeStyle=skin.edge;c.lineWidth=.65;
  if(belly){for(let j=0;j<5;j++){c.beginPath();c.moveTo(-14+j*4,-4.8);c.quadraticCurveTo(-12+j*4,0,-14+j*4,4.8);c.stroke();}}
  else{c.beginPath();c.moveTo(-16,0);c.quadraticCurveTo(-3,1,5,0);c.stroke();}
  for(const side of [-1,1])for(let j=0;j<3;j++){
   const k=(side===-1?3:6)+j;if(m.lostLegs.includes(k))continue;
   const leg=deathLimb(m.death,m.age,k),root=7-j*7;
   const spread=1-.57*leg.curl,dx=leg.swing*5,dy=leg.flex*4;
   c.strokeStyle=skin.edge;c.lineWidth=1.6;c.lineCap='round';c.beginPath();c.moveTo(root,side*3);c.lineTo(root+3+dx,side*(5+7*spread+dy));c.lineTo(root-4+dx*1.4,side*(7+11*spread+dy*.65));c.lineTo(root+1+dx*.6,side*(5+14*spread+dy));c.stroke();
   c.strokeStyle=skin.leg;c.lineWidth=.65;c.stroke();
  }
  if(!m.headless)for(const side of [-1,1]){
   const a=deathLimb(m.death,m.age,side===-1?9:10);c.strokeStyle=skin.dark;c.lineWidth=.75;c.beginPath();c.moveTo(14,side*2);c.bezierCurveTo(21,side*(3+a.swing*3),28,side*(6+a.flex*5),30-4*pose.curl,side*(9+a.swing*5));c.stroke();
  }
  c.restore();return;
 }
 const collapse=clamp(m.age/.055,0,1);
 c.translate(m.shift*collapse,0);c.scale(1+.18*collapse,1-(1-m.flatten)*collapse);
 ellipse(c,-3,0,13,7,p.dark);ellipse(c,m.headless?5:8,0,m.headless?4.5:6,5,p.mid);
 c.strokeStyle=p.edge;c.lineWidth=1.15;c.beginPath();c.moveTo(-15,-1);c.lineTo(-4,2);c.lineTo(1,-2);c.lineTo(8,1);c.stroke();
 c.strokeStyle=p.dark;c.lineWidth=1.3;
 for(const side of [-1,1])for(let j=0;j<3;j++){if(m.lostLegs.includes((side===-1?3:6)+j))continue;c.beginPath();c.moveTo(7-j*7,side*3);c.lineTo(12-j*10,side*13);c.lineTo(5-j*10,side*19);c.stroke();}
 c.restore();
}
// All real flames share one grouped contact per insect per tick. Smoke alone is harmless.
export type BurnContact={x:number;y:number;radius:number;strength:number};
// One initial pair, no automatic replenishment. Tool selection never changes scene contents.
export class BugScene{
 bugs:Bug[]=[];marks:Mark[]=[];readonly electricSmoke=new ElectricSmokeField();squashed=0;lastImpact=1;strikes=0;shocks=0;
 private sizes:number[]=[];private colors:number[]=[];
 private started=false;
 start(w:number,h:number){
  if(this.started||w<=0||h<=0)return;
  this.started=true;
  const colors=shuffleFive();
  this.bugs.push(spawnBug(w,h,4,colors[0],{x:w*.28,y:h*.36}),spawnBug(w,h,0,colors[1],{x:w*.72,y:h*.65}));
 }
 private add(w:number,h:number,point?:{x:number;y:number}){
  if(!this.sizes.length)this.sizes=shuffleFive();
  if(!this.colors.length)this.colors=shuffleFive();
  const b=spawnBug(w,h,this.sizes.pop()!,this.colors.pop()!,point);this.bugs.push(b);return b;
 }
 place(x:number,y:number,w:number,h:number){return this.add(w,h,{x,y});}
 placeRandom(w:number,h:number,visibleHeight=h){
  if(w<=0||h<=0||visibleHeight<=0)return;
  // Same size/color rotation as manual placement; keep the initial insect
  // inside the visible screen rather than underneath the open tool menu.
  return this.add(w,Math.min(h,visibleHeight));
 }
 strike(x:number,y:number,random:()=>number=Math.random,radius=13,weapon:'hammer'|'smg'|'drill'='hammer'){
  let hit=-1,best=Infinity;
  for(let i=0;i<this.bugs.length;i++){
   const b=this.bugs[i];
   if(weapon==='hammer'&&!hammerContact(b,radius))continue;
   const distance=Math.hypot(b.x-x,visualY(b)-y);
   if(distance<best&&hitBug(b,x,y,radius)){hit=i;best=distance;}
  }
  const direct=hit>=0?this.bugs[hit]:undefined;
  // Every hammer contact, including a hit on another insect, transfers a radial impulse.
  for(const b of this.bugs)if(b!==direct){if(weapon==='drill')frightenBug(b,x,y,13,false,random);else if((weapon!=='hammer'||hammerContact(b,radius))&&shockBug(b,x,y,radius,random))this.shocks++;else frightenBug(b,x,y,weapon==='smg'?13:radius,false,random);}
  if(hit>=0){
   const b=this.bugs[hit];
   if(b.dead){this.strikes++;this.lastImpact=.45;this.marks.push(makeSquash(b,'stain',.45,{x,y},0));return true;}
   const result=applyLocalImpact(b,x,y,radius,random);
   this.lastImpact=result.intensity;this.strikes++;
   b.deathCause=weapon==='smg'?'gun':weapon==='drill'?'mechanical':'hammer';
   if(result.dead){this.bugs.splice(hit,1);if(weapon==='hammer')this.marks.push(makeSquash(b,'full',Math.max(.6,result.intensity),undefined,result.detachedLegs.length));else{killBug(b);const mark=makeSquash(b,'collapse');mark.spray=makeSquash(b,'full',Math.max(.6,result.intensity),undefined,result.detachedLegs.length).spray;this.marks.push(mark);}this.squashed++;}
   else{
    this.marks.push(makeSquash(b,result.detachedHead?'head':'stain',result.intensity,result.detachedHead?undefined:{x,y},result.detachedLegs.length));
    b.angle+=rand(-.6,.6);
   }
  }else{
   // Repeated blows on a collapsed body can break it into smaller fragments.
   const corpse=this.marks.find(m=>(m.body==='full'||m.body==='collapse')&&Math.hypot(m.x-x,m.y-y)<m.size*.32+radius);
   if(corpse){
    corpse.body='stain';corpse.death=undefined;corpse.age=0;
    const debris=spawnBug(1,1,2,corpse.palette,{x:0,y:0});
    debris.x=corpse.x;debris.y=corpse.y;debris.size=corpse.size;debris.angle=corpse.angle;
    this.marks.push(makeSquash(debris,'stain',.45,{x,y},2));
    this.lastImpact=.45;this.strikes++;return true;
   }
  }
  return hit>=0;
 }
 field(kind:'laser'|'flamethrower'|'freeze'|'acid',x:number,y:number,radius:number,amount:number){
  let affected=0;
  for(const b of this.bugs){if(b.dead)continue;const d=Math.hypot(b.x-x,visualY(b)-y);if(d>radius+b.size*.3)continue;affected++;const dose=amount*Math.max(.18,1-d/(radius+b.size*.3));
   if(kind==='freeze'){extinguishBody(b.burn);b.cold=clamp((b.cold??0)+dose*1.6,0,1);b.thermal=Math.max(0,(b.thermal??0)-dose*.5);}
   else if(kind==='acid'){frightenBug(b,x,y,radius,true);b.acidCoat=clamp((b.acidCoat??0)+dose*1.8,0,1);b.acidTime=BUG_ACID_DURATION;b.acidDamage=(b.acidDamage??0)+dose*1.05;if(b.acidDamage>=BUG_ACID_FATAL){b.deathCause='acid';if(killBug(b))this.squashed++;}}
   else {if(kind==='flamethrower')b.burn=igniteBody(b.burn);else b.laserSmokeHeat=(b.laserSmokeHeat??0)+dose*2;this.applyHeat(b,x,y,radius,dose*(kind==='laser'?2:1.25),dose,kind==='laser'?'laser':'fire');}
  }return affected;
 }
 private applyHeat(b:Bug,x:number,y:number,radius:number,heat:number,dose:number,cause:DeathCause='fire'){
  if(b.dead)return;
  frightenBug(b,x,y,radius,true);b.cold=Math.max(0,(b.cold??0)-dose*2);b.thermal=(b.thermal??0)+heat;
  if(b.thermal>=1.4){b.deathCause=cause;b.thermalDeath=true;if(killBug(b))this.squashed++;}
 }
 burnSources(sources:readonly BurnContact[],amount:number){
  if(!sources.length||amount<=0)return 0;
  let affected=0;
  for(const b of this.bugs){if(b.dead)continue;let strongest:BurnContact|undefined,weight=0;
   for(const s of sources){const r=s.radius+b.size*.3,d=Math.hypot(b.x-s.x,visualY(b)-s.y);
    if(d>=r)continue;const f=(1-d/r)*clamp(s.strength,0,1);if(f>weight){weight=f;strongest=s;}}
   if(strongest){const dose=amount*weight;b.burn=igniteBody(b.burn);this.applyHeat(b,strongest.x,strongest.y,strongest.radius,dose*1.25,dose);affected++;}
  }
  return affected;
 }
 electrocute(x:number,y:number,scale=1){let affected=0;for(const b of this.bugs){if(electrocuteBug(b,x,y,scale)){affected++;if(b.dead)this.squashed++;}else releaseElectric(b.electric);}return affected;}
 releaseElectric(){for(const b of this.bugs)releaseElectric(b.electric);}
 blast(x:number,y:number,scale=1,random:()=>number=Math.random){
  let affected=0;
  for(let i=this.bugs.length-1;i>=0;i--){
   const b=this.bugs[i],wasDead=!!b.dead,result=blastBug(b,x,y,scale,random);
   if(!result)continue;
   if(result.airborne)this.shocks++;
   const hit=result.impact;
   if(!hit)continue;
   if(b.dead&&!wasDead)this.squashed++;
   affected++;this.strikes++;this.lastImpact=hit.intensity;
   const mark=makeSquash(b,'stain',hit.intensity,{x:b.x,y:visualY(b)},hit.detachedLegs.length);
   const direction=Math.atan2(b.y-y,b.x-x);
   // Send detached insect fragments away from the explosion, not just along the hammer splash.
   for(const p of mark.spray){p.angle=direction+(random()-.5)*2.4;p.distance*=p.kind==='drop'?1.5:2.8;p.duration*=p.kind==='drop'?1.2:1.65;}
   if(hit.detachedHead){mark.spray.push({angle:direction+(random()-.5),distance:100*scale,radius:Math.max(2,b.size*.11),stretch:1.5,duration:.55,spin:10,rotation:b.angle,kind:'shell',tone:1});}
   for(const p of mark.spray)if(p.kind!=='drop'){p.ballistic=true;p.startHeight=(b.air?.z??0)*.78;}
   this.marks.push(mark);
   if(b.dead&&!b.air){this.bugs.splice(i,1);this.marks.push(makeSquash(b,'collapse'));}
  }
  return affected;
 }
 advance(dt:number,w:number,h:number){
  this.electricSmoke.step(dt);
  // Existing marks advance once; a newly landed burning insect transfers its
  // exact remaining flame/smoke timer, without a second update that frame.
  for(const m of this.marks){
   const previous=m.age;m.age+=dt;advanceDeath(m,previous,w,h);advanceBodyBurn(m.burn,dt);
   const strength=Math.max(bodySmokePower(m.burn),m.electricalSmoke||m.thermalSmoke&&!m.burn?corpseSmokeStrength(m.age):0);
   this.electricSmoke.emit(m,m.x,m.y,m.size,strength,dt);
  }
  for(let i=this.bugs.length-1;i>=0;i--){
   const b=this.bugs[i],wasDead=!!b.dead;advanceBug(b,dt,w,h);if(b.dead&&!wasDead)this.squashed++;
   if(b.dead&&!b.air){this.bugs.splice(i,1);this.marks.push(makeSquash(b,'collapse'));}
   else{const strength=Math.max(bodySmokePower(b.burn),b.dead?(b.electricalDeath||b.thermalDeath&&!b.burn?1:0):Math.max(livingSmokeStrength(b.electric?.dose??0),thermalSmokeStrength(b.burn?b.laserSmokeHeat??0:b.thermal??0)));this.electricSmoke.emit(b,b.x,visualY(b),b.size,strength,dt);}
  }
  // Avoid a one-frame overstay at the exact five-second boundary (100 × .05).
  this.marks=this.marks.filter(m=>m.age<5-1e-8);
 }
 reset(){this.bugs=[];this.marks=[];this.electricSmoke.reset();this.squashed=0;this.strikes=0;this.shocks=0;this.lastImpact=1;this.sizes=[];this.colors=[];}
}
export function createBugMode(game:HTMLElement,nav:HTMLElement){
 const overlay=document.createElement('canvas');overlay.id='bug-overlay';overlay.hidden=true;overlay.style.display='none';overlay.setAttribute('aria-hidden','true');
 Object.assign(overlay.style,{pointerEvents:'none',zIndex:'1',position:'absolute',inset:'0'});
 const impact=game.querySelector<HTMLElement>('#impact-overlay');
 if(impact){game.insertBefore(overlay,impact);impact.style.zIndex='1';}else game.append(overlay);
 const c=overlay.getContext('2d');
 const button=nav.querySelector<HTMLButtonElement>('#bugs')!;
 const hammer=nav.querySelector<HTMLButtonElement>('#hammer')!;
 const host=nativeScene(game.querySelector<HTMLCanvasElement>('#screen')!);let nativeLines:NativeLines|undefined;
 let selected=false,frame=0,last=0,w=0,h=0,wakeMain:(()=>void)|undefined;
 const scene=new BugScene();
 function resize(){
  const nw=game.clientWidth,nh=game.clientHeight,ratio=renderRatio(nw,nh,'model');
  if(nw!==w||nh!==h){for(const b of [...scene.bugs,...scene.marks]){b.x*=nw/Math.max(1,w);b.y*=nh/Math.max(1,h);}scene.electricSmoke.resize(nw/Math.max(1,w),nh/Math.max(1,h));w=nw;h=nh;}
  const pw=Math.round(w*ratio),ph=Math.round(h*ratio);
  if(overlay.width!==pw||overlay.height!==ph){overlay.width=pw;overlay.height=ph;}
  c?.setTransform(ratio,0,0,ratio,0,0);
 }
 function report(){overlay.dataset.active=String(scene.bugs.length);overlay.dataset.squashed=String(scene.squashed);overlay.dataset.deadAirborne=String(scene.bugs.filter(b=>b.dead&&b.air).length);overlay.dataset.strikes=String(scene.strikes);overlay.dataset.stunned=String(scene.bugs.filter(b=>!b.dead&&(b.electric?.stun??0)>0).length);overlay.dataset.electricSmoke=String(scene.electricSmoke.puffs.length);overlay.dataset.burnSmoke=String(scene.electricSmoke.puffs.length);overlay.dataset.deathAnimations=JSON.stringify(scene.marks.filter(m=>m.death).map(m=>({kind:m.death!.kind,age:m.age,duration:m.death!.duration,activity:deathPose(m.death!,m.age).activity,x:m.x,y:m.y})));overlay.dataset.burning=String([...scene.bugs,...scene.marks].filter(b=>bodyFirePower(b.burn)>0).length);overlay.dataset.afterFireSmoke=String([...scene.bugs,...scene.marks].filter(b=>!bodyFirePower(b.burn)&&bodySmokePower(b.burn)>0).length);overlay.dataset.charged=String(scene.bugs.filter(b=>!b.dead&&electricPower(b.electric)>0).length);overlay.dataset.shocks=String(scene.shocks);overlay.dataset.airborne=String(scene.bugs.filter(b=>b.air&&b.air.z>.5).length);overlay.dataset.injured=String(scene.bugs.filter(b=>b.injury).length);overlay.dataset.headless=String(scene.bugs.filter(b=>b.injury?.headless).length);overlay.dataset.spray=String(scene.marks.reduce((n,m)=>n+m.spray.filter(f=>f.kind==='drop').length,0));overlay.dataset.fragments=String(scene.marks.reduce((n,m)=>n+m.spray.filter(f=>f.kind!=='drop').length,0));overlay.dataset.bursts=JSON.stringify(scene.marks.map(m=>({pattern:m.pattern,age:m.age,drops:m.spray.filter(f=>f.kind==='drop').length,fragments:m.spray.filter(f=>f.kind!=='drop').length})));overlay.dataset.targets=JSON.stringify(scene.bugs.map(b=>[Math.round(b.x),Math.round(visualY(b))]));overlay.dataset.variants=JSON.stringify(scene.bugs.map(b=>({size:b.size,color:palettes[b.palette].name,dead:!!b.dead,limbMotion:limbMotion(b),injured:!!b.injury,headless:!!b.injury?.headless,angle:b.angle,shape:b.shape,height:b.air?.z??0,panic:panicLevel(b),capacity:crawlCapacity(b),drive:crawlDrive(b),baseSpeed:b.speed,ground:[b.x,b.y],electricAfter:b.electric?.after??0,electricPower:electricPower(b.electric),electricMobility:electricMobility(b.electric),thermal:b.thermal??0,burnRemaining:b.burn?.remaining??0,burnSmokeRemaining:b.burn?.smoke??0,damage:b.damage??Array(9).fill(0)})));if(selected)game.dataset.mode='bugs';else if(!game.dataset.mode||game.dataset.mode==='bugs')game.dataset.mode='hammer';}
 function visibility(on:boolean){overlay.hidden=!on;overlay.style.display=on?'block':'none';}
 function wake(){if(!frame&&c){last=0;frame=1;}wakeMain?.();}
 function reset(){frame=0;last=0;scene.reset();host.setBugs(undefined);host.nativeObjects=true;c?.clearRect(0,0,w,h);visibility(false);report();}
 function tick(ms:number){
  if(!c){frame=0;return;}
  resize();const dt=last?Math.max(0,Math.min(.05,(ms-last)/1000)):0;last=ms;
  scene.advance(dt,w,h);
  host.nativeObjects=canNativeBugs(scene);if(host.nativeObjects){if(!overlay.hidden)c.clearRect(0,0,w,h);visibility(false);overlay.dataset.renderer='native-skeleton';host.setBugs(()=>{nativeLines??=new NativeLines(host.gl);nativeBugPass(host,nativeLines,scene.bugs,w,ms);});}
  else{host.setBugs(undefined);visibility(true);overlay.dataset.renderer='legacy-complex';c.clearRect(0,0,w,h);for(const m of scene.marks)drawMark(c,m);for(const b of scene.bugs)drawBug(c,b);for(const m of scene.marks)paintBodyBurn(c,m.burn,m.x,m.y,m.size,m.angle);for(const b of scene.bugs)paintBodyBurn(c,b.burn,b.x,visualY(b),b.size*liftScale(b),b.angle);scene.electricSmoke.draw(c);}report();
  if(scene.bugs.length||scene.marks.length||scene.electricSmoke.puffs.length)frame=1;else{frame=0;visibility(false);host.setBugs(undefined);host.nativeObjects=true;}
 }
 function setActive(on:boolean){
  selected=on;
  hammer.setAttribute('aria-pressed',String(!on));button.setAttribute('aria-pressed',String(on));
  report();
 }
 function place(x:number,y:number){if(!c)return;resize();scene.place(x,y,w,h);report();wake();}
 function placeRandom(){if(!c||!selected)return;resize();const r=game.getBoundingClientRect(),dock=nav.getBoundingClientRect();const visible=nav.hidden?h:Math.max(0,Math.min(h,(dock.top-r.top)*h/Math.max(1,r.height)));const b=scene.placeRandom(w,h,visible);if(b){report();wake();}return b;}
 function strike(x:number,y:number,weapon:'hammer'|'smg'|'drill'='hammer'){resize();const hit=scene.strike(x,y,Math.random,(weapon==='smg'?4.5:weapon==='drill'?6:13)*w/390,weapon);report();if(hit||scene.bugs.some(b=>b.air))wake();return hit;}
 function field(kind:'laser'|'flamethrower'|'freeze'|'acid',x:number,y:number,radius:number,amount:number){resize();const n=scene.field(kind,x,y,radius,amount);if(n){report();wake();}return n;}
 function burnSources(sources:readonly BurnContact[],amount:number){resize();const n=scene.burnSources(sources,amount);if(n){report();wake();}return n;}
 function electrocute(x:number,y:number){resize();const affected=scene.electrocute(x,y,w/390);report();if(affected)wake();return affected;}
 function blast(x:number,y:number){resize();const affected=scene.blast(x,y,w/390);report();if(affected||scene.bugs.some(b=>b.air))wake();return affected;}
 resize();if(c){scene.start(w,h);if(scene.bugs.length)wake();}
 report();return {button,hammer,setWake(fn:()=>void){wakeMain=fn;},advance(ms:number){if(frame)tick(ms);},get animating(){return !!frame;},setActive,place,placeRandom,strike,blast,burnSources,electrocute,releaseElectric(){scene.releaseElectric();report();},field,reset,get active(){return selected;},get impactStrength(){return scene.lastImpact;}};
}
