import {GPUVector} from './gpu-vector.ts';
import {takeDamageRegion} from './damage-work.ts';
import {AcidEffects,acidStage,acidLevel,acidWeight,ACID_IMPACT_RADIUS,ACID_SUPPORT,ACID_POOL_LIFE,ACID_SETTLE_TIME,acidRunoffFade} from './acid-effects.ts';
import {ColdMist,FrostSurface,frostLevel,frostWeight,FREEZE_CONTACT_RADIUS,paintBrokenFrost} from './freeze-effects.ts';
import {LaserScars,laserLevel,LASER_SUPPORT,LASER_MAX_DEPTH} from './laser-scars.ts';
import {thermalStage,thermalWeight,THERMAL_SUPPORT} from './thermal-damage.ts';
import {GPUFlameJet,GPUWeaponPuffs,GPUWeaponModel} from './flame-jet.ts';
import {paintShotgunFlash,muzzleFlashAlpha,SHOTGUN_FLASH_DURATION} from './muzzle-flash.ts';
import {paintBulletHole,type BulletHole} from './bullet-hole.ts';
import {renderRatio,renderSize} from './resolution.ts';
import {GPUFireField,type FireSource} from './fire-particles.ts';
import {paintGlassFleck} from './glass-spray.ts';
export const EXTRA_MODES=['laser','flamethrower','freeze','acid','shotgun'] as const;
export type ExtraMode=typeof EXTRA_MODES[number];
export type FieldMode='laser'|'flamethrower'|'freeze'|'acid';
type Point={x:number;y:number};
export function freezeStressStage(v:number){return v>=4.6?4:v>=2.9?3:v>=1.3?2:v>=.4?1:0;}
type Cell=Point&{coldDepth:number;heat:number;thermalDepth:number;laserDepth:number;ice:number;acid:number;burn:number;wet:number;seed:number;fireUntil:number;hole:number;shattered:boolean;spread:number;spreadAt:number};
type Particle=Point&{vx:number;vy:number;age:number;life:number;size:number;kind:'spark'|'ice'|'acid'|'glass'|'smoke'|'steam'};
type Pool=Point&{vx:number;vy:number;life:number;expires:number;born?:number;ox?:number;oy?:number;seed?:number};
type AcidDose=Point&{amount:number};
type Hit=(kind:ExtraMode,x:number,y:number,radius:number,amount:number,glass?:boolean)=>void;
const TAU=Math.PI*2,clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export const GRID=10,MAX_CELLS=1800,DAMAGE_TILE=64,MAX_FIRE_SOURCES=8,MAX_ACID_POOLS=26,ACID_INTERVAL=.10;
export class ExtraState{
 materialAt:(x:number,y:number)=>number=()=>0;
 pelletImpact?:(x:number,y:number)=>{glass:boolean;after:number};
 cells=new Map<string,Cell>();readonly pelletHoles:BulletHole[]=[];private pelletId=0;pools:Pool[]=[];private acidPending=new Map<string,AcidDose>();private nextAcid=0;private nextPool=0;readonly dynamic=new Set<Cell>();readonly dirty=new Set<string>();full=true;stage=0;revision=0;materialRevision=0;thermalRevision=0;private materialSignatures=new Map<Cell,string>();private thermalSignatures=new Map<Cell,number>();hits=0;held=false;mode?:ExtraMode;aim:Point={x:195,y:150};last:Point={x:195,y:150};next=0;flash=-10;
 // Quantize only the paint signature; physics keeps its full precision.
 private visual(c:Cell){let v=freezeStressStage(c.coldDepth);v=v*16+thermalStage(c.thermalDepth);v=v*16+laserLevel(c.laserDepth);v=v*16+Math.floor(c.burn*12);v=v*16+frostLevel(c.ice);v=v*16+acidLevel(c.acid);v=v*16+acidStage(c.acid);v=v*16+Math.floor(c.hole*12);v=v*16+Math.floor(c.wet*6);return v*16+Number(c.shattered)*8+Number(c.burn>.66)*4+Number(c.acid>.64)*2+Number(c.hole>.8);}
 private mark(c:Cell){
  const thermal=thermalStage(c.thermalDepth),material=[thermal>=2?thermal:0,c.laserDepth>0?laserLevel(c.laserDepth):0,c.laserDepth>=1?1:0,c.laserDepth>=1.75?1:0,Math.max(0,acidStage(c.acid)-1),Math.max(0,freezeStressStage(c.coldDepth)-1),c.hole>.8?1:0].join(':');
  const empty='0:0:0:0:0:0:0';if((this.materialSignatures.get(c)??empty)!==material){this.materialSignatures.set(c,material);this.materialRevision++;}
  if((this.thermalSignatures.get(c)??0)!==thermal){this.thermalSignatures.set(c,thermal);this.thermalRevision++;}
  const pad=Math.max(c.thermalDepth>0?THERMAL_SUPPORT:15,c.laserDepth>0?LASER_SUPPORT:15,c.acid>0?ACID_SUPPORT:15);for(let x=Math.floor((c.x-pad)/DAMAGE_TILE);x<=Math.floor((c.x+pad)/DAMAGE_TILE);x++)for(let y=Math.floor((c.y-pad)/DAMAGE_TILE);y<=Math.floor((c.y+pad)/DAMAGE_TILE);y++)this.dirty.add(x+':'+y);this.revision++;}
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
 cell(x:number,y:number){const k=this.key(x,y);let c=this.cells.get(k);if(!c){if(this.cells.size>=MAX_CELLS)return; c={x:Math.round(x/GRID)*GRID,y:Math.round(y/GRID)*GRID,coldDepth:0,heat:0,thermalDepth:0,laserDepth:0,ice:0,acid:0,burn:0,wet:0,seed:Math.random()*TAU,fireUntil:0,hole:0,shattered:false,spread:0,spreadAt:0};this.cells.set(k,c);}return c;}
 dose(kind:FieldMode,x:number,y:number,amount:number,t:number,weight=1){
  const material=this.materialAt(Math.round(x/GRID)*GRID,Math.round(y/GRID)*GRID);if(material>=4){if(kind==='freeze'){const old=this.cells.get(this.key(x,y));if(old){const before=this.visual(old);old.heat=Math.max(0,old.heat-amount);old.fireUntil=Math.min(old.fireUntil,t);old.ice=0;if(before!==this.visual(old))this.mark(old);this.track(old,t);}}return;}
  const c=this.cell(x,y);if(!c)return;const before=this.visual(c);
  if(kind==='laser')c.laserDepth=Math.max(c.laserDepth,material>=3?1:material>=2?.25:0);
  if(kind==='flamethrower')c.thermalDepth=Math.max(c.thermalDepth,material>=3?1.35:material>=2?.70:0);
  if(kind==='acid')c.acid=Math.max(c.acid,material>=3?.56:material>=2?.28:0);
  if(kind==='freeze'){c.heat=Math.max(0,c.heat-amount);c.fireUntil=Math.min(c.fireUntil,t);c.ice=Math.max(c.ice,Math.min(weight,c.ice+amount*weight));c.wet=0;c.shattered=false;if(c.ice>=.68&&weight>=.55)c.coldDepth=Math.min(4.6,Math.max(c.coldDepth,material>=3?2.9:material>=2?1.3:0)+amount*weight*.85);}
  else if(kind==='acid'){c.acid=clamp(c.acid+amount*(1+c.heat*.4),0,1);}
  else if(kind==='laser'){c.laserDepth=Math.min(LASER_MAX_DEPTH,c.laserDepth+amount);c.ice=0;c.wet=0;c.shattered=false;c.heat=clamp(c.heat+amount,0,1);}
  else {const melt=Math.min(c.ice,amount*1.4);c.ice-=melt;c.wet=clamp(c.wet+melt,0,1);c.heat=clamp(c.heat+amount,0,1);c.burn=clamp(c.burn+amount*.32,0,1);c.thermalDepth=Math.min(3.2,c.thermalDepth+amount*weight);if(c.heat>.55){if(c.fireUntil<=t){c.spread=2;c.spreadAt=t+.45;}c.fireUntil=Math.max(c.fireUntil,t+2.8);}}
  this.stage=Math.max(this.stage,freezeStressStage(c.coldDepth),acidStage(c.acid),thermalStage(c.thermalDepth),c.laserDepth>=1.75?4:c.laserDepth>=1?3:c.laserDepth>0?2:0,c.hole>.8?4:c.hole>.18||c.burn>.45||c.acid>.65?3:1);if(before!==this.visual(c))this.mark(c);this.track(c,t);
 }
 shatter(x:number,y:number,r=28){let n=0;for(const c of this.cells.values())if(c.ice>.45&&this.materialAt(c.x,c.y)<2&&Math.hypot(c.x-x,c.y-y)<r){c.ice=0;c.shattered=true;c.hole=Math.max(c.hole,.22);this.mark(c);n++;}if(n){this.stage=Math.max(this.stage,2);}return n;}
 start(mode:ExtraMode,x:number,y:number,t:number,w:number,h:number,hit:Hit){
  this.mode=mode;this.aim={x,y};this.last={x,y};this.held=true;this.next=t;if(mode==='acid')this.nextPool=t;
  if(mode==='shotgun'){this.flash=t;this.hits++;for(let i=0;i<8;i++){const a=i*2.399963+Math.random()*.8,r=i===0?0:10+Math.sqrt(i)*10,px=clamp(x+Math.cos(a)*r,0,w),py=clamp(y+Math.sin(a)*r,0,h);const contact=this.pelletImpact?.(px,py);if(contact)this.stage=Math.max(this.stage,contact.after);const glass=contact?.glass??(this.materialAt(px,py)<2);if(glass){this.pelletHoles.push({id:this.pelletId++,x:px/Math.max(1,w),y:py/Math.max(1,h),seed:Math.random()});this.revision++;}hit(mode,px,py,5,1,glass);}this.stage=Math.max(this.stage,this.pelletImpact?1:3);this.held=false;}
 }
 move(x:number,y:number){this.aim={x,y};}
 stop(){this.held=false;}
 reset(){this.stop();this.cells.clear();this.pelletHoles.length=0;this.pelletId=0;this.pools=[];this.acidPending.clear();this.nextAcid=this.nextPool=0;this.dynamic.clear();this.dirty.clear();this.materialSignatures.clear();this.thermalSignatures.clear();this.materialRevision++;this.thermalRevision++;this.full=true;this.stage=0;this.hits=0;this.flash=-10;this.revision++;}
 step(t:number,dt:number,w:number,h:number,hit:Hit){
  dt=clamp(dt,0,.05);
  if(this.held&&this.mode&&this.mode!=='shotgun'&&t>=this.next){
   const mode=this.mode,interval=mode==='laser'?.045:.09;this.next=t+interval;this.hits++;
   const {x,y}=this.aim,dx=x-this.last.x,dy=y-this.last.y,steps=Math.min(32,Math.max(1,Math.ceil(Math.hypot(dx,dy)/7)));
   const touched=new Set<string>(),freezeContacts=new Map<string,{x:number;y:number;weight:number}>(),acidContacts=new Map<string,{x:number;y:number;weight:number}>();
   for(let i=1;i<=steps;i++){const px=this.last.x+dx*i/steps,py=this.last.y+dy*i/steps;
    if(mode==='laser'){const key=this.key(px,py);if(!touched.has(key)){touched.add(key);this.dose(mode,px,py,.25,t);}}
    else if(mode==='acid'){
     const r=ACID_IMPACT_RADIUS;
     for(let gx=Math.ceil(Math.max(0,px-r)/GRID)*GRID;gx<=Math.min(w,px+r);gx+=GRID)for(let gy=Math.ceil(Math.max(0,py-r)/GRID)*GRID;gy<=Math.min(h,py+r);gy+=GRID){const weight=acidWeight(Math.hypot(gx-px,gy-py));if(weight<=0)continue;const key=this.key(gx,gy),old=acidContacts.get(key);if(!old||weight>old.weight)acidContacts.set(key,{x:gx,y:gy,weight});}
     if(i===steps&&t>=this.nextPool){this.nextPool=t+.12;if(this.pools.length>=MAX_ACID_POOLS)this.pools.shift();this.pools.push({x:px,y:py,ox:px,oy:py,born:t,seed:Math.random()*10000,vx:(Math.random()-.5)*9,vy:0,life:ACID_POOL_LIFE,expires:t+ACID_POOL_LIFE});}
    }
    else if(mode==='freeze'){
     // Sample actual grid centers against the real aim, not a shifted stencil.
     const r=FREEZE_CONTACT_RADIUS;
     for(let gx=Math.ceil(Math.max(0,px-r)/GRID)*GRID;gx<=Math.min(w,px+r);gx+=GRID)for(let gy=Math.ceil(Math.max(0,py-r)/GRID)*GRID;gy<=Math.min(h,py+r);gy+=GRID){
      const weight=frostWeight(Math.hypot(gx-px,gy-py));if(weight<=0)continue;
      const key=this.key(gx,gy),prev=freezeContacts.get(key);if(!prev||prev.weight<weight)freezeContacts.set(key,{x:gx,y:gy,weight});
     }
    }
    else {const r=30;for(let ix=-r;ix<=r;ix+=GRID)for(let iy=-r;iy<=r;iy+=GRID)if(Math.hypot(ix,iy)<=r&&px+ix>=0&&px+ix<=w&&py+iy>=0&&py+iy<=h){const key=this.key(px+ix,py+iy);if(!touched.has(key)){touched.add(key);this.dose(mode,px+ix,py+iy,.13,t,thermalWeight(Math.hypot(ix,iy)));}}}
   }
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
  for(const c of this.dynamic){const before=this.visual(c);if(c.heat>0)c.heat=Math.max(0,c.heat-dt*.48);if(c.wet>0)c.wet=Math.max(0,c.wet-dt*.13);if(c.fireUntil>t){c.burn=Math.min(1,c.burn+dt*.13);c.thermalDepth=Math.min(3.2,c.thermalDepth+dt*.10);this.stage=Math.max(this.stage,thermalStage(c.thermalDepth),c.burn>.45?3:1);
    if(c.spread>0&&t>=c.spreadAt&&spread.length<4){const a=c.seed+c.spread*2.399963;const x=c.x+Math.round(Math.cos(a))*GRID,y=c.y+Math.round(Math.sin(a))*GRID;if(x>=0&&x<=w&&y>=0&&y<=h){spread.push({x,y,depth:c.spread-1});}c.spread=0;}
   }if(before!==this.visual(c))this.mark(c);this.track(c,t);}
  for(const p of spread){const c=this.cell(p.x,p.y);if(!c||this.materialAt(c.x,c.y)>=4||c.ice>.15||c.fireUntil>t||c.burn>.7)continue;c.heat=Math.max(c.heat,.56);c.burn=Math.max(c.burn,.2);c.fireUntil=t+1.8;c.spread=p.depth;c.spreadAt=t+.55;this.mark(c);this.track(c,t);hit('flamethrower',c.x,c.y,14,.08);}

 }
 get animating(){return this.held||this.pools.length>0||this.acidPending.size>0||this.dynamic.size>0;}
}
const COLORS:Record<ExtraMode,string>={laser:'#ef5747',flamethrower:'#db883a',freeze:'#83d9f5',acid:'#a7cf55',shotgun:'#a4afb7'};
function circle(c:GPUVector,x:number,y:number,r:number,fill:string|CanvasGradient){c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();}
function glow(c:GPUVector,x:number,y:number,r:number,core:string,edge='rgba(0,0,0,0)'){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,core);g.addColorStop(1,edge);circle(c,x,y,r,g);}
function line(c:GPUVector,x:number,y:number,X:number,Y:number,color:string,width:number){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();}
// Original fictional long-gun silhouette. This is cosmetic canvas art only.
function shotgunModel(c:GPUVector,x:number,y:number,a:number,recoil:number,flashAge:number,flashSeed:number){
 c.save();c.translate(x,y);c.rotate(a);if(Math.cos(a)<0)c.scale(1,-1);c.translate(-recoil,0);
 const metal=c.createLinearGradient(0,-12,0,13);metal.addColorStop(0,'#b4c0c8');metal.addColorStop(.22,'#63717c');metal.addColorStop(.48,'#39444d');metal.addColorStop(1,'#161e25');
 const poly=(pts:number[],fill:string|CanvasGradient,stroke='#89949b')=>{c.beginPath();c.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=.9;c.stroke();};
 // Full shoulder stock with a rubber butt pad, broad receiver, and long front section.
 poly([-166,-7,-130,-7,-112,-1,-108,9,-125,12,-156,22,-169,20],'#343b40');
 poly([-172,-9,-165,-8,-164,22,-172,23],'#171d21','#505c65');
 poly([-128,-11,-91,-11,-80,-7,-80,10,-124,10,-129,4],metal);
 poly([-119,10,-109,10,-111,24,-126,24,-128,18],'#262e34');
 c.strokeStyle='#9aa6ad';c.lineWidth=1;c.beginPath();c.roundRect(-111,10,23,14,4);c.stroke();
 c.fillStyle='#151c22';c.fillRect(-105,-6,18,5);
 c.fillStyle=metal;c.fillRect(-84,-9,84,9);c.strokeStyle='#77838c';c.strokeRect(-84,-9,84,9);
 c.fillStyle='#29343d';c.fillRect(-81,2,65,5);
 poly([-78,1,-40,1,-34,7,-38,14,-77,14,-82,8],'#3a454c','#687780');
 for(let i=0;i<8;i++){c.fillStyle='#1c252b';c.fillRect(-75+i*4.5,3,2,9);}
 c.fillStyle='#152028';c.fillRect(-4,-10,4,11);c.fillStyle='#a6b5be';c.fillRect(-4,-10,4,1);
 c.fillStyle='#353f46';c.fillRect(-12,-13,4,4);c.fillRect(-120,-14,7,3);
 // A directed fan of flame in the recoiling barrel's local coordinates.
 paintShotgunFlash(c,flashAge,flashSeed);
 c.restore();
}
export function createExtras(game:HTMLElement,nav:HTMLElement){
 const state=new ExtraState(),buttons=EXTRA_MODES.map(id=>nav.querySelector<HTMLButtonElement>('#'+id)!);
 const layer=(id:string,z:string)=>{const c=document.createElement('canvas');c.id=id;c.setAttribute('aria-hidden','true');Object.assign(c.style,{pointerEvents:'none',zIndex:z});game.append(c);return c;};
 const damage=layer('extra-damage','0'),pellets=layer('shotgun-damage','0'),flames=layer('extra-flames','1'),effect=layer('extra-overlay','1'),dc=new GPUVector(game,damage,50,51),g=new GPUVector(game,effect,90,95),flamePass=new GPUVector(game,flames,70,70),fire=new GPUFireField(flames,flamePass.gl),flameJet=new GPUFlameJet(flames,flamePass.gl),puffs=new GPUWeaponPuffs(flames,flamePass.gl),weaponModel=new GPUWeaponModel(flames,flamePass.gl),laserScars=new LaserScars(),coldMist=new ColdMist(),frostSurface=new FrostSurface(),acidEffects=new AcidEffects();
 fire.prewarm(game.clientWidth,game.clientHeight,game.clientWidth/390);
 const pc=new GPUVector(game,pellets,50,52);let pelletPainted=0;
 pellets.dataset.holes='0';pellets.style.display='none';
 function drawPellets(w:number,h:number){
  const holes=state.pelletHoles;
  if(!holes.length){if(pelletPainted){pc.setTransform(1,0,0,1,0,0);pc.clearRect(0,0,pellets.width,pellets.height);pc.finish();pellets.width=1;pellets.height=1;}pelletPainted=0;pellets.dataset.holes='0';pellets.style.display='none';return;}
  const detail=renderSize(w,h,'detail');
  const resized=pellets.width!==detail.width||pellets.height!==detail.height;
  if(resized){pellets.width=detail.width;pellets.height=detail.height;pelletPainted=0;}
  if(pelletPainted>holes.length){pc.setTransform(1,0,0,1,0,0);pc.clearRect(0,0,pellets.width,pellets.height);pc.finish();pelletPainted=0;}
  if(pelletPainted!==holes.length){const s=pellets.width/390,H=pellets.height/s;pc.setTransform(s,0,0,s,0,0);for(let i=pelletPainted;i<holes.length;i++)paintBulletHole(pc,holes[i],H);pc.finish();pelletPainted=holes.length;pellets.dataset.holes=String(holes.length);}
  pellets.style.display='block';
 }
 let shotgunFlashSeed=.5;
 let idleDrawKey='',active:ExtraMode|undefined,seen=-1,last=0,particles:Particle[]=[],lastTime=0,nextVapor=0,fireVisible=false,jetVisible=false,puffsVisible=false,modelVisible=false,lastPaint=-Infinity;

 const scale=()=>Math.max(.01,game.clientWidth/390),H=()=>game.clientHeight/scale();
 function emit(x:number,y:number,kind:Particle['kind'],n:number){for(let i=0;i<n&&particles.length<240;i++){const a=Math.random()*TAU,s=35+Math.random()*125;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-20,age:0,life:kind==='smoke'||kind==='steam'?1.1:.25+Math.random()*.5,size:kind==='smoke'||kind==='steam'?9+Math.random()*8:1+Math.random()*3,kind});}}
 function hitWrap(hit:Hit):Hit{return (kind,x,y,r,n,glass)=>{hit(kind,x*scale(),y*scale(),r*scale(),n);if(kind==='shotgun'&&(glass??(state.materialAt(x,y)<2)))emit(x,y,'glass',4);};}
 function start(x:number,y:number,t:number,hit:Hit){if(!active)return;state.start(active,x*390,y*H(),t,390,H(),hitWrap(hit));if(active==='shotgun'){shotgunFlashSeed=Math.random();emit(x*390,y*H(),'smoke',9);}}
 function step(t:number,hit:Hit){const dt=last?clamp(t-last,0,.05):0;last=t;const before=state.hits;state.step(t,dt,390,H(),hitWrap(hit));if(state.held&&state.mode&&state.hits!==before){const a=state.aim;if(state.mode==='flamethrower'){emit(a.x,a.y,'smoke',2);for(const c of state.dynamic){if(c.wet>.05&&Math.hypot(c.x-a.x,c.y-a.y)<18){emit(a.x,a.y,'steam',2);break;}}}}
 if(t>=nextVapor&&state.pools.length){nextVapor=t+.24;const p=state.pools[Math.floor(Math.random()*state.pools.length)];emit(p.x,p.y,'steam',1);}
 for(const p of particles){p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=(p.kind==='smoke'||p.kind==='steam'?-65:150)*dt;}particles=particles.filter(p=>p.age<p.life);}
 function draw(t:number,sharedSources?:FireSource[]){
  const w=game.clientWidth,h=game.clientHeight,r=renderRatio(w,h,'soft'),W=Math.round(w*r),HH=Math.round(h*r);if(!W||!HH)return;
  // Retain static weapon damage; don't clear/composite an empty effects layer on every other weapon frame.
  const idle=!state.animating&&!state.dirty.size&&!state.full&&!particles.length&&!fire.particles.length&&!fireVisible&&!jetVisible&&!puffsVisible&&(active!=='shotgun'||t-state.flash>=.16);
  const idleKey=W+':'+HH+':'+w+':'+h+':'+devicePixelRatio+':'+state.revision+':'+(active??'')+':'+state.aim.x+':'+state.aim.y;
  if(idle&&idleDrawKey===idleKey)return;
  idleDrawKey=idle?idleKey:'';
  drawPellets(w,h);
  if(damage.width!==W||damage.height!==HH){for(const c of [damage,flames,effect]){c.width=W;c.height=HH;}seen=-1;state.full=true;fireVisible=false;jetVisible=false;puffsVisible=false;modelVisible=false;lastTime=0;}
  const s=W/390,hh=HH/s;
  let painted=0;
  if(state.full||(state.dirty.size&&(!(state.held&&active==='acid')||t-lastPaint>=.05))){lastPaint=t;dc.setTransform(s,0,0,s,0,0,!state.full);
   function paint(c:Cell){
    const {x,y}=c;
    if(c.burn>.015)glow(dc,x,y,8+c.burn*6,'rgba(28,13,8,'+Math.min(.96,c.burn*1.5)+')');
    if(c.hole>.05){circle(dc,x,y,2+c.hole*5,'#10121a');if(c.hole>.8){dc.fillStyle='#274d3b';dc.fillRect(x-3,y-3,6,6);line(dc,x-3,y,x+3,y,'#b29c5a',.7);}}
    if(c.shattered||freezeStressStage(c.coldDepth)===1)paintBrokenFrost(dc,x,y,c.seed);
    if(c.wet>.05)glow(dc,x,y,8,'rgba(145,199,234,'+c.wet*.32+')');
   }
   if(state.full){
    dc.clearRect(0,0,390,hh);state.full=false;
    // Resize/reset clears once. Repopulate only tiles containing real damage.
    for(const c of state.cells.values()){
     const pad=THERMAL_SUPPORT;
     for(let ix=Math.floor((c.x-pad)/DAMAGE_TILE);ix<=Math.floor((c.x+pad)/DAMAGE_TILE);ix++)for(let iy=Math.floor((c.y-pad)/DAMAGE_TILE);iy<=Math.floor((c.y+pad)/DAMAGE_TILE);iy++)state.dirty.add(ix+':'+iy);
    }
   }
   const budgetStart=performance.now();let jobs=0;
   while(state.dirty.size&&jobs<2&&(jobs===0||performance.now()-budgetStart<3)){
    const region=takeDamageRegion(state.dirty,DAMAGE_TILE,390,hh);if(!region)break;jobs++;
    const {x,y,w:rw,h:rh}=region;
    dc.save();dc.beginPath();dc.rect(x,y,rw,rh);dc.clip();dc.clearRect(x,y,rw,rh);
    const near:Cell[]=[];
    for(let ix=Math.ceil((x-THERMAL_SUPPORT)/GRID);ix<=Math.floor((x+rw+THERMAL_SUPPORT)/GRID);ix++)for(let iy=Math.ceil((y-THERMAL_SUPPORT)/GRID);iy<=Math.floor((y+rh+THERMAL_SUPPORT)/GRID);iy++){const c=state.cells.get(ix+':'+iy);if(c)near.push(c);}
    near.sort((a,b)=>a.y-b.y||a.x-b.x);
    for(const c of near){paint(c);painted++;}
    acidEffects.drawScars(dc,near);laserScars.draw(dc,near);frostSurface.draw(dc,near);dc.restore();
   }
   damage.dataset.pendingTiles=String(state.dirty.size);
   dc.finish();dc.setContentVisible(state.cells.size>0);seen=state.revision;
   let exposed=0,through=0,lasered=0,frozen=0,acidHoles=0;for(const c of state.cells.values()){if(acidStage(c.acid)===4)acidHoles++;if(c.ice>0)frozen++;if(c.laserDepth>0)lasered++;const level=thermalStage(c.thermalDepth);if(level===3)exposed++;if(level===4)through++;}damage.dataset.thermalBoard=String(exposed);damage.dataset.thermalHoles=String(through);damage.dataset.laserCells=String(lasered);damage.dataset.frostCells=String(frozen);damage.dataset.acidHoles=String(acidHoles);
  }
  damage.dataset.paintCells=String(painted);
  const vectorActive=active==='shotgun'||(state.held&&(active==='laser'||active==='freeze'||active==='acid'))||state.pools.length>0||particles.some(p=>p.kind!=='smoke'&&p.kind!=='steam');
  if(vectorActive){g.setTransform(s,0,0,s,0,0);g.clearRect(0,0,390,hh);}
  const a=state.aim,tip=active==='shotgun'?{x:a.x>195?135:255,y:Math.max(50,hh-146)}:{x:a.x>195?66:324,y:Math.max(45,hh-87)};
  const angle=Math.atan2(a.y-tip.y,a.x-tip.x);
  if(active==='shotgun')shotgunModel(g,tip.x,tip.y,angle,Math.max(0,1-(t-state.flash)/.16)*8,t-state.flash,shotgunFlashSeed);
  const modelMode=active&&active!=='shotgun'?active:undefined;
  if(state.held&&active==='laser'){line(g,tip.x,tip.y,a.x,a.y,'rgba(255,31,14,.25)',9);line(g,tip.x,tip.y,a.x,a.y,'#ff7056',2.4);line(g,tip.x,tip.y,a.x,a.y,'#fff5db',.85);glow(g,a.x,a.y,15,'#fff0a7');}
  effect.dataset.muzzleStyle=active==='shotgun'?'forward-fan':'';effect.dataset.muzzleFlash=String(active==='shotgun'&&muzzleFlashAlpha(t-state.flash,SHOTGUN_FLASH_DURATION)>0);
  const jetActive=state.held&&active==='flamethrower';
  if(state.held&&active==='freeze')coldMist.draw(g,tip.x,tip.y,a.x,a.y,t);
  if(state.held&&active==='acid')acidEffects.drawJet(g,tip.x,tip.y,a.x,a.y,t);
  puffs.begin();
  for(const c of state.dynamic)if(c.heat>.1&&(c.laserDepth===0||c.thermalDepth>0||c.fireUntil>t))puffs.add(c.x,c.y,8,'heat',c.heat);
  const liquidCells=new Set<string>();
  // Youngest wet contact wins within a small region; the rest still drive the
  // batched physics. Splash uses analytic flight curves, not extra damage cells.
  let splashCount=0;
  for(let i=state.pools.length-1;i>=0;i--){const p=state.pools[i],age=Math.max(0,t-(p.born??p.expires-ACID_POOL_LIFE)),seed=p.seed??Math.round(p.expires*137);
   if(age<.42&&splashCount<4){acidEffects.drawSplash(g,p.ox??p.x,p.oy??p.y,age,seed);splashCount++;}
   const key=Math.round(p.x/8)+':'+Math.round(p.y/8);if(liquidCells.has(key))continue;liquidCells.add(key);
   const fade=acidRunoffFade(p.life);
   acidEffects.drawRunoff(g,p.x,p.y,p.ox??p.x,p.oy??p.y,age,fade,t,seed);
  }
  for(const p of particles){g.globalAlpha=clamp(1-p.age/p.life,0,1);if(p.kind==='glass'){g.save();g.translate(p.x,p.y);g.rotate(p.age*5);paintGlassFleck(g,p.size);g.restore();}else if(p.kind==='smoke'||p.kind==='steam'){const rad=p.size*(1+p.age);puffs.add(p.x,p.y,rad,p.kind,clamp(1-p.age/p.life,0,1));}else if(p.kind==='spark')line(g,p.x,p.y,p.x-p.vx*.03,p.y-p.vy*.03,'#ffd492',1.1);else if(p.kind==='ice'){g.save();g.translate(p.x,p.y);g.rotate(p.age*4+p.vx*.02);paintGlassFleck(g,p.size);g.restore();}else acidEffects.drawDrop(g,p.x,p.y,p.size,p.vx,p.vy);}g.globalAlpha=1;
  if(vectorActive)g.finish();g.setContentVisible(vectorActive);
  const sources=sharedSources??state.fireSources(t,scale());
  // GPU density field runs at up to 48Hz on its own retained layer.
  // Input, spray, smoke and all other effects keep the regular animation cadence.
  if(sources.length||fire.particles.length||fireVisible||jetActive||jetVisible||puffs.length||puffsVisible||modelMode||modelVisible){
   if(jetActive||jetVisible||puffs.length||puffsVisible||modelMode||modelVisible||!lastTime||t-lastTime>=1/48){
    const framebuffer=flamePass.bindRetained(),gl=flamePass.gl;gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    fire.drawGPU(lastTime?clamp(t-lastTime,0,.12):1/48,sources,scale(),w,h,{framebuffer,width:W,height:HH});
    if(modelMode)weaponModel.draw(tip.x,tip.y,angle,modelMode,390,hh);
    modelVisible=!!modelMode;flames.dataset.gpuModel=modelMode??'';
    jetVisible=jetActive&&flameJet.draw(tip.x,tip.y,a.x,a.y,t,390,hh);
    puffs.draw(390,hh);puffsVisible=puffs.length>0;
    flames.dataset.jet=String(jetVisible);flames.dataset.gpuPuffs=String(puffs.length);
    lastTime=t;fireVisible=fire.particles.length>0;flamePass.finish();flamePass.setContentVisible(fireVisible||jetVisible||puffsVisible||modelVisible);
   }
  }else{lastTime=0;flamePass.setContentVisible(false);}
  damage.dataset.cells=String(state.cells.size);damage.dataset.stage=String(state.stage);effect.dataset.held=String(state.held);effect.dataset.mode=active??'';effect.dataset.particles=String(particles.length+fire.particles.length);effect.dataset.fires=String(sources.length);effect.dataset.acidPools=String(state.pools.length);effect.dataset.acidDraws=String(liquidCells.size);
 }
 // Sample the visibly burning jet, not its smoke, in the same coordinates as its renderer.
 function jetBurnSources(){
  if(active!=='flamethrower'||!state.held)return [];
  const a=state.aim,tip={x:a.x>195?66:324,y:Math.max(45,H()-87)},d=Math.hypot(a.x-tip.x,a.y-tip.y),s=scale();
  if(d<1)return [];
  const steps=Math.min(48,Math.max(1,Math.ceil(d/12))),half=clamp(13+d*.085,16,38);
  return Array.from({length:steps},(_,i)=>{const u=(i+.5)/steps;return {x:(tip.x+(a.x-tip.x)*u)*s,y:(tip.y+(a.y-tip.y)*u)*s,radius:Math.max(5,half*(.12+.62*Math.pow(u,.64)))*s,strength:.65};});
 }
 return {state,buttons,jetBurnSources,get active(){return active;},get animating(){return state.animating||state.dirty.size>0||particles.length>0||fire.particles.length>0||fireVisible||jetVisible||puffsVisible||last-state.flash<.15;},setActive(mode?:ExtraMode){active=mode;for(const b of buttons)b.setAttribute('aria-pressed',String(b.id===mode));},start,step,draw,aim(x:number,y:number){state.move(x*390,y*H());},stop(){state.stop();},shatter(x:number,y:number){const n=state.shatter(x*390,y*H());if(n)emit(x*390,y*H(),'ice',Math.min(34,n*4));return n;},reset(){state.reset();particles=[];fire.reset();flamePass.setContentVisible(false);coldMist.reset();fireVisible=false;jetVisible=false;puffsVisible=false;modelVisible=false;flames.dataset.gpuModel='';puffs.begin();flames.dataset.gpuPuffs='0';flames.dataset.jet='false';last=lastTime=nextVapor=0;lastPaint=-Infinity;seen=-1;}};
}
