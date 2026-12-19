import {materialProfiler as mp} from './material-profiler.ts';
import type {Feedback} from './bug-audio.ts';
import {RemainsComposite} from './engine-native/remains-composite.ts';
import type {RemainsBase} from './engine-native/scene.ts';
import {RemainsBatch,RemainsList} from './engine-native/remains.ts';
import {DropBatch} from './engine-native/drops.ts';
import {fly,height,reachable,wingHealth} from './flight.ts';
import {hitPose,localPose,posture,shell} from './posture.ts';
import {chitin} from './fauna-art.ts';
import {updateHold,Ecology,allies,retaliation,type Mind} from './ecology.ts';
import {traits,roach,selectSpecies,type BirthSource,type Species} from './creatures.ts';
import {DamageEngine,type Attack,type Origin,type Result,type Fatality} from './attack.ts';
import {cooldown,decide,enter,panic,population,seek,trailingReach,type Escape} from './bug-escape.ts';
import type {ThroughCoverage} from './through-coverage.ts';
import {ElectricSmokeField,livingSmokeStrength,thermalSmokeStrength,corpseSmokeStrength} from './bug-electric-smoke.ts';
import {chargeElectric,advanceElectric,releaseElectric,electricMobility,electricPower,bodyArcPaths,type ElectricState} from './bug-electric.ts';
import {igniteBody,advanceBodyBurn,extinguishBody,bodyFirePower,bodySmokePower,bodyFlameTexture,type BodyBurn} from './bug-burn.ts';
import {chooseDeath,deathPose,deathLimb,advanceDeath,type DeathAnimation,type DeathCause} from './bug-death.ts';
import {frostTexture,FROST_VARIANTS} from './freeze-effects.ts';
import {renderRatio,renderSize} from './resolution.ts';
import {nativeScene} from './engine-native/scene.ts';
import {NativeLines} from './engine-native/lines.ts';
import {bakeArt,type ModelPose} from './engine-native/models.ts';
import {NativeShapes,ink,type Ink,type Point} from './engine-native/shapes.ts';
import {BROOD_CAUSES,broodPlan,type BroodChild} from './bug-brood.ts';
import {infestationConfig} from './infestation-config.ts';
// Persistent crawling insects, independent of selected tool. Coordinates are CSS pixels.
export const palettes=[
 {name:'amber',light:'#bc824c',mid:'#89512b',dark:'#4d2916',edge:'#2c170d',shield:'#d2a168',leg:'#a66e40'},
 {name:'chestnut',light:'#9b593b',mid:'#713820',dark:'#3d2116',edge:'#24150f',shield:'#b97a50',leg:'#955e39'},
 {name:'dark-brown',light:'#76513d',mid:'#513323',dark:'#302017',edge:'#1c130e',shield:'#926b4b',leg:'#78543a'},
 {name:'near-black',light:'#504139',mid:'#352822',dark:'#211916',edge:'#140f0d',shield:'#74604f',leg:'#634c38'},
 {name:'reddish',light:'#b26a41',mid:'#803c24',dark:'#4b2318',edge:'#2b170e',shield:'#c78b56',leg:'#a76039'}
] as const;
type Emergence={compression?:number;squeezing?:boolean;reverse?:boolean;x:number;y:number;nx:number;ny:number;age:number;duration:number};
export type BugEvents={
 generation?:number;
 death:(x:number,y:number,event?:Fatality)=>void;
 brood:(children:readonly BroodChild[],palette:number,x:number,y:number,parentSize:number)=>void;
};
type Flight={jump?:boolean;z:number;vz:number;vx:number;vy:number;spin:number;roll:number;bounces:number;blast?:boolean;limbTime?:number;limbSeed?:number};
export type Bug={band?:number;repellent?:boolean;scentWait?:number;repelled?:number;flightTime?:number;curl?:number;jumpWait?:number;rollSpeed?:number;trail?:{x:number;y:number;life:number}[];held?:{by:Bug;left:number};strike?:number;doses?:{amount:number;by:Bug;origin?:Origin;competition?:boolean}[];hover?:number;mind?:Mind;venom?:number;birth?:BirthSource;species?:Species;team?:string;fatalOrigin?:Origin;fireOrigin?:Origin;acidOrigin?:Origin;wounds?:number;id?:number;escape?:Escape;alarm?:boolean;rest?:number;decision?:number;x:number;y:number;angle:number;turn:number;speed:number;size:number;phase:number;flee:number;fear?:number;escapeAngle?:number;palette:number;pause:number;untilPause:number;shape:number;antenna:number;dead?:boolean;deathAt?:{x:number;y:number};emergence?:Emergence;deathCause?:DeathCause;cold?:number;thermal?:number;laserSmokeHeat?:number;burn?:BodyBurn;acidCoat?:number;acidTime?:number;acidDamage?:number;electric?:ElectricState;electricalDeath?:boolean;thermalDeath?:boolean;air?:Flight;damage?:number[];injury?:{remaining:number;total:number;headless:boolean;steer:number;nextTurn:number}};
type Spray={angle:number;distance:number;radius:number;stretch:number;duration:number;spin:number;rotation:number;kind:'drop'|'shell'|'leg';tone:number;ballistic?:boolean;startHeight?:number};
type Mark={species?:Species;x:number;y:number;angle:number;size:number;age:number;palette:number;pattern:number;spray:Spray[];rim:number[];flatten:number;shift:number;body:'full'|'head'|'stain'|'collapse';headless:boolean;lostLegs:number[];electricalSmoke?:boolean;thermalSmoke?:boolean;burn?:BodyBurn;death?:DeathAnimation;cold?:number};
const TAU=Math.PI*2;
const rand=(a:number,b:number)=>a+Math.random()*(b-a);
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
// iOS Home Indicator avoidance is a movement policy, not a smaller material world.
export const IOS_BUG_BOTTOM_INSET=40; // CSS pixels, tune on device.
export function bugBottomLimit(b:Bug,h:number,inset:number){
 return Math.max(h/2,h-inset-Math.max(b.size*.62,b.size*b.antenna));
}
// Preserve real hole positions and physical impulses. On ordinary movement,
// steer upward without teleporting an insect that just emerged or landed.
function avoidBottom(b:Bug,y:number,speed:number,dt:number,limit:number){
 if(b.y>limit){b.angle=-Math.PI/2;return Math.max(limit,b.y-speed*dt);}
 if(y>=limit){b.angle=-Math.PI/2;return limit;}
 return y;
}

const coldPaletteCache=new Map<number,{name:string;light:string;mid:string;dark:string;edge:string;shield:string;leg:string}>();
function tintHex(a:string,b:string,f:number){const x=parseInt(a.slice(1),16),y=parseInt(b.slice(1),16);const mix=(shift:number)=>Math.round(((x>>shift)&255)*(1-f)+((y>>shift)&255)*f);return '#'+((mix(16)<<16)|(mix(8)<<8)|mix(0)).toString(16).padStart(6,'0');}
export function frozenPalette(index:number,cold:number){const p=palettes[index],level=Math.round(clamp(cold,0,1)*16);if(!level)return p;const key=index*17+level;let result=coldPaletteCache.get(key);if(result)return result;const f=Math.pow(level/16,.82);result={name:p.name,light:tintHex(p.light,'#f1f9fc',f),mid:tintHex(p.mid,'#c8e3ef',f),dark:tintHex(p.dark,'#a3c6d7',f),edge:tintHex(p.edge,'#789eb3',f),shield:tintHex(p.shield,'#f4fbff',f),leg:tintHex(p.leg,'#d8eff8',f)};coldPaletteCache.set(key,result);return result;}
export const BUG_ACID_DURATION=2.8,BUG_ACID_FATAL=1.4;
export function acidMobility(b:Bug){return clamp(1-(b.acidDamage??0)*.42-(b.acidCoat??0)*.20,.24,1);}
export function coldMotion(cold:number){return cold>=.92?0:Math.pow(Math.max(0,1-cold/.92),1.2);}
const bands=[[17,23],[24,30],[31,36],[37,42],[43,49]] as const;
export function spawnBug(w:number,h:number,band=Math.floor(rand(0,bands.length)),palette=Math.floor(rand(0,palettes.length)),point?:{x:number;y:number},species:Species=roach,role?:Species['role']):Bug{
 if(species.soldier&&(role?role==='soldier':Math.random()<(band<2?.18:band===4?.39:.245)))species=species.soldier;
 const [lo,hi]=bands[band],size=rand(lo,hi)*species.length,m=size*.65;
 const x=point?clamp(point.x,0,w):rand(Math.min(m,w/2),Math.max(w/2,w-m));
 const y=point?clamp(point.y,0,h):rand(Math.min(m,h/2),Math.max(h/2,h-m));
 return {band,species,repellent:species.spiral&&Math.random()<.30,x,y,angle:rand(-Math.PI,Math.PI),turn:rand(-1,1),speed:rand(36,79)*(1.15-size/150)*species.speed,size,phase:rand(0,TAU),flee:0,palette,pause:0,untilPause:rand(.8,4),shape:rand(.85,1.12),antenna:species.id==='bed_bug' ? .59:species.antenna?rand(.85,1.2):species.id==='scorpion'?.78:.53};
}
function shuffleFive(){
 const order=[0,1,2,3,4];for(let i=order.length-1;i>0;i--){const j=Math.floor(rand(0,i+1));[order[i],order[j]]=[order[j],order[i]];}
 return order;
}
// Anatomy is measured in the same local coordinates as the drawn insect.
export const PARTS=['head','thorax','abdomen','leftFront','leftMiddle','leftRear','rightFront','rightMiddle','rightRear'] as const;
const damageOf=(b:Bug,k:number)=>b.damage?.[k]??0;
const lost=(b:Bug,k:number)=>damageOf(b,k)>=.82;
// Fear determines desired speed; anatomical capacity independently limits actual speed.
export function panicLevel(b:Bug){if(b.dead)return 0;return clamp((b.fear??1)*Math.min(1,b.flee/1.6),0,1);}
export function crawlCapacity(b:Bug){
 const rig=traits(b);
 const legs=rig.limbs.reduce((n,k)=>n+(lost(b,k)?1:damageOf(b,k)*.8),0)/Math.max(1,rig.limbs.length);
 const left=rig.left.filter(k=>lost(b,k)).length,right=rig.right.filter(k=>lost(b,k)).length;
 const tissue=rig.segmented&&b.damage?1-.55*Math.max(0,...b.damage.slice(3+rig.limbs.length)):1;
 return clamp(tissue*(1-legs*.82)*(1-damageOf(b,1)*.70)*(1-damageOf(b,2)*.42)*(1-Math.abs(left-right)*.10),.035,1);
}
export function crawlDrive(b:Bug){
 if(b.dead||((b.electric?.stun??0)>0))return 0;
 const recovery=electricMobility(b.electric),panic=recovery<1?0:panicLevel(b),stop=b.injury?clamp(b.injury.remaining/.85,0,1):1;
 return (traits(b).wings ? .28+.72*wingHealth(b):1)*((b.rollSpeed??0)+b.speed*(traits(b).curlShell?1-.96*(b.curl??0):1))*(b.held ? .09:1)*(1-.45*(b.wounds??0))*(1+2.1*panic)*crawlCapacity(b)*stop*coldMotion(b.cold??0)*acidMobility(b)*recovery;
}
export function frightenBug(b:Bug,x:number,y:number,radius=13,direct=false,random:()=>number=Math.random){
 if(b.dead)return false;
 const distance=Math.hypot(b.x-x,b.y-y),range=radius*15;
 if(!direct&&distance>=range)return false;
 const alarm=direct?1:Math.max(.16,Math.pow(1-distance/range,.65));
 const duration=direct?4.4+random()*1.8:2.3+alarm*2.4+random()*.7;
 b.alarm=true;
 b.fear=Math.max(panicLevel(b),alarm);b.flee=Math.max(b.flee,duration);b.pause=0;
 if(distance>.01)b.escapeAngle=Math.atan2(b.y-y,b.x-x);
 else b.escapeAngle=b.angle+(random()-.5)*1.5;
 return true;
}
// Life is independent of ballistic motion. A corpse may still rotate and bounce.
export function killBug(b:Bug){
 if(b.dead)return false;
 leaveOutlet(b);if(!hidden(b))b.escape=undefined;b.deathAt={x:b.x,y:visualY(b)};b.dead=true;b.flee=0;b.fear=0;b.escapeAngle=undefined;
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
const visualY=(b:Bug)=>b.y-(b.air?.z??0)*.78-(b.hover??0);
const liftScale=(b:Bug)=>1+Math.min(.24,(b.air?.z??0)*.005);
const hidden=(b:Bug)=>b.escape?.state==='hidden';
function visibleAt(b:Bug,x:number,y:number){
 const e=b.emergence;
 return !hidden(b)&&(!e||(x-e.x)*e.nx+(y-e.y)*e.ny>=0);
}
function leaveOutlet(b:Bug){
 const e=b.emergence;
 if(!e)return;
 if(!visibleAt(b,b.x,b.y)){b.x=e.x;b.y=e.y;}
 b.emergence=undefined;
 cooldown(b);
}
function enterBackwards(b:Bug,e:Emergence,dt:number){
 e.age=Math.max(0,e.age-dt);
 const d=(b.antenna-(b.antenna+trailingReach(b))*e.age/e.duration)*b.size;
 b.x=e.x+e.nx*d;b.y=e.y+e.ny*d;
 if(!e.age)leaveOutlet(b);
}
function emergencePosition(b:Bug,e:Emergence){
 const tail=trailingReach(b);
 const progress=clamp(e.age/e.duration,0,1);
 const nose=b.antenna;
 const travel=(progress*(nose+tail)-nose)*b.size;
 b.x=e.x+e.nx*travel;b.y=e.y+e.ny*travel;
}
const bodyShape=(b:Bug)=>b.shape*(1-(b.emergence?.compression??0));
export function squeezePose(b:Bug,x:number,y:number,angle:number,u:number,age:number){
 const e=b.emergence!,c=infestationConfig.growth;
 const wave=age*c.struggleHz*Math.PI*2;
 e.x=x;e.y=y;e.nx=Math.cos(angle);e.ny=Math.sin(angle);e.squeezing=true;
 b.angle=angle+Math.sin(wave)*c.twist;
 e.compression=c.compression*Math.sin(Math.PI*u)*(.75+.25*Math.cos(wave));
 // Approach the clip plane antennae first. Keep the abdomen below the lip.
 const push=Math.min(1,u*2)*(b.antenna-c.reveal+c.push*Math.sin(wave*2));
 e.age=e.duration*push/(b.antenna+trailingReach(b));
 emergencePosition(b,e);
}
export function impactCoverage(b:Bug,x:number,y:number,radius=13){
 const c=Math.cos(b.angle),s=Math.sin(b.angle),scale=b.size/36*liftScale(b);
 return traits(b).zones.map((z,k)=>{
  const [cx,cy,rx,ry]=hitPose(b,k,z);
  if(lost(b,k)&&(k===0||k>=3))return 0;
  let all=0,covered=0;
  // Fixed deterministic grid integration; hammer radius is in screen CSS pixels.
  for(let ix=-4;ix<=4;ix++)for(let iy=-4;iy<=4;iy++){
   if(ix*ix+iy*iy>16)continue;
   all++;
   const px=(cx+rx*ix/4)*scale,py=(cy+ry*iy/4)*scale*bodyShape(b);
   const X=b.x+px*c-py*s,Y=visualY(b)+px*s+py*c;
   if(visibleAt(b,X,Y)&&Math.hypot(X-x,Y-y)<=radius)covered++;
  }
  if(b.emergence&&k===0&&!covered&&traits(b).antenna){
   // The antennae are the first visible, damageable part of the insect.
   for(const side of [-1,1]){
    const px=36*b.antenna*scale,py=side*12*scale*bodyShape(b);
    const X=b.x+px*c-py*s,Y=visualY(b)+px*s+py*c;
    if(visibleAt(b,X,Y)&&Math.hypot(X-x,Y-y)<=radius)return .12;
   }
  }
  return covered/all;
 });
}
export function hitBug(b:Bug,x:number,y:number,radius=13){
 // Conservative bound includes antenna tips, lifted bodies and distal legs.
 const bound=radius+b.size*liftScale(b)*Math.max(1.6,b.antenna+Math.abs(b.shape));
 if(hidden(b)||Math.abs(b.x-x)>bound||Math.abs(visualY(b)-y)>bound)return false;
 return impactCoverage(b,x,y,radius).some(n=>n>0);
}
export function applyLocalImpact(b:Bug,x:number,y:number,radius=13,random:()=>number=Math.random,damageMultiplier=1){
 const coverage=impactCoverage(b,x,y,radius);
 const result=applyCoverage(b,x,y,radius,coverage,random,damageMultiplier);
 if(coverage.some(n=>n>0)&&b.escape?.state!=='entering')leaveOutlet(b);
 return result;
}
function applyCoverage(b:Bug,x:number,y:number,radius:number,coverage:number[],random:()=>number,damageMultiplier=1){
 const rig=traits(b);
 const before=b.damage??Array(rig.zones.length).fill(0) as number[];
 const force=(1.12+random()*.19)/shell(b)*damageMultiplier;
 if(rig.curlShell&&(b.curl??0)>.55&&coverage.some(v=>v>0))b.rollSpeed=84;
 const after=before.map((n,k)=>clamp(n+coverage[k]*force,0,1));
 const delta=after.map((n,k)=>n-before[k]);b.damage=after;
 const detachedHead=before[0]<.82&&after[0]>=.82;
 const detachedLegs=after.map((n,k)=>k>=3&&n>=.82&&before[k]<.82?k:-1).filter(k=>k>=3);
 const lostLegs=rig.limbs.filter(k=>after[k]>=.82).length;
 const weighted=.12*after[0]+.43*after[1]+.30*after[2]+.15*after.slice(3).reduce((a,n)=>a+n,0)/Math.max(1,after.length-3);
 const dead=after[1]>=.96||weighted>=.69||(after[1]>=.66&&after[2]>=.76)||(lostLegs>0&&lostLegs===rig.limbs.length);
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
 const air=b.air??{z:(b.hover??0)/.78,vz:0,vx:0,vy:0,spin:0,roll:0,bounces:0};
 air.vx=clamp(air.vx*.65+Math.cos(angle)*360*impulse,-470,470);
 air.vy=clamp(air.vy*.65+Math.sin(angle)*360*impulse,-470,470);
 air.vz=Math.min(350,Math.max(0,air.vz*.45)+345*lift);
 air.spin=(random()-.5)*15*impulse;air.roll=(random()-.5)*9*impulse;air.bounces=0;
 leaveOutlet(b);b.escape=undefined;b.hover=0;b.air=air;frightenBug(b,x,y,radius,false,random);return true;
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
 const coverage=traits(b).zones.map((z,k)=>{
  const [px,py]=hitPose(b,k,z);
  if(lost(b,k)&&(k===0||k>=3))return 0;
  const dx=b.x+(px*c-py*bodyShape(b)*s)*size-x,dy=visualY(b)+(px*s+py*bodyShape(b)*c)*size-y;
  const d=Math.hypot(dx,dy)/scale;
  const pressure=Math.max(0,1-d/102);
  return clamp(Math.pow(pressure,1.2)*1.65*mass*(k>=3?1.25:1)*(.82+random()*.36),0,1);
 });
 if(Math.max(...coverage)<.09){frightenBug(b,x,y,22*scale,false,random);return {airborne};}
 const oldFatal=b.injury?.remaining??Infinity,impact=applyCoverage(b,x,y,22*scale,coverage,random);
 if(impact.dead||(b.injury?.remaining??Infinity)<oldFatal)b.deathCause='blast';if(impact.dead)killBug(b);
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
 const strength=1-distance/52,e=chargeElectric(b.electric,strength,clamp(34/b.size,.65,1.5)/traits(b).shock,random);b.electric=e;
 frightenBug(b,x,y,13*scale,true);
 if(e.dose>=1){b.deathCause='electric';b.electricalDeath=true;killBug(b);}
 return true;
}
export function advanceBug(b:Bug,dt:number,w:number,h:number,bottomInset=0){
 updateHold(b,dt);
 dt=clamp(dt,0,.05);
 let budget=dt*.15;
 while(!b.dead&&budget>0&&b.doses?.length){
  const dose=b.doses[0],applied=Math.min(budget,dose.amount);
  dose.amount-=applied;budget-=applied;b.venom=Math.max(0,(b.venom??0)-applied);
  if(dose.amount<=0)b.doses.shift();
  b.wounds=(b.wounds??0)+applied;
  if(b.wounds>=1){
   b.deathCause=dose.competition?'competition':'predation';b.fatalOrigin=dose.origin;
   if(killBug(b)&&!dose.competition&&dose.by.mind)dose.by.mind.hunger=0;
  }
 }
 if(traits(b).segmented||traits(b).jump)posture(b,dt,crawlCapacity(b));
 if(traits(b).wings)fly(b,dt);
 else if(traits(b).motion==='fly'){
  const fly=!b.dead&&!b.air&&!b.emergence&&!b.escape&&!b.electric?.stun&&(b.cold??0)<.6&&!b.injury;
  b.hover=fly?Math.min((b.hover??0)+dt*28,5+2*Math.sin(b.phase*.3)):0;
 }
 const bottom=bottomInset>0?bugBottomLimit(b,h,bottomInset):h;
 const burnHeat=advanceBodyBurn(b.burn,dt);
 if(!b.dead&&burnHeat>0){b.thermal=(b.thermal??0)+burnHeat/traits(b).heat;if(b.thermal>=1.4){b.deathCause='fire';b.thermalDeath=true;killBug(b);}}
 if(b.dead){if(b.air)advanceFlight(b,dt,w,h);return;}
 // Residual liquid travels with the insect and damages it even outside the spray.
 if((b.acidTime??0)>0){const active=Math.min(dt,b.acidTime??0),coat=b.acidCoat??0;b.acidDamage=(b.acidDamage??0)+active*.58*coat/traits(b).acid;b.acidTime=Math.max(0,(b.acidTime??0)-active);b.acidCoat=b.acidTime>0?Math.max(0,coat*(b.acidTime/(b.acidTime+active))):0;if((b.acidDamage??0)>=BUG_ACID_FATAL){b.deathCause='acid';killBug(b);if(b.air)advanceFlight(b,dt,w,h);return;}}
 if(b.electric)advanceElectric(b.electric,dt);
 if(b.cold){b.cold=Math.max(0,b.cold-dt*.055);if(b.cold>=.92&&!b.air)return;}
 if(b.thermal)b.thermal=Math.max(0,b.thermal-dt*.025);
 if(b.laserSmokeHeat)b.laserSmokeHeat=Math.max(0,b.laserSmokeHeat-dt*.025);
 if((b.electric?.stun??0)>0&&!b.air){if(b.injury){b.injury.remaining=Math.max(0,b.injury.remaining-dt);if(b.injury.remaining<=0){killBug(b);return;}}b.phase+=dt*100;return;}
 b.flee=Math.max(0,b.flee-dt*(b.air?.z? .28:1));
 if(b.air){if(b.injury){b.injury.remaining=Math.max(0,b.injury.remaining-dt);if(b.injury.remaining<=0)killBug(b);}advanceFlight(b,dt,w,h);return;}
 if(hidden(b)||b.emergence){
  if(b.injury && (b.injury.remaining-=dt)<=0){killBug(b);return;}
  if(!hidden(b))b.phase+=dt*(19+27*panicLevel(b))*limbMotion(b);
  return;
 }
 if(b.injury){
  const j=b.injury;j.remaining=Math.max(0,j.remaining-dt);if(j.remaining<=0){killBug(b);return;}
  j.nextTurn-=dt;
  if(j.nextTurn<=0){j.steer=rand(-5,5);j.nextTurn=rand(.12,.42);}
  const energy=Number.isFinite(j.total)?clamp(j.remaining/Math.max(.001,j.total),0,1):1,stop=clamp(j.remaining/.65,0,1);
  const rig=traits(b),side=(keys:number[])=>keys.reduce((n,k)=>n+damageOf(b,k),0)/Math.max(1,keys.length);
  const left=side(rig.left),right=side(rig.right);
  const mobility=crawlCapacity(b),panic=panicLevel(b);
  const erratic=j.headless?1.8:damageOf(b,1)*.8+.28;
  if(!b.escape)b.angle+=(j.steer*erratic+Math.sin(b.phase*.74)*erratic+(right-left)*4.8)*dt;
  if(!b.escape&&!j.headless&&panic>.15&&b.escapeAngle!==undefined){const diff=Math.atan2(Math.sin(b.escapeAngle-b.angle),Math.cos(b.escapeAngle-b.angle));b.angle+=clamp(diff,-2.4*dt,2.4*dt)*panic;}
  const m=b.size*.46,mx=Math.min(m,w/2),my=Math.min(m,h/2);
  const speed=crawlDrive(b)*(.74+.26*Math.abs(Math.sin(b.phase*.4)));
  if(b.escape){seek(b,dt,speed,w/390,h);b.phase+=dt*(18+28*panic)*stop*Math.max(.28,mobility)*(.75+.25*energy)*limbMotion(b);return;}
  const x=b.x+Math.cos(b.angle)*speed*dt,y=b.y+Math.sin(b.angle)*speed*dt;
  if(x<mx||x>w-mx)b.angle=Math.PI-b.angle+rand(-.22,.22);
  if(y<my||y>h-my)b.angle=-b.angle+rand(-.22,.22);
  b.x=bottomInset>0&&b.y>bottom?b.x:clamp(x,mx,w-mx);b.y=bottomInset>0?avoidBottom(b,clamp(y,my,h-my),speed,dt,bottom):clamp(y,my,h-my);b.phase+=dt*(18+28*panic)*stop*Math.max(.28,mobility)*(.75+.25*energy)*coldMotion(b.cold??0)*electricMobility(b.electric);
  return;
 }
 if(b.escape&&(b.hover??0)>0)return;
 if(b.escape){seek(b,dt,crawlDrive(b)*(.83+.17*Math.sin(b.phase*.31)),w/390,h);b.phase+=dt*(19+27*panicLevel(b))*limbMotion(b);return;}
 if(bottomInset>0&&b.y>=bottom){b.pause=0;b.untilPause=Math.max(b.untilPause,1);}
 if(b.flee>0){b.pause=0;b.untilPause=Math.max(b.untilPause,1);}else{if(b.pause>0){b.pause=Math.max(0,b.pause-dt);return;}b.untilPause-=dt;if(b.untilPause<=0){b.pause=rand(.12,.55);b.untilPause=rand(1.1,4.8);return;}}
 b.turn=clamp(b.turn+rand(-1,1)*dt*4,-1.7,1.7);
 const m=b.size*.62,cx=w/2,cy=h/2;
 if(b.x<m||b.x>w-m||b.y<m||b.y>Math.min(h-m,bottom)){
  const target=Math.atan2(cy-b.y,cx-b.x),diff=Math.atan2(Math.sin(target-b.angle),Math.cos(target-b.angle));b.angle+=clamp(diff,-4*dt,4*dt);
 }else{
  b.angle+=b.turn*dt;
  if(panicLevel(b)>.1&&b.escapeAngle!==undefined){const diff=Math.atan2(Math.sin(b.escapeAngle-b.angle),Math.cos(b.escapeAngle-b.angle));b.angle+=clamp(diff,-4*dt,4*dt)*panicLevel(b);}
 }
 const motion=traits(b).motion;
 const gait=motion==='wriggle'?.68+.32*Math.sin(b.phase):motion==='fly'?1+.16*Math.sin(b.phase*.57):.83+.17*Math.sin(b.phase*.31);
 const speed=crawlDrive(b)*gait;
 const nextY=clamp(b.y+Math.sin(b.angle)*speed*dt,Math.min(m,cy),Math.max(h-m,cy));
 if(!(bottomInset>0&&b.y>bottom))b.x=clamp(b.x+Math.cos(b.angle)*speed*dt,Math.min(m,cx),Math.max(w-m,cx));
 b.y=bottomInset>0?avoidBottom(b,nextY,speed,dt,bottom):nextY;b.phase+=dt*(19+27*panicLevel(b))*coldMotion(b.cold??0)*electricMobility(b.electric);
}
function ellipse(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=fill;c.fill();
}
// All visual states share native poses. Cache only immutable art; collision
// damage, airborne pose, limb motion and terminal animation remain continuous.
type Skin=ReturnType<typeof frozenPalette>;
const rgb=(color:string,alpha=1):Ink=>ink(parseInt(color.slice(1),16),alpha);
const curve=(a:Point,b:Point,c:Point,d:Point):Point[]=>{const pts:Point[]=[];for(let i=0;i<=12;i++){const t=i/12,u=1-t;pts.push([u*u*u*a[0]+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*d[0],u*u*u*a[1]+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*d[1]]);}return pts;};
const ovalUnit=Array.from({length:32},(_,i)=>[Math.cos(i*TAU/32),Math.sin(i*TAU/32)]);
const dropColors=[ink(0xa9872f,.76),ink(0xd3b553,.68),ink(0x694b1c,.68)];
const glint=ink(0xffeca7,.45);
export class BugDraw {
 private recording?:RemainsList;
 private batches=new RemainsBatch();
 private overflow?:RemainsBatch;
 readonly composite:RemainsComposite;
 private settled=new WeakMap<Mark,{body:Mark['body'];x:number;y:number;a:number;s:number;stable:boolean;list:RemainsList}>();
 cachedMarks=0;
 markPasses=0;
 markBytes=0;
 markWrites=0;
 markPrep=0;
 resetRemains(){this.overflow?.dispose();this.overflow=undefined;this.composite.dispose();this.batches.dispose();this.settled=new WeakMap();this.cachedMarks=this.markPasses=this.markBytes=this.markWrites=this.markPrep=0;}
 private drops?:DropBatch;
 private host:ReturnType<typeof nativeScene>;private lines:NativeLines;private shapes:NativeShapes;
 private W=390;private H=844;private s=1;private items:ModelPose[]=[];
 private clip?:readonly [number,number,number];
 private x=0;private y=0;private a=0;private sx=1;private sy=1;private C=1;private S=0;private alpha=1;
 constructor(host:ReturnType<typeof nativeScene>){this.host=host;this.composite=new RemainsComposite(host.gl);this.lines=new NativeLines(host.gl);this.shapes=new NativeShapes(host.gl);}
 private pose(x:number,y:number,a:number,sx:number,sy:number,alpha=1){this.x=x;this.y=y;this.a=a;this.C=Math.cos(a);this.S=Math.sin(a);this.sx=sx;this.sy=sy;this.alpha=alpha;}
 private point(x:number,y:number):Point{return [this.x+this.C*x*this.sx-this.S*y*this.sy,this.y+this.S*x*this.sx+this.C*y*this.sy];}
 private signed(p:Point){const [nx,ny,d]=this.clip!;return p[0]*nx+p[1]*ny+d;}
 private intersection(a:Point,b:Point,da:number,db:number):Point{
  const u=da/(da-db);
  return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];
 }
 // These vertices are consumed synchronously by the native streams.
 // Reuse the scratch arrays across paths, including moving remains.
 private scratch:Point[][]=[];
 private ellipse:Point[]=ovalUnit.map(()=>[0,0]);
 private project(points:Point[]){
  const n=points.length,out=this.scratch[n]??=Array.from({length:n},():Point=>[0,0]);
  for(let i=0;i<n;i++){
   const x=points[i][0],y=points[i][1],p=out[i];
   p[0]=this.x+this.C*x*this.sx-this.S*y*this.sy;
   p[1]=this.y+this.S*x*this.sx+this.C*y*this.sy;
  }
  return out;
 }
 private stroke(pts:Point[],width:number,color:Ink){
  const path=this.project(pts);
  const thickness=width*Math.sqrt(Math.abs(this.sx*this.sy));
  const tint:Ink=[color[0],color[1],color[2],color[3]*this.alpha];
  if(!this.clip){this.lines.path(path,thickness,tint);this.recording?.boundary(1,this.lines.packedCount);return;}
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],da=this.signed(a),db=this.signed(b);
   if(da<0&&db<0)continue;
   if(da>=0&&db>=0)this.lines.path([a,b],thickness,tint);
   else{
    const cut=this.intersection(a,b,da,db);
    this.lines.path(da>=0?[a,cut]:[cut,b],thickness,tint);
   }
  }
 }
 private fill(pts:Point[],color:Ink){
  const world=this.project(pts);
  let p=world;
  if(this.clip){
   p=[];
   for(let i=0;i<world.length;i++){
    const a=world[i],b=world[(i+1)%world.length],da=this.signed(a),db=this.signed(b);
    if(da>=0)p.push(a);
    if((da<0)!==(db<0))p.push(this.intersection(a,b,da,db));
   }
  }
  if(p.length<3)return;
  let x=0,y=0;
  for(const q of p){x+=q[0];y+=q[1];}
  const tint:Ink=[color[0],color[1],color[2],color[3]*this.alpha];
  this.shapes.polygon(x/p.length,y/p.length,p,tint);this.recording?.boundary(0,this.shapes.packedCount);
 }
 private oval(x:number,y:number,rx:number,ry:number,color:Ink){
  for(let i=0;i<ovalUnit.length;i++){
   this.ellipse[i][0]=x+ovalUnit[i][0]*rx;
   this.ellipse[i][1]=y+ovalUnit[i][1]*ry;
  }
  this.fill(this.ellipse,color);
 }
 private flushShapes(){if(this.recording)return this.recording.capture(0,this.shapes);this.shapes.draw(this.W,this.H,this.host.emptyBoard);}
 private flushLines(){if(this.recording)return this.recording.capture(1,this.lines);this.lines.draw(this.W,this.H,390/this.host.canvas.width);}
 private flushArt(){if(this.recording)this.recording.art(this.items);else this.host.modelAtlas.draw(this.items,this.W,this.H);this.items.length=0;}
 private stamp(key:string,make:()=>HTMLCanvasElement,x:number,y:number,w:number,h:number,opacity=1){const p=this.point(x,y),asset=this.host.modelAtlas.asset(key,make);this.items.push({asset,x:p[0],y:p[1],left:-w/2,top:-h/2,w,h,angle:this.a,sx:this.sx,sy:this.sy,alpha:opacity*this.alpha,clip:this.clip});}
 private faunaLimbs(def:Species,phase:number,missing:(i:number)=>boolean,headless:boolean,strike=0,curl=0){
  const id=def.id;
  for(const side of [-1,1]){
   const keys=side<0?def.left:def.right;
   for(let i=0;i<keys.length;i++){
    const k=keys[i];if(missing(k))continue;
    const [x,y]=localPose(def.zones[k],{species:def,phase,curl}),step=Math.sin(phase+i*(id.endsWith('centipede')?1.1:2.9)+side*1.57);
    if(def.spiral){
     const wave=Math.sin(phase*.86+i*.61+side*1.57);
     const length=1-curl*.89;
     this.stroke([[x,y*.45],[x+wave*length,y],[x+1.8*wave*length,y+side*1.7*length]],.73,ink(0xb96431));
     continue;
    }
    if(def.jump&&i===2)this.stroke([[2,side*2],[x-3,y+step*3],[x+5,y*1.6]],3.6,ink(0x59311a));
    if(def.grip==='arms'&&i===0){
     const reach=14+strike*50+step;
     this.stroke([[7,side*2],[12,side*11],[reach,side*6],[reach-4,side*4]],2.6,ink(0x485f1b));
     for(let j=0;j<3;j++)this.stroke([[reach-j,side*(6-j*.5)],[reach-j-1,side*(7-j*.5)]],.7,ink(0xe3dc76));
     continue;
    }
    const root=id.endsWith('centipede')?x:x*.57;
    const fan=id==='house_centipede'?x*.48:0;
    const knee=x+step*2+fan*.45,tip=x*(id==='spider'?1.32:1.1)+step*3+fan;
    const path:Point[]=[[root,side*2],[knee,y],[tip,y*1.44+step*1.5]];
    this.stroke(path,id==='spider'?2.35:id==='house_centipede'?.68:1.35,ink(id==='centipede'?0xc56020:0x24141a));
    this.stroke([path[0],path[1]],.62,ink(0xffbe72,.69));
   }
   if(def.grip==='forceps'&&!missing(def.zones.length-(side<0?2:1))){
    const bend=Math.sin(phase*.38)*1.6,open=4+Math.sin(phase*.5+side)-strike*15;
    this.stroke([[-13,bend],[-19,bend+side*open],[-24,bend+side*(open-.9)],[-25,bend+side*.5]],1.8,ink(0x56291a));
   }
   if(id==='silverfish'){
    const f=Math.sin(phase*.44)*2;
    this.stroke([[-13,0],[-21,side*4+f],[-29,side*9+f]],.82,ink(0x78828a));
    if(side===1)this.stroke([[-13,0],[-31,f]],.8,ink(0x465563));
   }
   if(id==='scorpion'&&!headless&&!missing(keys[0])){
    const open=2+Math.sin(phase*.48);
    this.stroke([[8,side*3],[12,side*12],[20,side*11]],3,ink(0x502612));
    for(const d of [-1,1])this.stroke([[18,side*11],[23,side*11+d*open],[27,side*10+d]],1.8,ink(0xb36a24));
   }
   if(def.role==='soldier'&&!headless)
    this.stroke([[15,side*3],[22,side*(4-strike*10)],[25,side*.5]],2.4,ink(0x652a10));
   if(def.sting&&side===1&&!missing(def.zones.length-1)){
    const jab=strike/.18;
    this.stroke([[-14,0],[-18,5*jab],[-22+30*jab,9*jab]],1.45,ink(0x251109));
   }
   if(id==='dragonfly'&&strike>0&&!missing(keys[0]))
    this.stroke([[6,side*3],[14,side*7],[20+strike*15,side*2]],1.25,ink(0x115262));
   if(id==='mosquito'&&side===1&&!headless)this.stroke([[15,0],[31,0]],.85,ink(0x1e1111));
   if(id==='bed_bug'&&!headless){
    this.stroke([[14,side*2],[19,side*4],[21,side*(6+Math.sin(phase*.4))]],1.2,ink(0x431914));
   }else if(def.spiral&&!headless){
    const [x,y]=localPose(def.zones[0],{species:def,phase,curl});
    this.stroke([[x,y],[x+6*(1-curl),y+side*4*(1-curl)]],.9,ink(0x672512));
   }else if(id==='slug'&&!headless){
    const tip=22+Math.sin(phase*.31)*3-curl*6;
    this.stroke([[12,side*1],[tip,side*6]],1.4,ink(0x624732));
    this.stroke([[tip,side*6],[tip+1,side*6]],2,ink(0x261a11));
   }else if(def.role&&!headless){
    this.stroke([[14,side*2],[26,side*7]],.95,ink(0xaf763c));
   }else if(!headless&&def.antenna){
    const f=Math.sin(phase*.36+side);
    this.stroke([[14,side*2],[22,side*(4+f*2)],[32,side*(11+f*4)]],1,ink(0x45241a));
   }
  }
 }
 private faunaBody(def:Species,phase:number,palette:number,headless:boolean,damage:number[]=[],dead=false,curl=0){
  const id=def.id;
  const stamp=(part:string,x:number,y:number,w:number,h:number,angle=0)=>{
   const variant=palette%(id==='mantis'?3:2);
   this.stamp(id+':'+part+variant,()=>chitin(id,part,variant),x,y,w,h);
   this.items[this.items.length-1].angle+=angle;
  };
  if(id==='scorpion'){
   const sway=Math.sin(phase*.26)*2;
   for(let j=0;j<=7;j++){
    const angle=j*.47;
    stamp('tail',-12-9*Math.sin(angle),-7+7*Math.cos(angle)+sway*j/7,6.7,4.5,angle);
   }
   stamp('sting',-7,-12+sway,6,2.8,.7);
   for(const side of [-1,1])if(!headless&&!damage[(side<0?def.left:def.right)[0]])
    stamp('pincer',19,side*11,8,6);
  }
  if(def.segmented){
   for(let k=def.zones.length-1;k>=3+def.limbs.length;k--){
    const [x,y,w,h]=localPose(def.zones[k],{species:def,phase,curl});
    stamp('ring',x,y,w*2.45,h*2*(1-.44*(damage[k]??0)),def.spiral?curl*((x===0?0:Math.atan2(y,x))+Math.PI/2):curl*(k-3)*.6);
   }
  }else if(id==='silverfish'||id==='maggot'){
   const soft=id==='maggot';
   for(let j=0;j<10;j++){
    const a=phase*.52-j*.68;
    const radius=soft?8.5+2*Math.sin(j*.37)+Math.cos(a):3+j*.93;
    stamp('ring',-16+3.1*j+(soft?Math.sin(a):0),Math.sin(a)*(soft?2:1),5,radius,Math.cos(a)*.23);
   }
  }else if(id.endsWith('centipede')){
   for(let j=0;j<12;j++){
    const a=phase*.5+j*.76;
    stamp('ring',-16+j*2.65,Math.sin(a)*1.15,4.8,6.3-.07*j,Math.cos(a)*.23);
   }
  }else{
   for(const k of [2,1]){
    const [x,y,rx,ry]=def.zones[k];
    stamp(k===2?'abdomen':'thorax',x,y+(k===2&&def.grip==='forceps'?Math.sin(phase*.38)*1.6:0),rx*2.25,ry*2.2*(1-(damage[k]??0)*.4));
   }
  }
  if(!headless){
   const [x,y,rx,ry]=localPose(def.zones[0],{species:def,phase,curl});stamp('head',x,y,rx*2.15,ry*2.15);
  }
  if(def.jump)stamp('wing',-5,0,19,7);
  if(id==='fire_ant')stamp('thorax',-2,0,6,4);
  if(def.wings)for(let k=9;k<9+def.wings;k++){
   if((damage[k]??0)>=.82)continue;
   const [x,y,w,h]=def.zones[k],sign=Math.sign(y);
   const flutter=dead?0:Math.sin(phase*3+k*.65);
   const long=def.wings===4;
   stamp('wing',x,y*(1+flutter*.14),2.42*(long?h:w),2*(long?w:h)*(1-(damage[k]??0)),sign*(long?1.4:.6)+flutter*.22);
  }
  if(id==='fly')for(const sign of [-1,1]){
   const f=dead?.18:.52+.42*Math.sin(phase*3.3);
   stamp('wing',-4,sign*(4+5*f),23,6+6*f,-sign*(.27+f*.6));
  }
 }
 private paintShell(b:Bug,p:Skin,cold:number){
  if(traits(b)!==roach)return this.faunaBody(traits(b),b.phase,b.palette,!!b.injury?.headless,b.damage,!!b.dead,b.curl);
  const k=b.palette+':'+Math.round(clamp(cold,0,1)*16),rx=13*(1-damageOf(b,2)*.35),ry=7.2*(1-damageOf(b,2)*.45),hr=(b.injury?.headless?5.2:7)*(1-damageOf(b,1)*.18),hy=6.7*(1-damageOf(b,1)*.42);
  this.stamp('abdomen:'+k,()=>bakeArt(28,16,14,8,c=>{const g=c.createLinearGradient(0,-8,0,8);g.addColorStop(0,p.edge);g.addColorStop(.20,p.light);g.addColorStop(.4,p.mid);g.addColorStop(.75,p.dark);g.addColorStop(1,p.edge);ellipse(c,0,0,13,7.2,g);}),-4,0,28*rx/13,16*ry/7.2);
  this.stamp('shield:'+k,()=>bakeArt(16,16,8,8,c=>{const g=c.createRadialGradient(0,-2,1,0,0,8);g.addColorStop(0,p.shield);g.addColorStop(.55,p.mid);g.addColorStop(1,p.edge);ellipse(c,0,0,7,6.7,g);}),8,0,16*hr/7,16*hy/6.7);
  if(!b.injury?.headless)this.stamp('head:'+k,()=>bakeArt(12,10,6,5,c=>{ellipse(c,0,0,4.4,3.8,p.dark);ellipse(c,1,-2.4,1.2,1.1,tintHex('#18100c','#accbd9',cold));ellipse(c,1,2.4,1.2,1.1,tintHex('#18100c','#accbd9',cold));}),14,0,12,10);
 }
 private paintShellDetail(b:Bug,p:Skin){
  if(traits(b)!==roach){
   if(b.wounds||b.injury)this.stroke([[-6,-3],[-2,1],[1,-2],[4,3]],1.2,ink(0x48150e));
   return;
  }
  if(b.injury?.headless){this.oval(12,0,2.5,3.1,ink(0x765027));this.oval(12.7,0,1.35,1.6,ink(0x34261a));}
  if(damageOf(b,1)>.15||damageOf(b,2)>.15){this.stroke([[5,-5],[0,-1],[-2,2],[-7,4]],1.3,rgb(p.edge));this.oval(3,-2,3,1.6,ink(0x9f722f,.55));}
  this.stroke(curve([3,0],[-3.67,.4],[-10,.4],[-16,0]),.8,rgb(p.edge));
  for(const side of [-1,1])for(let i=0;i<4;i++)this.stroke([[-1-i*3,side*1.5],[-5-i*2.7,side*5.2]],.55,rgb(p.shield,.24));
 }
 private paintAcid(b:Bug){
  const coat=b.acidCoat??0;
  if(coat>.025){this.oval(-4,0,12*(1-damageOf(b,2)*.35),6.2*(1-damageOf(b,2)*.45),ink(0x879b40,coat*.75));this.oval(8,0,5.5,5.5,ink(0xa4b64f,coat*.75));this.stroke(curve([-13,-3],[-8.33,-5],[-1.33,-5],[1,-3]),.65,ink(0xe6edac,coat*.7));}
 }
 private paintFrost(b:Bug,cold:number){
  if(cold<=.05)return;
  const rx=13*(1-damageOf(b,2)*.35),ry=7.2*(1-damageOf(b,2)*.45);
  const hr=(b.injury?.headless?5.2:7)*(1-damageOf(b,1)*.18),hy=6.7*(1-damageOf(b,1)*.42);
  if(cold>.05){
   // Frost artwork is the original texture, clipped once to each shell part
   // and scaled with its live wound dimensions, never rasterized per frame.
   const v=Math.abs(Math.floor(b.palette+Math.round(b.size)))%FROST_VARIANTS,parts:[number,number,number,number][]=[[-4,0,rx,ry],[8,0,hr,hy]];if(!b.injury?.headless)parts.push([14,0,4.4,3.8]);
   const u=clamp((cold-.16)/.70,0,1),crystal=.80*u*u*(3-2*u);
   for(let i=0;i<parts.length;i++){const [x,y,r,h]=parts[i];for(const cr of [false,true])this.stamp('body-frost:'+v+':'+Number(cr)+':'+i,()=>bakeArt(24,16,12,8,c=>{c.beginPath();c.ellipse(0,0,11,7,0,0,TAU);c.clip();c.drawImage(frostTexture((v+(i===2?3:0))%FROST_VARIANTS,cr),-12,-8,24,16);}),x,y,r*24/11,h*16/7,cr?crystal:.68*Math.pow(cold,1.15));
    if(cold>.55){const pts:Point[]=[];for(let j=0;j<=12;j++){const a=Math.PI*(1.05+.78*j/12);pts.push([x+Math.cos(a)*r,y+Math.sin(a)*h]);}this.stroke(pts,.55,ink(0xe8f7ff,(cold-.55)/.45*.65));}
   }
  }
 }
 private paintElectric(b:Bug){
  if(!b.dead&&b.electric&&electricPower(b.electric)>0){const e=b.electric,f=.72+.28*Math.abs(Math.sin(e.clock*73+e.seed)),arcs=bodyArcPaths(e.seed,e.clock,!!b.injury?.headless,[3,4,5,6,7,8].filter(k=>lost(b,k)));for(const [width,color,alpha] of [[3.1,0x315dff,.27],[1.55,0x55bfff,.85],[.62,0xf0fcff,1]])for(const arc of arcs)this.stroke(arc.map(q=>[q.x,q.y]),width,ink(color,alpha*f*electricPower(e)));}
 }
 private clipBug(b:Bug){
  const e=b.emergence;
  this.clip=e?[e.nx,e.ny,-(e.x*e.nx+e.y*e.ny)*this.s]:undefined;
 }
 private paintShadow(b:Bug){
  this.clipBug(b);
  const z=(b.air?.z??0)+(b.hover??0),s=b.size/36*this.s;
  this.pose((b.x+1.5+z*.20)*this.s,(b.y+2.5+z*.16)*this.s,b.angle,s*(1+z*.006),s*bodyShape(b)*(1+z*.006),.29/(1+z*.017));
  this.stamp('bug-shadow',()=>bakeArt(48,28,24,14,c=>{c.shadowColor='rgba(0,0,0,.4)';c.shadowBlur=2;ellipse(c,0,0,17,8,'#000');}),0,0,48,28);
 }
 private livePose(b:Bug){
  this.clipBug(b);
  const z=(b.air?.z??0)+(b.hover??0),s=b.size/36*this.s;
  const a=b.angle+((b.electric?.stun??0)>0?Math.sin((b.electric?.clock??0)*72)*.045:0)+(b.injury&&!b.dead&&!b.air?.blast?Math.sin(b.phase*1.3)*.09*limbMotion(b):0),tilt=b.air?1-.30*Math.abs(Math.sin(b.air.blast?b.air.roll:b.phase*.23+b.air.roll))*Math.min(1,z/8):1,cold=b.cold??0,lift=liftScale(b);
  this.pose(b.x*this.s,visualY(b)*this.s,a,s*lift,s*bodyShape(b)*lift*tilt);
  return cold;
 }
 private paintLimbs(b:Bug,p:Skin,cold:number,ms:number){
  if(traits(b)!==roach)return this.faunaLimbs(traits(b),b.phase,k=>lost(b,k),!!b.injury?.headless,b.strike,b.curl);
  for(const side of [-1,1]){for(let i=0;i<3;i++){const k=(side===-1?3:6)+i;if(lost(b,k))continue;const pose=b.air?.blast?airborneLimbPose(b,k):undefined,x=8-i*8,step=pose?.swing??(b.dead?-.34:Math.sin(b.phase+i*Math.PI+(side===1?0:Math.PI))*(1-damageOf(b,k)*.75)*limbMotion(b)),flex=pose?.flex??0,knee=x+(i===0?5:i===2?-6:0)+step*3,toe=knee+(i===0?5:-5)+step*2.7+flex*2,pts:Point[]=[[x,side*3],[knee,side*(9+flex*1.4)],[toe,side*(14+step*1.8+flex*3)]];
    this.stroke(pts,1.6+.35*cold,rgb(p.dark));this.stroke(pts.slice(0,2),.65,rgb(p.leg));}
   if(!b.injury?.headless){const pose=b.air?.blast?airborneLimbPose(b,side===-1?9:10):undefined,wave=b.dead?0:b.phase*.36+ms*.004,A=pose?pose.swing:Math.sin(wave)*limbMotion(b),m=pose?pose.flex:Math.sin(wave+.8)*limbMotion(b),tip=pose?pose.swing*.55+pose.flex*.45:Math.sin(wave+1.2)*limbMotion(b);
    this.stroke(curve([14,side*2],[20,side*(2+A*2)],[29*b.antenna,side*(8+m*4)],[36*b.antenna,side*(12+tip*5)]),.75+.27*cold,rgb(cold>.15?p.leg:p.dark));}
  }
 }
 // Combine independent insects into the same draws. If their conservative
 // bounds intersect, use the next batch so the original painter order still
 // applies (including shadows, appendages and translucent overlays).
 private liveBatches(bugs:readonly Bug[]){
  const batches:Bug[][]=[],bins=new Map<number,{x:number;y:number;X:number;Y:number;batch:number}[]>();
  const tile=64;
  for(const b of bugs){
   const z=b.air?.z??0,size=b.size*liftScale(b);
   const c=Math.abs(Math.cos(b.angle)),s=Math.abs(Math.sin(b.angle));
   const dx=size*(1.34*c+.84*s),dy=size*(1.34*s+.84*c);
   const y=visualY(b),x=b.x-dx,X=Math.max(b.x+dx,b.x+z*.2+2+size*.75);
   const Y=Math.max(y+dy,b.y+z*.16+3+size*.75);
   const bounds={x,y:y-dy,X,Y,batch:0};
   const tiles:number[]=[];
   for(let row=Math.floor(bounds.y/tile);row<=Math.floor(Y/tile);row++){
    for(let col=Math.floor(x/tile);col<=Math.floor(X/tile);col++){
     const key=row*2048+col;
     tiles.push(key);
     for(const q of bins.get(key)??[]){
      if(x<q.X&&X>q.x&&bounds.y<q.Y&&Y>q.y)bounds.batch=Math.max(bounds.batch,q.batch+1);
     }
    }
   }
   for(const key of tiles){
    let bin=bins.get(key);
    if(!bin){bin=[];bins.set(key,bin);}
    bin.push(bounds);
   }
   (batches[bounds.batch]??=[]).push(b);
  }
  return batches;
 }
 private live(bugs:readonly Bug[],ms:number){
  for(const b of bugs)if(b.trail&&!b.escape&&!b.emergence){
   for(const p of b.trail){
    this.pose(p.x*this.s,p.y*this.s,0,this.s,this.s);
    this.oval(0,0,b.size*.09,b.size*.08,ink(0xcff9e3,.10*p.life));
   }
  }
  this.flushShapes();
  for(const batch of this.liveBatches(bugs)){
   for(const b of batch)this.paintShadow(b);
   this.flushArt();
   for(const b of batch){const cold=this.livePose(b);this.paintLimbs(b,frozenPalette(b.palette,cold),cold,ms);}
   this.flushLines();
   for(const b of batch){const cold=this.livePose(b);this.paintShell(b,frozenPalette(b.palette,cold),cold);}
   this.flushArt();
   for(const b of batch)if(traits(b)===roach||b.wounds||b.injury){const cold=this.livePose(b);this.paintShellDetail(b,frozenPalette(b.palette,cold));}
   this.flushShapes();this.flushLines();
   for(const b of batch)if((b.acidCoat??0)>.025){this.livePose(b);this.paintAcid(b);}
   this.flushShapes();this.flushLines();
   for(const b of batch)if((b.cold??0)>.05){const cold=this.livePose(b);this.paintFrost(b,cold);}
   this.flushArt();this.flushLines();
   for(const b of batch)if(b.electric&&electricPower(b.electric)>0){this.livePose(b);this.paintElectric(b);}
   this.flushLines();
  }
  this.clip=undefined;
 }
 private remains(marks:Mark[],base?:RemainsBase){
  this.cachedMarks=this.markPasses=this.markBytes=this.markWrites=this.markPrep=0;
  if(marks.length<4){base?.paint();if(this.batches.draws||this.composite.reused||this.composite.baked)this.resetRemains();for(const m of marks)this.mark(m);return;}
  let batch=this.batches;
  let lists:RemainsList[]=[];
  const render=(part:RemainsList[])=>{
   batch.render(this.host.gl,this.W,this.H,390/this.host.canvas.width,part,this.host.modelAtlas,this.host.emptyBoard);
   this.markPasses+=batch.draws;this.markBytes+=batch.bytes;
  };
  let first=true;
  const submit=()=>{
   if(!first)batch=this.overflow??=new RemainsBatch();
   const timed=mp.enabled,started=timed?performance.now():0;
   if(first)this.markBytes+=batch.prepare(this.host.gl,lists);
   else for(const list of lists)list.applyOpacity();
   if(timed)this.markPrep+=performance.now()-started;
   this.markWrites+=batch.writes;
   if(first)this.composite.draw(base,lists,this.host.canvas.width,this.host.canvas.height,render);
   else render(lists);
   first=false;lists=[];
  };
  for(const m of marks){
   // Bound transient staging even in a very large blast. Never discard a mark.
   if(lists.length===256)submit();
   // Reuse geometry after landing, including during the final fade.
   // Movement, impact and resize invalidate the saved pose.
   const stable=m.age>=.095&&m.age>=(m.death?.duration??0)&&m.spray.every(f=>m.age>=f.duration);
   const saved=this.settled.get(m),list=saved?.list??new RemainsList();
   if(stable&&saved?.stable&&saved.body===m.body&&saved.x===m.x&&saved.y===m.y&&saved.a===m.angle&&saved.s===this.s){
    this.cachedMarks++;
   }else{
    this.recording=list;list.begin();
    try{this.mark(m,1);}finally{this.recording=undefined;list.end();}
    this.settled.set(m,{body:m.body,x:m.x,y:m.y,a:m.angle,s:this.s,stable,list});
   }
   list.fade(clamp((5-m.age)/1.4,0,1),true);
   list.age=m.age;list.stationary=stable;list.cacheable=stable&&m.age<=3.2; // avoid baking just before fade begins at 3.6 s
   lists.push(list);
  }
  submit();
  if(this.overflow&&marks.length<=256){this.overflow.dispose();this.overflow=undefined;}
 }
 private mark(m:Mark,fade=clamp((5-m.age)/1.4,0,1)){
  const s=m.size/36*this.s,p=palettes[m.palette],grow=.35+.65*(1-Math.pow(1-clamp(m.age/.095,0,1),3)),st=m.body==='head'?.57:m.body==='stain'?.73:1,x=m.x*this.s,y=m.y*this.s;
  this.pose(x,y,m.angle,s*grow*st,s*grow*st,fade);const rim:Point[]=m.rim.map((r,j)=>[Math.cos(j*TAU/m.rim.length)*20*r,Math.sin(j*TAU/m.rim.length)*12*r]);this.fill(rim,ink(0x97762a,.48));this.stroke([...rim,rim[0]],.75,ink(0x594119,.34));this.oval(-3,1,12,6,ink(0xcdb050,.42));this.flushShapes();this.flushLines();
  for(const f of m.spray){const u=clamp(m.age/f.duration,0,1),pos=fragmentPose(f,m.age,m.size/36);this.pose(x+pos.x*this.s,y+pos.y*this.s,pos.rotation,this.s,this.s,fade);const r=f.radius;
   if(f.kind==='drop'){
    const batch=this.drops??=new DropBatch(this.host.gl);
    batch.add(this.x,this.y,this.C,this.S,r*(1+(f.stretch-1)*(1-u*.65))*this.s,r*.75*this.s,dropColors[f.tone],fade);
    if(r>1.4){
     const [cx,cy]=this.point(-r*.35,-r*.28);
     batch.add(cx,cy,this.C,this.S,r*.42*this.s,r*.19*this.s,glint,fade);
    }
   }
   else if(f.kind==='shell'){const pts:Point[]=[[-r*f.stretch,-r*.35],[-r*.25,-r],[r*f.stretch,-r*.25],[r*.65,r*.85],[-r*.7,r*.45]];this.fill(pts,rgb(f.tone===1?p.mid:p.dark));this.stroke([...pts,pts[0]],.55,rgb(p.edge));this.stroke([[-r,-r*.35],[r*.65,-r*.5]],.7,rgb(p.light));}
   else this.stroke([[-r*f.stretch,-r*.5],[0,r*.3],[r*f.stretch,r*.7]],Math.max(.7,r*.34),rgb(p.dark));
  }
  // makeSquash emits all drops before shell fragments. Flush in the same
  // painter order before this mark's outlines and the next insect.
  if(this.recording&&this.drops)this.recording.capture(2,this.drops);
  else this.drops?.draw(this.W,this.H);
  this.flushShapes();this.flushLines();
  if(m.body==='stain')return;
  this.pose(x,y,m.angle,s,s,fade);
  if(m.species&&m.species!==roach&&m.body!=='head'){
   const pose=m.death?deathPose(m.death,m.age):undefined;
   this.pose(x,y,m.angle,s,s*(pose?Math.max(.25,Math.abs(Math.cos(pose.roll))):m.flatten),fade);
   const phase=pose?Math.sin(m.age*32)*pose.activity*2:0;
   this.faunaLimbs(m.species,phase,k=>m.lostLegs.includes(k),m.headless);this.flushLines();
   this.faunaBody(m.species,phase,m.palette,m.headless,[],true);this.flushArt();return;
  }
  if(m.body==='head'){this.oval(0,0,5,3.2,rgb(p.dark));this.oval(-1,-1,3,1.5,rgb(p.mid));for(const side of [-1,1])this.stroke(curve([2,side*1.4],[6,side*2.47],[9.33,side*4.33],[12,side*7]),.75,rgb(p.edge));this.flushShapes();this.flushLines();return;}
  if(m.death){const pose=deathPose(m.death,m.age),roll=Math.cos(pose.roll),belly=roll<0,skin=frozenPalette(m.palette,m.cold??0),shift=this.point(0,pose.shake);this.pose(shift[0],shift[1],m.angle,s,s*Math.max(.28,Math.abs(roll)),fade);
   this.oval(-4,0,13,7.2,rgb(belly?skin.mid:skin.dark));this.oval(7,0,m.headless?4.5:6.5,5.7,rgb(belly?skin.light:skin.mid));if(!m.headless)this.oval(14,0,4,3.3,rgb(skin.dark));this.flushShapes();
   if(belly){for(let j=0;j<5;j++){const X=-14+j*4;this.stroke(curve([X,-4.8],[X+1.33,-1.6],[X+1.33,1.6],[X,4.8]),.65,rgb(skin.edge));}}else this.stroke(curve([-16,0],[-7.33,.67],[2.33,.67],[5,0]),.65,rgb(skin.edge));
   for(const side of [-1,1])for(let j=0;j<3;j++){const k=(side===-1?3:6)+j;if(m.lostLegs.includes(k))continue;const leg=deathLimb(m.death,m.age,k),root=7-j*7,spread=1-.57*leg.curl,dx=leg.swing*5,dy=leg.flex*4,pts:Point[]=[[root,side*3],[root+3+dx,side*(5+7*spread+dy)],[root-4+dx*1.4,side*(7+11*spread+dy*.65)],[root+1+dx*.6,side*(5+14*spread+dy)]];this.stroke(pts,1.6,rgb(skin.edge));this.stroke(pts,.65,rgb(skin.leg));}
   if(!m.headless)for(const side of [-1,1]){const a=deathLimb(m.death,m.age,side===-1?9:10);this.stroke(curve([14,side*2],[21,side*(3+a.swing*3)],[28,side*(6+a.flex*5)],[30-4*pose.curl,side*(9+a.swing*5)]),.75,rgb(skin.dark));}this.flushLines();return;
  }
  const collapse=clamp(m.age/.055,0,1),shift=this.point(m.shift*collapse,0);this.pose(...shift,m.angle,s*(1+.18*collapse),s*(1-(1-m.flatten)*collapse),fade);this.oval(-3,0,13,7,rgb(p.dark));this.oval(m.headless?5:8,0,m.headless?4.5:6,5,rgb(p.mid));this.stroke([[-15,-1],[-4,2],[1,-2],[8,1]],1.15,rgb(p.edge));for(const side of [-1,1])for(let j=0;j<3;j++){if(m.lostLegs.includes((side===-1?3:6)+j))continue;this.stroke([[7-j*7,side*3],[12-j*10,side*13],[5-j*10,side*19]],1.3,rgb(p.dark));}this.flushShapes();this.flushLines();
 }
 private fire(b:BodyBurn|undefined,x:number,y:number,size:number,a:number){const power=bodyFirePower(b);if(!b||power<=0)return;const s=size/36*this.s;for(let i=0;i<3;i++){const d=(i-1)*9*s,w=(22+i%2*5)*s,h=(32+i%2*8)*s*(.78+.22*power),frame=Math.floor((b.clock*24+b.seed*16+i*5)%16);this.pose(x*this.s+Math.cos(a)*d,y*this.s+Math.sin(a)*d-h/2+5*s,0,1,1,power);this.stamp('bug-fire:'+frame,()=>bodyFlameTexture(frame),0,0,w,h);}}
 draw(scene:BugScene,cssW:number,ms:number,base?:RemainsBase){this.s=390/cssW;this.H=this.host.canvas.height/this.host.canvas.width*390;this.remains(scene.marks,base);const visible=scene.bugs.filter(b=>!hidden(b));this.live(visible,ms);for(const m of scene.marks)this.fire(m.burn,m.x,m.y,m.size,m.angle);for(const b of visible){this.clipBug(b);this.fire(b.burn,b.x,visualY(b),b.size*liftScale(b),b.angle);}this.clip=undefined;
  for(const p of scene.electricSmoke.puffs){const u=p.age/p.life,alpha=clamp(p.age/.07,0,1)*Math.pow(1-u,1.45)*p.opacity,r=p.radius*(1+u*2.5)*this.s,i=Math.floor(p.seed*10)%4;this.pose(p.x*this.s,p.y*this.s,p.angle,1,1,alpha);this.stamp('bug-smoke:'+i,()=>scene.electricSmoke.texture(i),0,0,2*r,2*r);}this.flushArt();
 }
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
 return {species:b.species,x:point?.x??b.x+Math.cos(b.angle)*offset,y:point?.y??b.y+Math.sin(b.angle)*offset,angle:b.angle,size:b.size,age:0,palette:b.palette,pattern,spray:body==='collapse'?[]:spray,rim:Array.from({length:16},()=>rand(.65,1.38)),flatten:rand(.42,.67),shift:rand(-3,3),body,death:body==='collapse'?chooseDeath(b.deathCause??'unknown',Math.random,(b.cold??0)>=.92,crawlCapacity(b)):undefined,cold:b.cold,electricalSmoke:body==='collapse'&&!!b.electricalDeath,thermalSmoke:body==='collapse'&&!!b.thermalDeath,burn:body==='collapse'||body==='full'?b.burn:undefined,headless:!!b.injury?.headless,lostLegs:traits(b).limbs.filter(k=>lost(b,k))};
}
// Each detached fragment follows its own gravity arc and freezes at its landing pose.
export function fragmentPose(f:Spray,age:number,s:number){
 const u=clamp(age/f.duration,0,1),t=u*f.duration;
 const travel=f.ballistic?u:1-Math.pow(1-u,2.4);
 const height=f.ballistic?(f.startHeight??0)*(1-u)+.5*540*t*(f.duration-t):Math.sin(u*Math.PI)*(f.kind==='drop'?2:7)*s;
 return {x:Math.cos(f.angle)*f.distance*travel,y:Math.sin(f.angle)*f.distance*travel+(f.ballistic?(f.startHeight??0):0)-height,rotation:f.rotation+f.spin*u};
}
// All real flames share one grouped contact per insect per tick. Smoke alone is harmless.
export type BurnContact={x:number;y:number;radius:number;strength:number};
export class BugScene{
 feedback?:Feedback;
 ambient?:(flying:boolean)=>void;
 readonly ecology=new Ecology();
 resolving?:Result;
 readonly damageEngine=new DamageEngine(this,()=>this.events?.generation??1);
 private origin(){
  const r=this.resolving;
  if(r)return {generation:r.generation,id:r.id,source:r.source,time:r.time};
 }
 bite(a:Extract<Attack,{source:'creature'}>){
  const {attacker:b,target:t,reach,amount}=a;
  if(!reachable(b,t)||allies(b,t)||t===b||b.dead||t.dead||hidden(b)||hidden(t)||b.air||t.air||b.emergence||t.emergence||
     Math.hypot(b.x-t.x,b.y-t.y)>reach||!(amount>0))return 0;
  t.wounds=(t.wounds??0)+amount/shell(t);
  const dose=Math.min(a.toxin,1-(t.venom??0));
  if(dose>0){
   t.venom=(t.venom??0)+dose;
   (t.doses??=[]).push({amount:dose,by:b,origin:this.origin(),competition:a.competition});
  }
  retaliation(t,b);
  frightenBug(t,b.x,b.y,reach,true);
  if(t.wounds>=1){
   t.deathCause=a.competition?'competition':'predation';t.fatalOrigin=this.origin();
   if(killBug(t)){this.recordDeath(t);this.squashed++;}
  }
  if(!t.dead)this.feedback?.(t,'hit','creature',amount,this.resolving);
  return 1;
 }

 bugs:Bug[]=[];marks:Mark[]=[];readonly electricSmoke=new ElectricSmokeField();squashed=0;lastImpact=1;strikes=0;shocks=0;
 created=0;
 get population(){return population(this.bugs);}
 get pendingBroodLanding(){return this.bugs.some(b=>b.dead&&b.air&&!hidden(b)&&b.birth!=='brood'&&traits(b).brood&&b.size>=37&&b.deathCause!==undefined&&BROOD_CAUSES.has(b.deathCause));}
 rewards?:ReturnType<typeof import("./economy/rewards.ts").rewardScene>;
 private register(b:Bug){b.id=++this.created;this.bugs.push(b);this.rewards?.birth(b);return b;}
 private sizes:number[]=[];private colors:number[]=[];
 private started=false;
 private deaths=new WeakSet<Bug>();
 private events?:BugEvents;
 private broodRandom:()=>number;
 private bottomInset:number;
 constructor(broodRandom:()=>number=()=>Math.random(),events?:BugEvents,bottomInset=0){this.broodRandom=broodRandom;this.events=events;this.bottomInset=bottomInset;}
 private recordDeath(b:Bug){
  if(!b.dead||this.deaths.has(b))return;
  this.deaths.add(b);
  const point=b.deathAt??b;
  const cause=b.deathCause??'unknown';
  const origin=cause==='fire'?b.fireOrigin:cause==='acid'?b.acidOrigin:this.origin()??b.fatalOrigin;
  const event={target:b.id,cause,origin};
  this.feedback?.(b,'death',origin?.source,1,origin);
  this.resolving?.deaths.push(event);
  this.rewards?.death(b,event,point.x,point.y);
  this.events?.death(point.x,point.y,event);
 }
 private groundDeath(b:Bug,mark:Mark){
  this.recordDeath(b);
  if(!hidden(b))this.marks.push(mark);
  if(hidden(b)||b.birth==='brood'||!traits(b).brood)return;
  const children=broodPlan(b.size,b.deathCause,this.broodRandom);
  if(children.length&&this.events){
   this.events.brood(children,b.palette,b.x,b.y,b.size);
   this.feedback?.(b,'brood',undefined,1,b.fatalOrigin);
  }
 }
 spawn(w:number,h:number,request:{source:BirthSource;band:number;palette?:number;species:Species;role?:Species['role'];team?:string;point?:{x:number;y:number}}){
  const b=spawnBug(w,h,request.source==='manual'?Math.min(3,request.band):request.band,request.palette,request.point,request.species,request.role);
  b.birth=request.source;b.team=request.team;
  if(this.bottomInset>0&&(request.source==='manual'||request.source==='initial'))b.y=Math.min(b.y,bugBottomLimit(b,h,this.bottomInset));
  return this.register(b);
 }
 // Surface birth: all offspring register together, without an outlet or clipping.
 burstBrood(w:number,h:number,children:readonly BroodChild[],palette:number,x:number,y:number,parentSize:number){
  const start=rand(0,TAU);
  for(let i=0;i<children.length;i++){
   const angle=start+TAU*i/children.length+rand(-.12,.12);
   const radius=parentSize*.22;
   const b=this.spawn(w,h,{source:'brood',band:children[i].band,palette,species:roach,point:{x:x+Math.cos(angle)*radius,y:y+Math.sin(angle)*radius}});
   const m=b.size*.62;
   b.x=clamp(b.x,Math.min(m,w/2),Math.max(w-m,w/2));
   b.y=clamp(b.y,Math.min(m,h/2),this.bottomInset>0?bugBottomLimit(b,h,this.bottomInset):Math.max(h-m,h/2));
   const dx=b.x-x,dy=b.y-y;
   b.angle=Math.hypot(dx,dy)>1?Math.atan2(dy,dx):angle;
   cooldown(b);panic(b,b.angle);
  }
  return children.length;
 }
 emerge(w:number,h:number,x:number,y:number,angle:number,band:number,palette?:number,species=roach,source:BirthSource='ordinary',heading=angle){
  const b=this.spawn(w,h,{source,band,palette,point:{x,y},species});
  this.exit(b,x,y,angle,heading);
  return b;
 }
 admit(b:Bug,x:number,y:number,angle:number,heading=angle){
  this.register(b);
  this.exit(b,x,y,angle,heading);
 }
 private exit(b:Bug,x:number,y:number,angle:number,heading=angle){
  const {duration}=infestationConfig.emergence;
  b.angle=angle;panic(b,heading);
  const e={x,y,nx:Math.cos(angle),ny:Math.sin(angle),age:0,duration:rand(duration[0],duration[1])*traits(b).passage};
  b.emergence=e;
  emergencePosition(b,e);
 }
 // A continuous contact may ignite once; leaving and re-contacting can ignite again.
 private fireContacts=new WeakMap<Bug,WeakSet<Bug>>();
 fireTransfers=0;
 start(w:number,h:number){
  if(this.started||w<=0||h<=0)return;
  this.started=true;
  const colors=shuffleFive();
  for(const [i,band] of infestationConfig.initialBands.entries()){
   this.spawn(w,h,{source:'initial',band,palette:colors[i%colors.length],species:roach,point:{x:w*(i===0?.28:.72),y:h*(i===0?.36:.65)}});
  }
 }
 private add(w:number,h:number,point?:{x:number;y:number}){
  if(!this.sizes.length)this.sizes=shuffleFive().filter(i=>i<4);
  if(!this.colors.length)this.colors=shuffleFive();
  return this.spawn(w,h,{source:'manual',band:this.sizes.pop()!,palette:this.colors.pop()!,point,species:selectSpecies('manual',1,Math.random)});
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
   if(hidden(b))continue;
   if(weapon==='hammer'&&!hammerContact(b,radius))continue;
   const dx=b.x-x,dy=visualY(b)-y,distance=dx*dx+dy*dy;
   if(distance<best&&hitBug(b,x,y,radius)){hit=i;best=distance;}
  }
  const direct=hit>=0?this.bugs[hit]:undefined;
  // Every hammer contact, including a hit on another insect, transfers a radial impulse.
  for(const b of this.bugs)if(b!==direct&&!hidden(b)){if(weapon==='drill')frightenBug(b,x,y,13,false,random);else if((weapon!=='hammer'||hammerContact(b,radius))&&shockBug(b,x,y,radius,random))this.shocks++;else frightenBug(b,x,y,weapon==='smg'?13:radius,false,random);}
  if(hit>=0){
   const b=this.bugs[hit];
   if(b.dead){this.feedback?.(b,'remnant',weapon,.45,this.resolving);this.strikes++;this.lastImpact=.45;this.marks.push(makeSquash(b,'stain',.45,{x,y},0));return true;}
   const oldFatal=b.injury?.remaining??Infinity;
   const result=applyLocalImpact(b,x,y,radius,random,weapon==='smg'?2:1);
   this.lastImpact=result.intensity;this.strikes++;
   if(result.dead||(b.injury?.remaining??Infinity)<oldFatal){b.fatalOrigin=this.origin();b.deathCause=weapon==='smg'?'gun':weapon==='drill'?'mechanical':'hammer';}
   if(result.dead){
    killBug(b);this.recordDeath(b);this.squashed++;
    if(b.air){this.marks.push(makeSquash(b,'stain',Math.max(.6,result.intensity),{x:b.x,y:visualY(b)},result.detachedLegs.length));}
    else{this.bugs.splice(hit,1);const mark=makeSquash(b,weapon==='hammer'?'full':'collapse',Math.max(.6,result.intensity),undefined,result.detachedLegs.length);if(weapon!=='hammer')mark.spray=makeSquash(b,'full',Math.max(.6,result.intensity),undefined,result.detachedLegs.length).spray;this.groundDeath(b,mark);}
   }
   else{
    this.feedback?.(b,'hit',this.resolving?.source??weapon,result.intensity,this.resolving,result.delta);
    this.marks.push(makeSquash(b,result.detachedHead?'head':'stain',result.intensity,result.detachedHead?undefined:{x,y},result.detachedLegs.length));
    if(!b.emergence)b.angle+=rand(-.6,.6);
   }
  }else{
   // Repeated blows on a collapsed body can break it into smaller fragments.
   const corpse=this.marks.find(m=>(m.body==='full'||m.body==='collapse')&&Math.hypot(m.x-x,m.y-y)<m.size*.32+radius);
   if(corpse){
    corpse.body='stain';corpse.death=undefined;corpse.age=0;
    const debris=spawnBug(1,1,2,corpse.palette,{x:0,y:0});
    debris.x=corpse.x;debris.y=corpse.y;debris.size=corpse.size;debris.angle=corpse.angle;
    this.feedback?.({...debris,species:corpse.species,cold:corpse.cold},'remnant',weapon,.45,this.resolving);
    this.marks.push(makeSquash(debris,'stain',.45,{x,y},2));
    this.lastImpact=.45;this.strikes++;return true;
   }
  }
  return hit>=0;
 }
 field(kind:'laser'|'flamethrower'|'freeze'|'acid',x:number,y:number,radius:number,amount:number){
  let affected=0;
  for(const b of this.bugs){if(b.dead||hidden(b)||(b.emergence&&!hitBug(b,x,y,radius)))continue;const d=Math.hypot(b.x-x,visualY(b)-y);if(d>radius+b.size*.3)continue;affected++;const dose=amount*Math.max(.18,1-d/(radius+b.size*.3));
   if(kind==='freeze'){extinguishBody(b.burn);b.cold=clamp((b.cold??0)+dose*1.6,0,1);b.thermal=Math.max(0,(b.thermal??0)-dose*.5);}
   else if(kind==='acid'){b.acidOrigin=this.origin();frightenBug(b,x,y,radius,true);b.acidCoat=clamp((b.acidCoat??0)+dose*1.8,0,1);b.acidTime=BUG_ACID_DURATION;b.acidDamage=(b.acidDamage??0)+dose*1.05/traits(b).acid;if(b.acidDamage>=BUG_ACID_FATAL){b.deathCause='acid';if(killBug(b)){this.recordDeath(b);this.squashed++;}}}
   else {if(kind==='flamethrower'){if(!bodyFirePower(b.burn))b.fireOrigin=this.origin();b.burn=igniteBody(b.burn);}else b.laserSmokeHeat=(b.laserSmokeHeat??0)+dose*2;this.applyHeat(b,x,y,radius,dose*(kind==='laser'?2:1.25),dose,kind==='laser'?'laser':'fire');}
   if(!b.dead)this.feedback?.(b,'hit',kind,Math.min(1,dose),this.resolving);
  }return affected;
 }
 private applyHeat(b:Bug,x:number,y:number,radius:number,heat:number,dose:number,cause:DeathCause='fire'){
  if(b.dead)return;
  frightenBug(b,x,y,radius,true);b.cold=Math.max(0,(b.cold??0)-dose*2);b.thermal=(b.thermal??0)+heat/traits(b).heat;
  if(b.thermal>=1.4){b.deathCause=cause;b.thermalDeath=true;if(killBug(b)){this.recordDeath(b);this.squashed++;}}
 }
 burnSources(sources:readonly BurnContact[],amount:number){
  if(!sources.length||amount<=0)return 0;
  let affected=0;
  for(const b of this.bugs){if(b.dead||hidden(b))continue;let strongest:BurnContact|undefined,weight=0;
   for(const s of sources){const r=s.radius+b.size*.3,d=Math.hypot(b.x-s.x,visualY(b)-s.y);
    if(d>=r||(b.emergence&&!hitBug(b,s.x,s.y,s.radius)))continue;const f=(1-d/r)*clamp(s.strength,0,1);if(f>weight){weight=f;strongest=s;}}
   if(strongest){const dose=amount*weight;if(!bodyFirePower(b.burn))b.fireOrigin=this.origin();b.burn=igniteBody(b.burn);this.applyHeat(b,strongest.x,strongest.y,strongest.radius,dose*1.25,dose);if(!b.dead)this.feedback?.(b,'hit','fire',dose,this.resolving);affected++;}
  }
  return affected;
 }
 electrocute(x:number,y:number,scale=1){let affected=0;for(const b of this.bugs){if(!hidden(b)&&(!b.emergence||hitBug(b,x,y,52*scale))&&electrocuteBug(b,x,y,scale)){affected++;if(b.dead){this.recordDeath(b);this.squashed++;}else this.feedback?.(b,'hit','tesla',b.electric?.dose??0,this.resolving);}else releaseElectric(b.electric);}return affected;}
 releaseElectric(){for(const b of this.bugs)releaseElectric(b.electric);}
 blast(x:number,y:number,scale=1,random:()=>number=Math.random){
  let affected=0;
  for(let i=this.bugs.length-1;i>=0;i--){
   const b=this.bugs[i];if(hidden(b))continue;
   const oldFatal=b.injury?.remaining??Infinity,wasDead=!!b.dead,result=blastBug(b,x,y,scale,random);
   if(!result)continue;
   if(!wasDead&&(b.dead||(b.injury?.remaining??Infinity)<oldFatal))b.fatalOrigin=this.origin();
   if(result.airborne)this.shocks++;
   const hit=result.impact;
   if(!hit)continue;
   if(b.dead&&!wasDead){this.recordDeath(b);this.squashed++;}
   else this.feedback?.(b,wasDead?'remnant':'hit','bomb',hit.intensity,this.resolving,hit.delta);
   affected++;this.strikes++;this.lastImpact=hit.intensity;
   const mark=makeSquash(b,'stain',hit.intensity,{x:b.x,y:visualY(b)},hit.detachedLegs.length);
   const direction=Math.atan2(b.y-y,b.x-x);
   // Send detached insect fragments away from the explosion, not just along the hammer splash.
   for(const p of mark.spray){p.angle=direction+(random()-.5)*2.4;p.distance*=p.kind==='drop'?1.5:2.8;p.duration*=p.kind==='drop'?1.2:1.65;}
   if(hit.detachedHead){mark.spray.push({angle:direction+(random()-.5),distance:100*scale,radius:Math.max(2,b.size*.11),stretch:1.5,duration:.55,spin:10,rotation:b.angle,kind:'shell',tone:1});}
   for(const p of mark.spray)if(p.kind!=='drop'){p.ballistic=true;p.startHeight=(b.air?.z??0)*.78;}
   this.marks.push(mark);
   if(b.dead&&!b.air){this.bugs.splice(i,1);this.groundDeath(b,makeSquash(b,'collapse'));}
  }
  return affected;
 }
 private transferBodyFire(){
  // Snapshot donors before igniting recipients so chains advance in simulation
  // time, not array order. Smoke-only bodies and dead bodies are not donors.
  const donors=this.bugs.filter(b=>!b.dead&&!hidden(b)&&bodyFirePower(b.burn)>0),next=new WeakMap<Bug,WeakSet<Bug>>();
  // Store each potential recipient in one bucket. Check a 3x3 neighborhood
  // with a cell side at least as large as the greatest possible contact.
  const spatial=donors.length>=4&&this.bugs.length>=32;
  const cells=new Map<number,Bug[]>(),near:Bug[]=[];
  let size=1;
  if(spatial){
   for(const b of this.bugs)size=Math.max(size,b.size*.76);
   for(const b of this.bugs)if(!b.dead&&!hidden(b)){
    const key=Math.floor(b.x/size)+65536*Math.floor(b.y/size);
    let group=cells.get(key);if(!group)cells.set(key,group=[]);
    group.push(b);
   }
  }
  for(const a of donors){const contacts=new WeakSet<Bug>();next.set(a,contacts);
   if(spatial){
    near.length=0;
    const center=Math.floor(a.x/size)+65536*Math.floor(a.y/size);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
     const bucket=cells.get(center+i+j*65536);if(bucket)for(const b of bucket)near.push(b);
    }
   }
   for(const b of spatial?near:this.bugs){if(a===b||b.dead||hidden(b))continue;
    const radius=(a.size+b.size)*.38;
    const dz=height(a)-height(b);
    const dx=a.x-b.x,dy=a.y-b.y;
    if(dx*dx+dy*dy+dz*dz>radius*radius)continue;
    if((a.emergence&&!hitBug(a,b.x,b.y,b.size*.38))||(b.emergence&&!hitBug(b,a.x,a.y,a.size*.38)))continue;
    contacts.add(b);
    if(this.fireContacts.get(a)?.has(b)||bodyFirePower(b.burn)>0||(b.cold??0)>=.55)continue;
    b.fireOrigin=a.fireOrigin;b.burn=igniteBody(b.burn);frightenBug(b,a.x,a.y,radius,true);this.fireTransfers++;
   }
  }
  this.fireContacts=next;
 }
 advance(dt:number,w:number,h:number,coverage?:ThroughCoverage){
  if(dt>0)this.ecology.step(this.bugs,dt,this.damageEngine,crawlCapacity);
  if(coverage)decide(this.bugs,coverage,dt,w/390,crawlCapacity,(...args)=>this.exit(...args));
  if(dt>0)this.transferBodyFire();
  this.electricSmoke.step(dt);
  // Existing marks advance once; a newly landed burning insect transfers its
  // exact remaining flame/smoke timer, without a second update that frame.
  for(const m of this.marks){
   const previous=m.age;m.age+=dt;advanceDeath(m,previous,w,h);advanceBodyBurn(m.burn,dt);
   const strength=Math.max(bodySmokePower(m.burn),m.electricalSmoke||m.thermalSmoke&&!m.burn?corpseSmokeStrength(m.age):0);
   this.electricSmoke.emit(m,m.x,m.y,m.size,strength,dt);
  }
  let moving=false,flying=false;
  for(let i=this.bugs.length-1;i>=0;i--){
   const b=this.bugs[i],wasDead=!!b.dead,e=b.emergence,angle=b.angle;
   const remaining=b.injury?.remaining,x=b.x,y=b.y;
   advanceBug(b,dt,w,h,this.bottomInset);
   if(this.ambient&&!flying&&!b.dead&&!b.air&&!b.emergence&&!hidden(b)&&(x!==b.x||y!==b.y)){
    moving=true;flying=(b.hover??0)>0;
   }
   if(this.feedback&&!b.dead&&remaining!==undefined&&remaining>1&&b.injury&&b.injury.remaining<=1)
    this.feedback?.(b,'struggle',undefined,.4,b.fatalOrigin);
   if(b.dead){b.held=undefined;this.recordDeath(b);if(!wasDead)this.squashed++;}
   else if(e&&b.emergence&&!b.air&&!(b.electric?.stun)){
    if(b.escape?.state==='entering')enter(b,dt*coldMotion(b.cold??0));
    else if(e.reverse){
     enterBackwards(b,e,dt*coldMotion(b.cold??0));
    }else{
    if(!e.squeezing)e.age+=dt*coldMotion(b.cold??0);
    b.angle=angle;emergencePosition(b,e);
    if(e.age>=e.duration)leaveOutlet(b);
    }
   }
   if(b.dead&&!b.air){this.bugs.splice(i,1);this.groundDeath(b,makeSquash(b,'collapse'));}
   else if(!hidden(b)){const strength=Math.max(bodySmokePower(b.burn),b.dead?(b.electricalDeath||b.thermalDeath&&!b.burn?1:0):Math.max(livingSmokeStrength(b.electric?.dose??0),thermalSmokeStrength(b.burn?b.laserSmokeHeat??0:b.thermal??0)));this.electricSmoke.emit(b,b.x,visualY(b),b.size,strength,dt);}
  }
  if(moving)this.ambient?.(flying);
  // Avoid a one-frame overstay at the exact five-second boundary (100 × .05).
  this.marks=this.marks.filter(m=>m.age<5-1e-8);
 }
 reset(){this.rewards?.reset();for(const b of this.bugs)b.held=undefined;this.ecology.reset();this.created=0;this.bugs=[];this.marks=[];this.electricSmoke.reset();this.squashed=0;this.strikes=0;this.shocks=0;this.lastImpact=1;this.sizes=[];this.colors=[];this.fireContacts=new WeakMap();this.fireTransfers=0;this.started=false;this.deaths=new WeakSet();}
}
export function createBugMode(game:HTMLElement,nav:HTMLElement,events:BugEvents,rewards?:BugScene['rewards'],feedback?:Feedback,ambient?:BugScene['ambient']){
 const overlay=document.createElement('canvas');overlay.id='bug-overlay';overlay.hidden=true;overlay.style.display='none';overlay.setAttribute('aria-hidden','true');
 Object.assign(overlay.style,{pointerEvents:'none',zIndex:'1',position:'absolute',inset:'0'});
 const impact=game.querySelector<HTMLElement>('#impact-overlay');
 if(impact){game.insertBefore(overlay,impact);impact.style.zIndex='1';}else game.append(overlay);
 overlay.width=overlay.height=1;overlay.dataset.renderer='native-skeleton';
 const button=nav.querySelector<HTMLButtonElement>('#bugs')!;
 const hammer=nav.querySelector<HTMLButtonElement>('#hammer')!;
 const host=nativeScene(game.querySelector<HTMLCanvasElement>('#screen')!);let nativeDraw:BugDraw|undefined;
 let selected=false,frame=0,last=0,w=0,h=0,wakeMain:(()=>void)|undefined;
 const isIOS=!!(window as Window & {jsbridge_ios?:unknown}).jsbridge_ios;
 const scene=new BugScene(undefined,events,isIOS?IOS_BUG_BOTTOM_INSET:0);
 scene.rewards=rewards;scene.feedback=feedback;scene.ambient=ambient;
 function resize(){
  const nw=game.clientWidth,nh=game.clientHeight;
  if(nw!==w||nh!==h){for(const b of [...scene.bugs,...scene.marks]){b.x*=nw/Math.max(1,w);b.y*=nh/Math.max(1,h);if('emergence' in b&&b.emergence){b.emergence.x*=nw/Math.max(1,w);b.emergence.y*=nh/Math.max(1,h);}}scene.electricSmoke.resize(nw/Math.max(1,w),nh/Math.max(1,h));w=nw;h=nh;}

 }
 function report(){overlay.dataset.active=String(scene.bugs.length);overlay.dataset.squashed=String(scene.squashed);overlay.dataset.deadAirborne=String(scene.bugs.filter(b=>b.dead&&b.air).length);overlay.dataset.strikes=String(scene.strikes);overlay.dataset.stunned=String(scene.bugs.filter(b=>!b.dead&&(b.electric?.stun??0)>0).length);overlay.dataset.electricSmoke=String(scene.electricSmoke.puffs.length);overlay.dataset.burnSmoke=String(scene.electricSmoke.puffs.length);overlay.dataset.deathAnimations=JSON.stringify(scene.marks.filter(m=>m.death).map(m=>({kind:m.death!.kind,age:m.age,duration:m.death!.duration,activity:deathPose(m.death!,m.age).activity,x:m.x,y:m.y})));overlay.dataset.fireTransfers=String(scene.fireTransfers);overlay.dataset.burning=String([...scene.bugs,...scene.marks].filter(b=>bodyFirePower(b.burn)>0).length);overlay.dataset.afterFireSmoke=String([...scene.bugs,...scene.marks].filter(b=>!bodyFirePower(b.burn)&&bodySmokePower(b.burn)>0).length);overlay.dataset.charged=String(scene.bugs.filter(b=>!b.dead&&electricPower(b.electric)>0).length);overlay.dataset.shocks=String(scene.shocks);overlay.dataset.airborne=String(scene.bugs.filter(b=>b.air&&b.air.z>.5).length);overlay.dataset.injured=String(scene.bugs.filter(b=>b.injury).length);overlay.dataset.headless=String(scene.bugs.filter(b=>b.injury?.headless).length);overlay.dataset.spray=String(scene.marks.reduce((n,m)=>n+m.spray.filter(f=>f.kind==='drop').length,0));overlay.dataset.fragments=String(scene.marks.reduce((n,m)=>n+m.spray.filter(f=>f.kind!=='drop').length,0));overlay.dataset.bursts=JSON.stringify(scene.marks.map(m=>({pattern:m.pattern,age:m.age,drops:m.spray.filter(f=>f.kind==='drop').length,fragments:m.spray.filter(f=>f.kind!=='drop').length})));overlay.dataset.targets=JSON.stringify(scene.bugs.filter(b=>!hidden(b)).map(b=>[Math.round(b.x),Math.round(visualY(b))]));overlay.dataset.variants=JSON.stringify(scene.bugs.filter(b=>!hidden(b)).map(b=>({id:b.id,species:traits(b).id,state:b.escape?.state??(b.emergence?'emerging':'normal'),size:b.size,color:palettes[b.palette].name,dead:!!b.dead,limbMotion:limbMotion(b),injured:!!b.injury,headless:!!b.injury?.headless,angle:b.angle,shape:b.shape,emerging:b.emergence?.age,opening:b.emergence&&[b.emergence.x,b.emergence.y],height:b.air?.z??0,panic:panicLevel(b),capacity:crawlCapacity(b),drive:crawlDrive(b),baseSpeed:b.speed,ground:[b.x,b.y],electricAfter:b.electric?.after??0,electricPower:electricPower(b.electric),electricMobility:electricMobility(b.electric),thermal:b.thermal??0,burnRemaining:b.burn?.remaining??0,burnSmokeRemaining:b.burn?.smoke??0,damage:b.damage??Array(traits(b).zones.length).fill(0)})));if(selected)game.dataset.mode='bugs';else if(!game.dataset.mode||game.dataset.mode==='bugs')game.dataset.mode='hammer';}
 function visibility(on:boolean){overlay.hidden=!on;overlay.style.display=on?'block':'none';}
 function wake(){if(!frame){last=0;frame=1;}wakeMain?.();}
 function clearRemainsStats(){
  if(__SD_DEVELOPER_BUILD__)Object.assign(host.canvas.dataset,{remains:'0',settled:'0',remainsPasses:'0',remainsBytes:'0',remainsComposite:'0',remainsBaked:'0',remainsWrites:'0',remainsPrep:'0',remainsTiles:'0'});
 }
 function reset(){frame=0;last=0;nativeDraw?.resetRemains();
  clearRemainsStats();
  scene.reset();resize();scene.start(w,h);host.setBugs(undefined);visibility(false);report();wake();}
 function tick(ms:number,coverage:ThroughCoverage){
  resize();const dt=last?Math.max(0,Math.min(.05,(ms-last)/1000)):0;last=ms;
  scene.advance(dt,w,h,coverage);rewards?.draw();
  visibility(false);overlay.dataset.renderer='native-skeleton';host.setBugs(base=>{nativeDraw??=new BugDraw(host);nativeDraw.draw(scene,w,ms,base);
   if(__SD_DEVELOPER_BUILD__){
    const data=host.canvas.dataset;
    data.remains=String(scene.marks.length);data.settled=String(nativeDraw.cachedMarks);
    data.remainsComposite=String(nativeDraw.composite.reused);data.remainsBaked=String(nativeDraw.composite.baked);
    data.remainsTiles=String(nativeDraw.composite.tiles.retained);
    data.remainsPrep=nativeDraw.markPrep.toFixed(2);
    data.remainsWrites=String(nativeDraw.markWrites);
    data.remainsPasses=String(nativeDraw.markPasses);data.remainsBytes=String(nativeDraw.markBytes);
   }
  });
  if(scene.bugs.length||scene.marks.length||scene.electricSmoke.puffs.length)frame=1;else{frame=0;visibility(false);host.setBugs(undefined);nativeDraw?.resetRemains();
   clearRemainsStats();
  }
 }
 function setActive(on:boolean){
  selected=on;
  hammer.setAttribute('aria-pressed',String(!on));button.setAttribute('aria-pressed',String(on));
  report();
 }
 function place(x:number,y:number){resize();scene.place(x,y,w,h);wake();}
 function placeRandom(){if(!selected)return;resize();const r=game.getBoundingClientRect(),dock=nav.getBoundingClientRect();const visible=nav.hidden?h:Math.max(0,Math.min(h,(dock.top-r.top)*h/Math.max(1,r.height)));const b=scene.placeRandom(w,h,visible);if(b)wake();return b;}
 function attack(request:Attack){
  resize();
  const result=scene.damageEngine.resolve(request,w/390);
  if(request.source==='tesla')report();
  if(result.affected||scene.bugs.some(b=>b.air))wake();
  return result;
 }
 resize();scene.start(w,h);if(scene.bugs.length)wake();
 report();return {button,hammer,engine:scene.damageEngine,testScene:import.meta.env.DEV?scene:undefined,
  get population(){return scene.population;},get pendingBroodLanding(){return scene.pendingBroodLanding;},get created(){return scene.created;},
  emerge(x:number,y:number,angle:number,band:number,palette?:number,species?:Species,source?:BirthSource,heading?:number){resize();scene.emerge(w,h,x,y,angle,band,palette,species,source,heading);wake();},
  admit(b:Bug,x:number,y:number,angle:number,heading=angle){resize();scene.admit(b,x,y,angle,heading);wake();},
  burstBrood(children:readonly BroodChild[],palette:number,x:number,y:number,parentSize:number){resize();const count=scene.burstBrood(w,h,children,palette,x,y,parentSize);if(count)wake();return count;},
  // Publish poses and counters together after this frame's births.
  broodReport(events:number,born:number,pending:number){report();overlay.dataset.broodEvents=String(events);overlay.dataset.broodBorn=String(born);overlay.dataset.broodPending=String(pending);},
  setWake(fn:()=>void){wakeMain=fn;},advance(ms:number,coverage:ThroughCoverage){if(frame)tick(ms,coverage);},get animating(){return !!frame;},setActive,place,placeRandom,attack,releaseElectric(){scene.releaseElectric();},reset,get active(){return selected;},get impactStrength(){return scene.lastImpact;}};
}
