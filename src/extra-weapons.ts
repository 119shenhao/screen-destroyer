import {materialProfiler as mp} from './material-profiler.ts';
import {MaterialDose} from './material-dose.ts';
import {CaseLandingQueue,smgCaseLandingDelay} from './smg-case-audio.ts';
import {paintEnergyTool,paintShotgun,TOOL_ART_REV,SHOTGUN_ART_REV} from './engine-native/tool-art.ts';
import {LAYER,layerAt,FIELD_LIMITS,fieldMaturity} from './material-layers.ts';
import {LaserFeedback,laserContactLayer,laserContactDose,type LaserContactLayer} from './laser-feedback.ts';
import {weaponFX,muzzle} from './engine-native/weapon-fx.ts';
import {smgTracerAlpha,smgTracerProfile} from './smg.ts';
import {ink,type Point as NativePoint} from './engine-native/shapes.ts';
import {BulletMarks} from './engine-native/bullet-marks.ts';
import {bakeArt,type ModelPose} from './engine-native/models.ts';
import {AcidEffects,acidStage,acidLevel,acidWeight,ACID_IMPACT_RADIUS,ACID_SUPPORT,ACID_POOL_LIFE,ACID_SETTLE_TIME,acidRunoffFade} from './acid-effects.ts';
import {ColdMist,FrostSurface,frostLevel,frostWeight,FREEZE_CONTACT_RADIUS,paintBrokenFrost} from './freeze-effects.ts';
import {LaserScars,laserLevel,LASER_SUPPORT,LASER_MAX_DEPTH} from './laser-scars.ts';
import {makeBoard} from './board.ts';
import {thermalStage,thermalWeight,paintThermalDamage,THERMAL_SUPPORT} from './thermal-damage.ts';
import {FlameJet} from './flame-jet.ts';
import {paintShotgunFlash,muzzleFlashAlpha,SHOTGUN_FLASH_DURATION} from './muzzle-flash.ts';
import {paintBulletHole,type BulletHole} from './bullet-hole.ts';
import {renderRatio,renderSize} from './resolution.ts';
import {FireSimulation,type FireSource} from './fire-particles.ts';
import {collectFire,renderSharedFire} from './engine-native/combustion.ts';
import type {EffectStamp} from './engine-native/effect-sprites.ts';
import {acidJetProfile,ACID_DROPLETS} from './acid-effects.ts';
import {paintGlassFleck} from './glass-spray.ts';
import {NativeDamageSurface} from './engine-native/surface.ts';
import {nativeScene} from './engine-native/scene.ts';
import {drawNativeLiquid,liquidStamps,type LiquidContact} from './engine-native/liquid.ts';
export const EXTRA_MODES=['laser','flamethrower','freeze','acid','shotgun'] as const;
export type ExtraMode=typeof EXTRA_MODES[number];
export type FieldMode='laser'|'flamethrower'|'freeze'|'acid';
type Point={x:number;y:number};
type ShotgunVolley={origin:Point;impacts:Point[];height:number};
type ShotgunMuzzlePuff={x:number;y:number;height:number;angle:number;born:number};
export const SHOTGUN_MUZZLE_SMOKE_LIFE=.44,MAX_SHOTGUN_MUZZLE_SMOKE=32;
// Reuse the SMG's translucent round smoke sprite and motion; enlarge only the cosmetic diameter.
export function shotgunMuzzleSmokeStamp(p:ShotgunMuzzlePuff,t:number,h:number):EffectStamp|undefined{
 const age=t-p.born;if(age<0||age>=SHOTGUN_MUZZLE_SMOKE_LIFE)return;
 return {kind:'smg-smoke',x:p.x,y:p.y*h/Math.max(1,p.height),w:24,h:24,angle:0,alpha:(1-age/SHOTGUN_MUZZLE_SMOKE_LIFE)*.22,vx:Math.cos(p.angle)*25,vy:-35,age,accel:0,growth:5,spin:0};
}
export function shotgunMuzzlePose(aim:Point,h:number,age:number){
 const tip={x:aim.x>195?135:255,y:Math.max(50,h-146)},angle=Math.atan2(aim.y-tip.y,aim.x-tip.x),recoil=Math.max(0,1-age/.16)*8;
 const x=tip.x-Math.cos(angle)*recoil,y=tip.y-Math.sin(angle)*recoil,mirror=Math.cos(angle)<0?-1:1;
 // The baked barrel occupies local y=-9..0 and ends at x=0. Transform its center exactly like the model.
 const barrelY=-4.5*mirror;
 return {x,y,angle,mirror,muzzleX:x-Math.sin(angle)*barrelY,muzzleY:y+Math.cos(angle)*barrelY};
}
// Cosmetic game-space animation; never participates in damage.
export const SHOTGUN_CASE_FX={length:18,height:8,gravity:380,life:1.8,portX:-96,portY:-3,kickX:25,kickY:14,kickTime:.055,referenceTilt:.4,vxMin:150,vxRange:65,vyMin:320,vyRange:80,spinMin:19,spinRange:11,max:32} as const;
export type ShotgunCase={x:number;bottom:number;vx:number;vy:number;kickX:number;kickY:number;angle:number;spin:number;born:number};
export function shotgunCase(p:ReturnType<typeof shotgunMuzzlePose>,h:number,t:number,random:()=>number=Math.random):ShotgunCase{
 const k=SHOTGUN_CASE_FX,c=Math.cos(p.angle),s=Math.sin(p.angle),sign=p.mirror;
 const x=p.x+c*k.portX-s*k.portY*sign,y=p.y+s*k.portX+c*k.portY*sign;
 const delta=p.angle-(-Math.PI/2+sign*k.referenceTilt),ca=Math.cos(delta),sa=Math.sin(delta);
 const bx=sign*(k.vxMin+k.vxRange*random()),by=-(k.vyMin+k.vyRange*random());
 const kx=sign*k.kickX,ky=-k.kickY;
 return {x,bottom:h-y,vx:ca*bx-sa*by,vy:sa*bx+ca*by,kickX:ca*kx-sa*ky,kickY:sa*kx+ca*ky,angle:p.angle+(random()-.5)*.8,spin:sign*(k.spinMin+k.spinRange*random()),born:t};
}
export function shotgunCaseLandingDelay(p:ShotgunCase){const k=SHOTGUN_CASE_FX;return smgCaseLandingDelay({...p,scale:1},k.gravity,k.length,k.kickTime);}
export function shotgunCaseStamp(p:ShotgunCase,t:number,h:number):EffectStamp|undefined{
 const k=SHOTGUN_CASE_FX,age=t-p.born;if(age<0||age>=k.life)return;
 const snap=1-Math.exp(-age/k.kickTime),x=p.x+p.kickX*snap,y=h-p.bottom+p.kickY*snap;
 const X=x+p.vx*age,Y=y+p.vy*age+k.gravity*age*age;
 if((age>.45&&Y>h+k.length&&p.vy+2*k.gravity*age>0)||X< -k.length||X>390+k.length)return;
 return {kind:'shotgun-case',x,y,w:k.length,h:k.height,alpha:1,angle:p.angle,vx:p.vx,vy:p.vy,age,accel:k.gravity,spin:p.spin};
}
export function shotgunTracerSegments(origin:Point,impact:Point,seed:number){
 const p=smgTracerProfile(seed),dx=impact.x-origin.x,dy=impact.y-origin.y;
 return p.segments.map(q=>({start:[origin.x+dx*q.start,origin.y+dy*q.start] as NativePoint,end:[origin.x+dx*q.end,origin.y+dy*q.end] as NativePoint,alpha:p.brightness*q.brightness,width:p.width*q.width}));
}
export function freezeStressStage(v:number){return v>=4.6?4:v>=2.9?3:v>=1.3?2:v>=.4?1:0;}
type Cell=Point&{coldDepth:number;heat:number;thermalDepth:number;laserDepth:number;ice:number;acid:number;burn:number;wet:number;seed:number;fireUntil:number;hole:number;shattered:boolean;spread:number;spreadAt:number};
type Particle=Point&{vx:number;vy:number;age:number;life:number;size:number;opacity?:number;kind:'spark'|'ice'|'acid'|'glass'|'smoke'|'steam'};
export const GUN_IMPACT_SMOKE_COUNT=9;
export function gunImpactSmokeOpacity(weapon:'smg'|'shotgun'){return weapon==='smg'?.5:1;}
export function extraParticleAlpha(p:Pick<Particle,'age'|'life'|'opacity'>){return clamp(1-p.age/p.life,0,1)*(p.opacity??1);}
export function makeExtraParticle(x:number,y:number,kind:Particle['kind'],random:()=>number=Math.random):Particle{
 const a=random()*TAU,s=35+random()*125,soft=kind==='smoke'||kind==='steam';
 return {x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-20,age:0,life:soft?1.1:.25+random()*.5,size:soft?9+random()*8:1+random()*3,kind};
}
type Pool=Point&{vx:number;vy:number;life:number;expires:number;born?:number;ox?:number;oy?:number;seed?:number};
type AcidDose=Point&{amount:number};
type Hit=(kind:ExtraMode,x:number,y:number,radius:number,amount:number,glass?:boolean)=>void;
const TAU=Math.PI*2,clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export const GRID=10,DAMAGE_TILE=64,MAX_FIRE_SOURCES=8,MAX_ACID_POOLS=26,ACID_INTERVAL=.10;
// Grid positions, including the nearest edge center, are the only storage bound.
export function gridCapacity(w:number,h:number){return (Math.round(w/GRID)+1)*(Math.round(h/GRID)+1);}
export class ExtraState{
 doseField=new MaterialDose();
 materialAt:(x:number,y:number)=>number=()=>0;
 materialFootprint?:(x:number,y:number,half:number)=>number;
 private contactDepth(x:number,y:number){const depth=this.materialAt(x,y);return depth===LAYER.VOID&&this.materialFootprint?this.materialFootprint(x,y,GRID/2):depth;}
 puncture?:(hole:BulletHole)=>void;
 pelletImpact?:(x:number,y:number)=>{glass:boolean;after:number};
 shotgunVolley?:ShotgunVolley;
 readonly shotgunMuzzleSmoke:ShotgunMuzzlePuff[]=[];
 readonly shotgunCases:ShotgunCase[]=[];
 private readonly caseLandings=new CaseLandingQueue();
 shotgunCaseEmitted=0;
 caseStamps(t:number,h:number):EffectStamp[]{const stamps:EffectStamp[]=[];for(const p of this.shotgunCases){const stamp=shotgunCaseStamp(p,t,h);if(stamp)stamps.push(stamp);}return stamps;}
 clearShotgunMuzzleSmoke(){this.shotgunMuzzleSmoke.length=0;}
 muzzleSmokeStamps(t:number,h:number):EffectStamp[]{const stamps:EffectStamp[]=[];for(const p of this.shotgunMuzzleSmoke){const stamp=shotgunMuzzleSmokeStamp(p,t,h);if(stamp)stamps.push(stamp);}return stamps;}
 cells=new Map<string,Cell>();readonly pelletHoles:BulletHole[]=[];private pelletId=0;pools:Pool[]=[];private acidPending=new Map<string,AcidDose>();private nextAcid=0;private nextPool=0;readonly dynamic=new Set<Cell>();readonly dirty=new Set<string>();full=true;stage=0;revision=0;materialRevision=0;hits=0;held=false;mode?:ExtraMode;aim:Point={x:195,y:150};last:Point={x:195,y:150};next=0;flash=-10;laserLayer:LaserContactLayer=1;
 // Quantize only the paint signature; physics keeps its full precision.
 private visual(c:Cell){let v=freezeStressStage(c.coldDepth);for(const n of [thermalStage(c.thermalDepth),laserLevel(c.laserDepth),layerAt('laser',c.laserDepth),Math.floor(c.burn*12),frostLevel(c.ice),acidLevel(c.acid),acidStage(c.acid),Math.floor(c.hole*12),Math.floor(c.wet*6)])v=v*16+n;return v*16+Number(c.shattered)*8+Number(c.burn>.66)*4+Number(c.acid>.64)*2+Number(c.hole>.8);}
 readonly materialDirty=new Map<string,Cell>();
 private materialKeys=new WeakMap<Cell,number>();
 private checkMaterial(c:Cell){const k=(((((layerAt('thermal',c.thermalDepth)*16+laserLevel(c.laserDepth))*8+layerAt('laser',c.laserDepth))*8+layerAt('acid',c.acid))*8+layerAt('freeze',c.coldDepth))*2+Number(c.hole>.8))*16+fieldMaturity(c);if(this.materialKeys.get(c)!==k){this.materialKeys.set(c,k);this.materialDirty.set(this.key(c.x,c.y),c);this.materialRevision++;}}
 private mark(c:Cell){this.checkMaterial(c);const pad=Math.max(c.thermalDepth>0?THERMAL_SUPPORT:15,c.laserDepth>0?LASER_SUPPORT:15,c.acid>0?ACID_SUPPORT:15);for(let x=Math.floor((c.x-pad)/DAMAGE_TILE);x<=Math.floor((c.x+pad)/DAMAGE_TILE);x++)for(let y=Math.floor((c.y-pad)/DAMAGE_TILE);y<=Math.floor((c.y+pad)/DAMAGE_TILE);y++)this.dirty.add(x+':'+y);this.revision++;}
 private track(c:Cell,t:number){if(c.heat>0||c.wet>0||c.fireUntil>t)this.dynamic.add(c);else this.dynamic.delete(c);}
 takeDirty(){const out=[...this.dirty];this.dirty.clear();return out;}
 fireSources(t:number,scale:number):FireSource[]{
  // Stable world-space groups, not one costly plume per 10px damage cell.
  const groups=new Map<string,{c:Cell;count:number;until:number}>();
  for(const c of this.dynamic){if(c.fireUntil<=t)continue;const x=Math.floor(c.x/32),y=Math.floor(c.y/32),key=x+':'+y;const old=groups.get(key);
   if(old){old.count++;old.until=Math.max(old.until,c.fireUntil);}
   else groups.set(key,{c,count:1,until:c.fireUntil});
  }
  return [...groups.entries()].sort((a,b)=>b[1].until-a[1].until).slice(0,MAX_FIRE_SOURCES).map(([id,v])=>({id,x:v.c.x*scale,y:v.c.y*scale,scale:scale*(.8+Math.min(.35,v.count*.055)),rate:Math.min(58,38+v.count*4),fade:clamp((v.until-t)/.7,0,1)}));
 }
 private key(x:number,y:number){return Math.round(x/GRID)+':'+Math.round(y/GRID);}
 cell(x:number,y:number){const k=this.key(x,y);let c=this.cells.get(k);if(!c){c={x:Math.round(x/GRID)*GRID,y:Math.round(y/GRID)*GRID,coldDepth:0,heat:0,thermalDepth:0,laserDepth:0,ice:0,acid:0,burn:0,wet:0,seed:Math.random()*TAU,fireUntil:0,hole:0,shattered:false,spread:0,spreadAt:0};this.cells.set(k,c);}return c;}
 dose(kind:FieldMode,x:number,y:number,amount:number,t:number,weight=1){
  const material=this.contactDepth(Math.round(x/GRID)*GRID,Math.round(y/GRID)*GRID);if(material>=LAYER.VOID&&kind!=='freeze')return;
  const c=this.cell(x,y);if(!c)return;const before=this.visual(c);
  if(kind==='freeze'){c.heat=Math.max(0,c.heat-amount);c.fireUntil=Math.min(c.fireUntil,t);c.ice=Math.max(c.ice,Math.min(weight,c.ice+amount*weight));c.wet=0;c.shattered=false;if(material<LAYER.VOID&&c.ice>=.68&&weight>=.55)c.coldDepth=this.doseField.apply(c.x,c.y,'freeze',material,amount*weight*.85,FIELD_LIMITS.freeze);}
  else if(kind==='acid'){c.acid=this.doseField.apply(c.x,c.y,'acid',material,amount*(1+c.heat*.4),FIELD_LIMITS.acid);}
  else if(kind==='laser'){c.laserDepth=this.doseField.apply(c.x,c.y,'laser',material,amount,LASER_MAX_DEPTH);c.ice=0;c.wet=0;c.shattered=false;c.heat=clamp(c.heat+amount,0,1);}
  else {const melt=Math.min(c.ice,amount*1.4);c.ice-=melt;c.wet=clamp(c.wet+melt,0,1);c.heat=clamp(c.heat+amount,0,1);c.burn=clamp(c.burn+amount*.32,0,1);c.thermalDepth=this.doseField.apply(c.x,c.y,'thermal',material,amount*weight,FIELD_LIMITS.thermal);if(c.heat>.55){if(c.fireUntil<=t){c.spread=2;c.spreadAt=t+.45;}c.fireUntil=Math.max(c.fireUntil,t+2.8);}}
  this.stage=Math.max(this.stage,freezeStressStage(c.coldDepth),acidStage(c.acid),thermalStage(c.thermalDepth),Math.min(4,layerAt('laser',c.laserDepth)),c.hole>.8?4:c.hole>.18||c.burn>.45||c.acid>.65?3:1);if(before!==this.visual(c))this.mark(c);else this.checkMaterial(c);this.track(c,t);
 }
 shatter(x:number,y:number,r=28){let n=0;for(const c of this.cells.values())if(c.ice>.45&&Math.hypot(c.x-x,c.y-y)<r){c.ice=0;const glass=this.materialAt(c.x,c.y)<LAYER.LCD;c.shattered=glass;if(glass)c.hole=Math.max(c.hole,.22);this.mark(c);n++;}if(n){this.stage=Math.max(this.stage,2);}return n;}
 start(mode:ExtraMode,x:number,y:number,t:number,w:number,h:number,hit:Hit){
  this.mode=mode;this.aim={x,y};this.last={x,y};this.held=true;this.next=t;if(mode==='acid')this.nextPool=t;
  this.shotgunVolley=undefined;
  if(mode!=='shotgun')this.clearShotgunMuzzleSmoke();
  if(mode==='shotgun'){this.flash=t;this.hits++;const origin=shotgunMuzzlePose(this.aim,h,0);if(this.shotgunMuzzleSmoke.length>=MAX_SHOTGUN_MUZZLE_SMOKE)this.shotgunMuzzleSmoke.shift();this.shotgunMuzzleSmoke.push({x:origin.muzzleX,y:origin.muzzleY,height:h,angle:origin.angle,born:t});const volley:ShotgunVolley={origin:{x:origin.muzzleX,y:origin.muzzleY},impacts:[],height:h};this.shotgunVolley=volley;for(let i=0;i<8;i++){const a=i*2.399963+Math.random()*.8,r=i===0?0:10+Math.sqrt(i)*10,px=clamp(x+Math.cos(a)*r,0,w),py=clamp(y+Math.sin(a)*r,0,h);volley.impacts.push({x:px,y:py});const contact=this.pelletImpact?.(px,py);if(contact)this.stage=Math.max(this.stage,contact.after);const glass=contact?.glass??(this.materialAt(px,py)<2);if(glass){this.pelletHoles.push({id:this.pelletId++,x:px/Math.max(1,w),y:py/Math.max(1,h),seed:Math.random()});this.puncture?.(this.pelletHoles[this.pelletHoles.length-1]!);this.revision++;}hit(mode,px,py,5,1,glass);}this.stage=Math.max(this.stage,this.pelletImpact?1:3);this.held=false;if(this.shotgunCases.length>=SHOTGUN_CASE_FX.max)this.shotgunCases.shift();const shell=shotgunCase(origin,h,t);this.shotgunCases.push(shell);this.caseLandings.add(t+shotgunCaseLandingDelay(shell));this.shotgunCaseEmitted++;}
 }
 move(x:number,y:number){this.aim={x,y};}
 stop(){this.held=false;}
 reset(){this.doseField.resetLocal();this.stop();this.shotgunVolley=undefined;this.clearShotgunMuzzleSmoke();this.shotgunCases.length=0;this.caseLandings.clear();this.shotgunCaseEmitted=0;this.cells.clear();this.materialDirty.clear();this.pelletHoles.length=0;this.pelletId=0;this.pools=[];this.acidPending.clear();this.nextAcid=this.nextPool=0;this.dynamic.clear();this.dirty.clear();this.full=true;this.stage=0;this.hits=0;this.flash=-10;this.laserLayer=1;this.revision++;this.materialRevision++;}
 step(t:number,dt:number,w:number,h:number,hit:Hit,onCaseLanding:()=>void=()=>{}){
  dt=clamp(dt,0,.05);
  while(this.shotgunMuzzleSmoke.length&&t-this.shotgunMuzzleSmoke[0].born>=SHOTGUN_MUZZLE_SMOKE_LIFE)this.shotgunMuzzleSmoke.shift();
  while(this.shotgunCases.length&&t-this.shotgunCases[0].born>=SHOTGUN_CASE_FX.life)this.shotgunCases.shift();
  this.caseLandings.advance(t,onCaseLanding);
  if(this.held&&this.mode&&this.mode!=='shotgun'&&t>=this.next){
   const mode=this.mode,interval=mode==='laser'?.045:.09;this.next=t+interval;this.hits++;
   const {x,y}=this.aim,dx=x-this.last.x,dy=y-this.last.y,steps=Math.min(32,Math.max(1,Math.ceil(Math.hypot(dx,dy)/7)));
   if(mode==='laser'){const cx=Math.round(x/GRID)*GRID,cy=Math.round(y/GRID)*GRID;this.laserLayer=laserContactLayer(Math.max(this.materialAt(cx,cy),layerAt('laser',this.cells.get(this.key(x,y))?.laserDepth??0)));}
   const touched=new Set<string>(),freezeContacts=new Map<string,{x:number;y:number;weight:number}>(),acidContacts=new Map<string,{x:number;y:number;weight:number}>(),thermalContacts=new Map<string,{x:number;y:number;weight:number}>();
   const maxX=Math.round(w/GRID)*GRID,maxY=Math.round(h/GRID)*GRID;
   for(let i=1;i<=steps;i++){const px=this.last.x+dx*i/steps,py=this.last.y+dy*i/steps;
    if(mode==='laser'){const key=this.key(px,py);if(!touched.has(key)){touched.add(key);const cx=Math.round(px/GRID)*GRID,cy=Math.round(py/GRID)*GRID;const depth=laserContactLayer(Math.max(this.materialAt(cx,cy),layerAt('laser',this.cells.get(key)?.laserDepth??0)));this.dose(mode,px,py,laserContactDose(depth),t);}}
    else if(mode==='acid'){
     const r=ACID_IMPACT_RADIUS;
     for(let gx=Math.ceil(Math.max(0,px-r)/GRID)*GRID;gx<=Math.min(maxX,px+r);gx+=GRID)for(let gy=Math.ceil(Math.max(0,py-r)/GRID)*GRID;gy<=Math.min(maxY,py+r);gy+=GRID){const weight=acidWeight(Math.hypot(gx-px,gy-py));if(weight<=0)continue;const key=this.key(gx,gy),old=acidContacts.get(key);if(!old||weight>old.weight)acidContacts.set(key,{x:gx,y:gy,weight});}
     if(i===steps&&t>=this.nextPool){this.nextPool=t+.12;if(this.pools.length>=MAX_ACID_POOLS)this.pools.shift();this.pools.push({x:px,y:py,ox:px,oy:py,born:t,seed:Math.random()*10000,vx:(Math.random()-.5)*9,vy:0,life:ACID_POOL_LIFE,expires:t+ACID_POOL_LIFE});}
    }
    else if(mode==='freeze'){
     // Sample actual grid centers against the real aim, not a shifted stencil.
     const r=FREEZE_CONTACT_RADIUS;
     for(let gx=Math.ceil(Math.max(0,px-r)/GRID)*GRID;gx<=Math.min(maxX,px+r);gx+=GRID)for(let gy=Math.ceil(Math.max(0,py-r)/GRID)*GRID;gy<=Math.min(maxY,py+r);gy+=GRID){
      const weight=frostWeight(Math.hypot(gx-px,gy-py));if(weight<=0)continue;
      const key=this.key(gx,gy),prev=freezeContacts.get(key);if(!prev||prev.weight<weight)freezeContacts.set(key,{x:gx,y:gy,weight});
     }
    }
    else {const r=30;for(let gx=Math.ceil(Math.max(0,px-r)/GRID)*GRID;gx<=Math.min(maxX,px+r);gx+=GRID)for(let gy=Math.ceil(Math.max(0,py-r)/GRID)*GRID;gy<=Math.min(maxY,py+r);gy+=GRID){const distance=Math.hypot(gx-px,gy-py);if(distance>r)continue;const weight=thermalWeight(distance),key=this.key(gx,gy),old=thermalContacts.get(key);if(!old||weight>old.weight)thermalContacts.set(key,{x:gx,y:gy,weight});}}
   }
   for(const q of thermalContacts.values())this.dose('flamethrower',q.x,q.y,.13,t,q.weight);
   for(const q of acidContacts.values())this.dose('acid',q.x,q.y,.22*q.weight,t);
   for(const q of freezeContacts.values())this.dose('freeze',q.x,q.y,.16*q.weight,t,q.weight);
   hit(mode,x,y,mode==='laser'?8:mode==='acid'?22:mode==='freeze'?32:42,mode==='laser'?.22:mode==='acid'?.25:.12);this.last={x,y};
  }
  // Keep smooth falling droplets but batch expensive corrosion and insect contacts at 10Hz.
  // One accumulated dose per damage cell, including overlapping liquid at the bottom.
  for(const p of this.pools){
   p.life=Math.max(0,p.expires-t);if(p.life<=0)continue;
   const age=p.born===undefined?ACID_SETTLE_TIME+1:t-p.born;
   if(age>=ACID_SETTLE_TIME){p.vy=Math.min(49,p.vy+dt*31);p.x=clamp(p.x+p.vx*dt,0,w);p.y=clamp(p.y+p.vy*dt,0,h);}
   // Initially a wet contact patch, later a gravity-driven rivulet.

   const key=this.key(p.x,p.y),old=this.acidPending.get(key);
   if(old)old.amount+=dt*.85;else this.acidPending.set(key,{x:p.x,y:p.y,amount:dt*.85});
  }
  this.pools=this.pools.filter(p=>p.life>0);
  if(this.acidPending.size&&(t>=this.nextAcid||!this.pools.length)){
   this.nextAcid=t+ACID_INTERVAL;const contacts=new Map<string,AcidDose>();
   for(const q of this.acidPending.values()){
    this.dose('acid',q.x,q.y,q.amount,t);
    const key=Math.floor(q.x/20)+':'+Math.floor(q.y/20),old=contacts.get(key);
    if(old)old.amount+=q.amount;else contacts.set(key,{...q});
   }
   this.acidPending.clear();
   for(const q of contacts.values())hit('acid',q.x,q.y,14,Math.min(.22,q.amount*.32/.85));
  }
  // A limited two-generation flame front; fresh fuel is created only at nearby cells.
  // Collect before applying to avoid recursive ignition in the same frame.
  const spread:{x:number;y:number;depth:number}[]=[];
  for(const c of this.dynamic){const before=this.visual(c);if(c.heat>0)c.heat=Math.max(0,c.heat-dt*.48);if(c.wet>0)c.wet=Math.max(0,c.wet-dt*.13);if(c.fireUntil>t){c.burn=Math.min(1,c.burn+dt*.13);if(c.thermalDepth<FIELD_LIMITS.thermal)c.thermalDepth=this.doseField.apply(c.x,c.y,'thermal',0,dt*.10,FIELD_LIMITS.thermal);this.stage=Math.max(this.stage,thermalStage(c.thermalDepth),c.burn>.45?3:1);
    if(c.spread>0&&t>=c.spreadAt&&spread.length<4){const a=c.seed+c.spread*2.399963;const x=c.x+Math.round(Math.cos(a))*GRID,y=c.y+Math.round(Math.sin(a))*GRID;if(x>=0&&x<=w&&y>=0&&y<=h){spread.push({x,y,depth:c.spread-1});}c.spread=0;}
   }if(before!==this.visual(c))this.mark(c);else this.checkMaterial(c);this.track(c,t);}
  for(const p of spread){if(this.contactDepth(p.x,p.y)>=LAYER.VOID)continue;const c=this.cell(p.x,p.y);if(!c||c.ice>.15||c.fireUntil>t||c.burn>.7)continue;c.heat=Math.max(c.heat,.56);c.burn=Math.max(c.burn,.2);c.fireUntil=t+1.8;c.spread=p.depth;c.spreadAt=t+.55;this.mark(c);this.track(c,t);hit('flamethrower',c.x,c.y,14,.08);}

 }
 get animating(){return this.held||this.pools.length>0||this.acidPending.size>0||this.dynamic.size>0||this.shotgunMuzzleSmoke.length>0||this.shotgunCases.length>0||this.caseLandings.pending>0;}
}
const COLORS:Record<ExtraMode,string>={laser:'#ef5747',flamethrower:'#db883a',freeze:'#83d9f5',acid:'#a7cf55',shotgun:'#a4afb7'};
function circle(c:CanvasRenderingContext2D,x:number,y:number,r:number,fill:string|CanvasGradient){c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();}
function glow(c:CanvasRenderingContext2D,x:number,y:number,r:number,core:string,edge='rgba(0,0,0,0)'){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,core);g.addColorStop(1,edge);circle(c,x,y,r,g);}
function line(c:CanvasRenderingContext2D,x:number,y:number,X:number,Y:number,color:string,width:number){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();}
// Original fictional long-gun silhouette. This is cosmetic canvas art only.
function shotgunArt(c:CanvasRenderingContext2D){paintShotgun(c);}
function shotgunModel(c:CanvasRenderingContext2D,x:number,y:number,a:number,recoil:number,flashAge:number,flashSeed:number,body=true){c.save();c.translate(x,y);c.rotate(a);if(Math.cos(a)<0)c.scale(1,-1);c.translate(-recoil,0);if(body)shotgunArt(c);
 // A directed fan of flame in the recoiling barrel's local coordinates.
 paintShotgunFlash(c,flashAge,flashSeed);
 c.restore();
}
function metal(c:CanvasRenderingContext2D,x:number,y:number,a:number,mode:ExtraMode){c.save();c.translate(x,y);c.rotate(a);paintEnergyTool(c,mode);c.restore();}
export function createExtras(game:HTMLElement,nav:HTMLElement,onCaseLanding:()=>void=()=>{}){
 const host=nativeScene(game.querySelector<HTMLCanvasElement>('#screen')!);const state=new ExtraState(),buttons=EXTRA_MODES.map(id=>nav.querySelector<HTMLButtonElement>('#'+id)!);
 const layer=(id:string,z:string)=>{const c=document.createElement('canvas');c.id=id;c.setAttribute('aria-hidden','true');Object.assign(c.style,{pointerEvents:'none',zIndex:z});game.append(c);return c;};
 const damage=layer('extra-damage','0'),pellets=layer('shotgun-damage','0'),flames=layer('extra-flames','1'),effect=layer('extra-overlay','1'),fire=new FireSimulation();effect.width=effect.height=pellets.width=pellets.height=flames.width=flames.height=1;

 pellets.dataset.holes='0';pellets.style.display='none';
 let nativePellets:BulletMarks|undefined;
 function drawPellets(w:number,h:number){nativePellets??=new BulletMarks(host);nativePellets.update(pellets.id,state.pelletHoles,h/w*390);pellets.width=pellets.height=1;pellets.dataset.holes=String(state.pelletHoles.length);pellets.dataset.renderer='native-bullet-marks';}
 let shotgunFlashSeed=.5,nativeDamage:NativeDamageSurface|undefined;
 let active:ExtraMode|undefined,seen=-1,last=0,particles:Particle[]=[],lastTime=0,nextVapor=0,fireVisible=false,lastPaint=-Infinity;
 const laserFeedback=new LaserFeedback();
 const modelSprites=new Map<ExtraMode,HTMLCanvasElement>();
 function modelSprite(mode:ExtraMode){let cv=modelSprites.get(mode);if(!cv){cv=document.createElement('canvas');cv.width=324;cv.height=216;const ctx=cv.getContext('2d')!;ctx.scale(3,3);metal(ctx,102,31,0,mode);modelSprites.set(mode,cv);}return cv;}
 const scale=()=>Math.max(.01,game.clientWidth/390),H=()=>game.clientHeight/scale();
 function emit(x:number,y:number,kind:Particle['kind'],n:number){for(let i=0;i<n&&particles.length<240;i++)particles.push(makeExtraParticle(x,y,kind));}
 // Both arcade guns share the existing shotgun impact smoke, not the SMG muzzle smoke.
 function gunImpactSmoke(x:number,y:number,weapon:'smg'|'shotgun'){
  const opacity=gunImpactSmokeOpacity(weapon);
  for(let i=0;i<GUN_IMPACT_SMOKE_COUNT&&particles.length<240;i++)particles.push({...makeExtraParticle(x*390,y*H(),'smoke'),opacity});
  effect.dataset.gunImpactSmokeOrigin=JSON.stringify([x,y]);effect.dataset.gunImpactSmokeOpacity=String(opacity);
 }
 function hitWrap(hit:Hit):Hit{return (kind,x,y,r,n,glass)=>{hit(kind,x*scale(),y*scale(),r*scale(),n);if(kind==='shotgun'&&(glass??(state.materialAt(x,y)<2)))emit(x,y,'glass',4);};}
 function start(x:number,y:number,t:number,hit:Hit){if(!active)return;state.start(active,x*390,y*H(),t,390,H(),hitWrap(hit));if(active==='shotgun'){shotgunFlashSeed=Math.random();gunImpactSmoke(x,y,'shotgun');}}
 function step(t:number,hit:Hit){const dt=last?clamp(t-last,0,.05):0;last=t;const before=state.hits;state.step(t,dt,390,H(),hitWrap(hit),onCaseLanding);if(state.held&&state.mode&&state.hits!==before){const a=state.aim;if(state.mode==='laser')laserFeedback.contact(a.x,a.y,state.laserLayer,t);if(state.mode==='flamethrower'){emit(a.x,a.y,'smoke',2);for(const c of state.dynamic)if(c.wet>.05&&Math.hypot(c.x-a.x,c.y-a.y)<18){emit(a.x,a.y,'steam',2);break;}}}
 laserFeedback.step(t);
 if(t>=nextVapor&&state.pools.length){nextVapor=t+.24;const p=state.pools[Math.floor(Math.random()*state.pools.length)];emit(p.x,p.y,'steam',1);}
 for(const p of particles){p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=(p.kind==='smoke'||p.kind==='steam'?-65:150)*dt;}let write=0;for(const p of particles)if(p.age<p.life)particles[write++]=p;particles.length=write;}
 function draw(t:number){
  const w=game.clientWidth,h=game.clientHeight,r=renderRatio(w,h,'soft'),W=Math.round(w*r),HH=Math.round(h*r);if(!W||!HH)return;
  drawPellets(w,h);
  if(!nativeDamage){nativeDamage=new NativeDamageSurface(damage,W,HH,host);state.full=true;}
  else if(nativeDamage.resize(W,HH)){seen=-1;state.full=true;}
  effect.width=effect.height=1;
  const s=W/390,hh=HH/s;
  let painted=0;
  if(state.full||(seen!==state.revision&&(!(active==='acid'||state.pools.length)||t-lastPaint>=.05))){lastPaint=t;
   const dirty=state.takeDirty(),full=state.full;state.full=false;painted=mp.enabled&&(active==='acid'||state.pools.length)?mp.run('acid-paint',()=>nativeDamage!.paint(state.cells.values(),dirty,DAMAGE_TILE,full),()=> 'dirty '+dirty.length,true):nativeDamage.paint(state.cells.values(),dirty,DAMAGE_TILE,full);
   seen=state.revision;
   let exposed=0,through=0,lasered=0,frozen=0,acidHoles=0;for(const c of state.cells.values()){if(acidStage(c.acid)===4)acidHoles++;if(c.ice>0)frozen++;if(c.laserDepth>0)lasered++;const level=thermalStage(c.thermalDepth);if(level===3)exposed++;if(level===4)through++;}damage.dataset.thermalBoard=String(exposed);damage.dataset.thermalHoles=String(through);damage.dataset.laserCells=String(lasered);damage.dataset.frostCells=String(frozen);damage.dataset.acidHoles=String(acidHoles);
  }
  damage.dataset.paintCells=String(painted);
  host.setOverlay('extra',undefined);
  const a=state.aim,tip=active==='shotgun'?{x:a.x>195?135:255,y:Math.max(50,hh-146)}:{x:a.x>195?66:324,y:Math.max(45,hh-87)};
  const angle=Math.atan2(a.y-tip.y,a.x-tip.x);
  host.clearModels('extra');
  if(active==='shotgun'){const age=t-state.flash,pose=shotgunMuzzlePose(a,hh,age),asset=host.modelAtlas.asset('shotgun-'+SHOTGUN_ART_REV,()=>bakeArt(182,48,177,18,shotgunArt));host.setModels('extra',[{asset,x:pose.x,y:pose.y,left:-177,top:-18,w:182,h:48,angle:pose.angle,sx:1,sy:pose.mirror}]);effect.dataset.shotgunMuzzle=JSON.stringify([pose.muzzleX,pose.muzzleY]);host.setOverlay('extra',()=>{const f=weaponFX(host),volley=state.shotgunVolley,alpha=smgTracerAlpha(age);if(volley&&alpha>0){const ratio=hh/Math.max(1,volley.height),origin={x:pose.muzzleX,y:pose.muzzleY};for(const [i,hit] of volley.impacts.entries()){const impact={x:hit.x,y:hit.y*ratio},seed=(shotgunFlashSeed+i*.61803398875)%1;for(const q of shotgunTracerSegments(origin,impact,seed)){const path=[q.start,q.end];f.lines.path(path,2.3*q.width,ink(0xffb34a,alpha*q.alpha*.12));f.lines.path(path,1.15*q.width,ink(0xffd580,alpha*q.alpha*.45));f.lines.path(path,.65*q.width,ink(0xfffbe7,alpha*q.alpha*.72));}}f.flush();}muzzle(f,pose.muzzleX,pose.muzzleY,pose.angle,1,pose.mirror,age,shotgunFlashSeed,true);});}
  else if(active){const mode=active,asset=host.modelAtlas.asset('extra-'+TOOL_ART_REV+'-'+mode,()=>modelSprite(mode));const sy=Math.cos(angle)<0?-1:1;effect.dataset.modelPose=JSON.stringify({x:tip.x,y:tip.y,angle,sy});host.setModels('extra',[{asset,x:tip.x,y:tip.y,left:-102,top:-31,w:108,h:72,angle,sx:1,sy}]);}
  if(state.held&&active==='laser')host.setOverlay('extra',()=>{const f=weaponFX(host);for(const [width,color,alpha] of [[9,0xff1f0e,.25],[2.4,0xff7056,1],[.85,0xfff5db,1]])f.lines.path([[tip.x,tip.y],[a.x,a.y]],width,ink(color,alpha));f.shapes.radial(a.x,a.y,15,[[0,ink(0xfff0a7)],[1,ink(0xfff0a7,0)]]);f.flush();});
  effect.dataset.shotgunTracers=String(active==='shotgun'&&smgTracerAlpha(t-state.flash)>0?state.shotgunVolley?.impacts.length??0:0);
  effect.dataset.muzzleStyle=active==='shotgun'?'forward-fan':'';effect.dataset.muzzleFlash=String(active==='shotgun'&&muzzleFlashAlpha(t-state.flash,SHOTGUN_FLASH_DURATION)>0);
  if(state.held&&active==='freeze'){const d=Math.hypot(a.x-tip.x,a.y-tip.y);if(d>=1){const half=clamp(13+d*.065,16,35),C=Math.cos(angle),S=Math.sin(angle),p=(X:number,Y:number):NativePoint=>[tip.x+C*X-S*Y,tip.y+S*X+C*Y],smooth=(x:number)=>{x=clamp(x,0,1);return x*x*(3-2*x);};host.setOverlay('extra',()=>{const f=weaponFX(host);for(let i=0;i<12;i++){const u=(t*(1.65+(i%4)*.23)+i*.61803398875)%1,v=Math.sin(i*12.9898)*half*(.12+.72*u)+Math.sin(t*8+i)*2*u,r=.45+(i%3)*.24,X=u*d,alpha=.55*smooth(u/.08)*(1-smooth((u-.72)/.28));f.poly([p(X+r*1.8,v),p(X-r,v-r*.8),p(X-r*.6,v+r)],ink(0xf4fcff,alpha));}f.flush();});}}
  const muzzleSmoke=active==='shotgun'?state.muzzleSmokeStamps(t,hh):[];effect.dataset.shotgunMuzzleSmoke=String(muzzleSmoke.length);host.setForeground('shotgun-muzzle-smoke',muzzleSmoke);
  const shells=state.caseStamps(t,hh);host.setForeground('shotgun-cases',shells);effect.dataset.shotgunCases=String(shells.length);effect.dataset.shotgunCaseEmitted=String(state.shotgunCaseEmitted);effect.dataset.shotgunCaseVisible=String(shells.filter(p=>{const age=p.age??0,X=p.x+(p.vx??0)*age,Y=p.y+(p.vy??0)*age+(p.accel??0)*age*age;return X>=0&&X<=390&&Y>=0&&Y<=hh;}).length);
   const gpuStamps:EffectStamp[]=laserFeedback.stamps(t);const stampGPU=(kind:EffectStamp['kind'],x:number,y:number,w:number,h:number,alpha:number,angle=0)=>gpuStamps.push({kind,x,y,w,h,alpha,angle});
  if(state.held&&active==='acid'){const dx=a.x-tip.x,dy=a.y-tip.y,d=Math.hypot(dx,dy);if(d>=1){const ux=dx/d,uy=dy/d;for(let i=0;i<ACID_DROPLETS;i++){const u=(t*(1.8+(i%3)*.22)+i*.61803398875)%1,side=i%2?1:-1,spread=side*(3+Math.abs(Math.sin(i*2.39996))*12)*u*u,p=acidJetProfile(u,t),rad=.9+(i%4)*.37,y=p.offset+spread;stampGPU('drop',tip.x+ux*u*d-uy*y,tip.y+uy*u*d+ux*y,rad*2,rad*4,.52+.42*u,angle-Math.PI/2+side*u*.24);}}}
  for(const c of state.dynamic)if(c.heat>.1&&(c.laserDepth===0||c.thermalDepth>0||c.fireUntil>t))stampGPU('heat',c.x,c.y,16,16,c.heat);
  const liquidCells=new Set<string>(),contacts:LiquidContact[]=[];
  let splashCount=0;
  for(let i=state.pools.length-1;i>=0;i--){const p=state.pools[i],age=Math.max(0,t-(p.born??p.expires-ACID_POOL_LIFE)),seed=p.seed??Math.round(p.expires*137),splash=age<.42&&splashCount<4,key=Math.round(p.x/8)+':'+Math.round(p.y/8),runoff=!liquidCells.has(key);
   if(splash)splashCount++;if(runoff)liquidCells.add(key);if(splash||runoff)contacts.push({x:p.x,y:p.y,ox:p.ox??p.x,oy:p.oy??p.y,age,fade:acidRunoffFade(p.life),seed,splash,runoff});
  }
  if(contacts.length){liquidStamps(contacts,gpuStamps);host.setLiquid((_gl,pw,ph)=>drawNativeLiquid(host,contacts,t,pw,ph/pw*390));}else host.setLiquid(undefined);
  for(const p of particles){const alpha=extraParticleAlpha(p);if(p.kind==='glass'||p.kind==='ice'){const size=p.size*60/24;stampGPU('glass',p.x,p.y,size,size,alpha,p.kind==='glass'?p.age*5:p.age*4+p.vx*.02);}else if(p.kind==='smoke'||p.kind==='steam'){const rad=p.size*(1+p.age);stampGPU(p.kind,p.x,p.y,rad*2,rad*2,alpha);}else if(p.kind==='spark'){const dx=p.vx*.03,dy=p.vy*.03;stampGPU('spark',p.x-dx*.5,p.y-dy*.5,Math.hypot(dx,dy),1.1,alpha,Math.atan2(dy,dx));}else stampGPU('drop',p.x,p.y,p.size*1.3,p.size*2,alpha,Math.atan2(p.vy,p.vx)-Math.PI/2);}
  const sources=state.fireSources(t,scale());
  // The expensive scalar field runs at 24Hz on its own retained layer.
  // Input, spray, smoke and all other effects keep the regular animation cadence.
  if(sources.length||fire.particles.length||fireVisible){
   if(!lastTime||t-lastTime>=1/24){
    fire.step(sources,lastTime?clamp(t-lastTime,0,.12):1/24);
    lastTime=t;fireVisible=fire.particles.length>0;
   }
  }else lastTime=0;
  collectFire(game,'extra',fire.particles);renderSharedFire(game,flames,t,w,h,state.held&&(active==='flamethrower'||active==='freeze'||active==='acid')?{kind:active,x:tip.x,y:tip.y,X:a.x,Y:a.y,t}:undefined,gpuStamps,host);
  damage.dataset.cells=String(state.cells.size);damage.dataset.stage=String(state.stage);effect.dataset.held=String(state.held);effect.dataset.mode=active??'';effect.dataset.art=active?TOOL_ART_REV+'-'+active:'';effect.dataset.particles=String(particles.length+fire.particles.length);effect.dataset.gunImpactSmokeCount=String(particles.filter(p=>p.kind==='smoke').length);effect.dataset.laserLayer=String(state.laserLayer);effect.dataset.laserStages=laserFeedback.stages.join(',');effect.dataset.laserSmoke=String(laserFeedback.smokeCount);effect.dataset.laserHot=String(laserFeedback.hotCount);effect.dataset.fires=String(sources.length);effect.dataset.acidPools=String(state.pools.length);effect.dataset.acidDraws=String(liquidCells.size);
 }
 // Sample the visibly burning jet, not its smoke, in the same coordinates as its renderer.
 function jetBurnSources(){
  if(active!=='flamethrower'||!state.held)return [];
  const a=state.aim,tip={x:a.x>195?66:324,y:Math.max(45,H()-87)},d=Math.hypot(a.x-tip.x,a.y-tip.y),s=scale();
  if(d<1)return [];
  const steps=Math.min(48,Math.max(1,Math.ceil(d/12))),half=clamp(13+d*.085,16,38);
  return Array.from({length:steps},(_,i)=>{const u=(i+.5)/steps;return {x:(tip.x+(a.x-tip.x)*u)*s,y:(tip.y+(a.y-tip.y)*u)*s,radius:Math.max(5,half*(.12+.62*Math.pow(u,.64)))*s,strength:.65};});
 }
 return {state,buttons,jetBurnSources,gunImpactSmoke,get active(){return active;},get animating(){return state.animating||laserFeedback.animating||state.dirty.size>0||particles.length>0||fire.particles.length>0||fireVisible||last-state.flash<.15;},setActive(mode?:ExtraMode){if(mode!=='shotgun'){state.shotgunVolley=undefined;state.clearShotgunMuzzleSmoke();host.setForeground('shotgun-muzzle-smoke',[]);effect.dataset.shotgunMuzzleSmoke='0';}active=mode;for(const b of buttons)b.setAttribute('aria-pressed',String(b.id===mode));},start,step,draw,aim(x:number,y:number){state.move(x*390,y*H());},stop(){state.stop();},shatter(x:number,y:number){const n=state.shatter(x*390,y*H());if(n)emit(x*390,y*H(),'ice',Math.min(34,n*4));return n;},reset(){state.reset();host.setForeground('shotgun-cases',[]);effect.dataset.shotgunCases=effect.dataset.shotgunCaseEmitted=effect.dataset.shotgunCaseVisible='0';host.setForeground('shotgun-muzzle-smoke',[]);effect.dataset.shotgunMuzzleSmoke='0';laserFeedback.reset();particles=[];delete effect.dataset.gunImpactSmokeOrigin;delete effect.dataset.gunImpactSmokeOpacity;effect.dataset.gunImpactSmokeCount='0';fire.reset();collectFire(game,'extra',fire.particles);fireVisible=false;last=lastTime=nextVapor=0;lastPaint=-Infinity;seen=-1;}};
}
