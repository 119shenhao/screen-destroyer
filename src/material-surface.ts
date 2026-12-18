import {exposedParts} from './material-mask.ts';
import {materialProfiler as mp} from './material-profiler.ts';
import {MaterialDose} from './material-dose.ts';
import {SheetIndex,exposure,layersAt,ALL} from './physical-layers.ts';
import {aperture,type BulletHole} from './bullet-hole.ts';
// Shared irreversible material cores, independent of weapon draw order.
// Coordinates are 390-wide logical pixels; see the shared five-stage contract.
import {LAYER,CORE_LAYERS,layerAt,fieldMaturity,type CoreLayer,type MaterialDepth} from './material-layers.ts';
import {sawKerf} from './saw-kerf.ts';
import {blotRadius,BLOT_Y_SCALE} from './blot.ts';
import {laserLevel,laserRadius} from './laser-scars.ts';
import {thermalStage} from './thermal-damage.ts';
import {acidStage} from './acid-effects.ts';
import {makeBoard} from './board.ts';
import {renderSize} from './resolution.ts';
import {damageRegions} from './engine-native/dirty-regions.ts';
import {PenetrationState,type PenetrationTool} from './penetration.ts';
import {freezeStressStage} from './extra-weapons.ts';
import type {Damage,ImpactRecord} from './damage';
import type {DrillDamage} from './drill';
import type {SawDamage} from './saw';
import type {ExtraState} from './extra-weapons';
type Point=[number,number];
export type {MaterialDepth} from './material-layers.ts';
export type MaterialPatch={clearLCD?:boolean;id:string;depth:CoreLayer;points:Point[];signature:string;color?:string;style?:'blast';bounds:[number,number,number,number]};
const TAU=Math.PI*2;
export const MATERIAL_TILE=64;
const TILE=MATERIAL_TILE;
function rng(seed:number){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function radial(x:number,y:number,n:number,r:(a:number)=>number,stretch=1,shift=0):Point[]{
 return Array.from({length:n},(_,i)=>{const a=i*TAU/n+shift,d=r(a);return [x+Math.cos(a)*d,y+Math.sin(a)*d*stretch];});
}
export function patch(id:string,depth:CoreLayer,points:Point[],color?:string,style?:'blast'):MaterialPatch{
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 // Include the inward shadow sample even across tile seams.
 // Void identity participates in exact completion and occlusion. A
 // subpixel remnant must invalidate the previous fully open tile.
 const contour=depth===LAYER.VOID?points.join(';'):points.map(p=>p.map(v=>v.toFixed(3)).join(',')).join(';');
 const pad=3;return {id,depth,points,color,style,bounds:[Math.min(...xs)-pad,Math.min(...ys)-pad,Math.max(...xs)+pad,Math.max(...ys)+pad],signature:depth+':'+(color??'')+':'+(style??'')+':'+contour};
}
// Stable per-site polygons: the same center and seed survive every hit.
// Physical core growth is monotonic; no recent-impact ring buffer can evict it.
function impactMaterial(p:ImpactRecord,H:number):MaterialPatch[]{
 const out:MaterialPatch[]=[],n=p.strength,seed=p.seed,x=p.x*390,y=p.y*H,i=p.id;if(n<3)return out;
 out.push(patch('impact:'+i,2,radial(x,y,120,a=>Math.max(0,blotRadius(a,n,seed)-.9)/Math.hypot(Math.cos(a),Math.sin(a)*BLOT_Y_SCALE)),'#15121b'));
 if(n>=4&&!p.blast){
  const radius=8.5+Math.max(0,n-5)*1.6,shape=(r:number)=>{const rand=rng(Math.floor(seed*193573));return radial(x,y,34,()=>r*(.79+rand()*.37),.84);};
  out.push(patch('impact-backlight:'+i,LAYER.BACKLIGHT,shape(radius+4.0)));
  if(n>=5)out.push(patch('impact-board:'+i,LAYER.BOARD,shape(radius)));
  if(n>=7)out.push(patch('impact-void:'+i,LAYER.VOID,shape(radius*(.44+(n-7)*.10))));
 }
 return out;
}
export function impactMaterials(d:Damage,H:number):MaterialPatch[]{const out:MaterialPatch[]=[];for(const p of d.records.values())out.push(...impactMaterial(p,H));return out;}
export function drillMaterials(d:DrillDamage,H:number,delta=false):MaterialPatch[]{
 const out:MaterialPatch[]=[];
 for(const [i,b] of delta?d.materialDirty:d.holes.entries()){
  if(b.depth<.8)continue;
  const x=b.x*390,y=b.y*H,radius=3+Math.min(1.7,b.depth)*7;
  const shape=(factor:number)=>{const rand=rng(((b.seed+.123)*4294967295)>>>0);return radial(x,y,22,()=>radius*factor*(.86+rand()*.25));};
  const level=layerAt('drill',b.depth);
  out.push(patch('drill:'+i,LAYER.LCD,shape(1),'#171520'));
  if(level>=LAYER.BACKLIGHT)out.push(patch('drill-backlight:'+i,LAYER.BACKLIGHT,shape(.88)));
  if(level>=LAYER.BOARD)out.push(patch('drill-board:'+i,LAYER.BOARD,shape(.74)));
  if(level>=LAYER.VOID)out.push(patch('drill-void:'+i,LAYER.VOID,shape(.52)));
  else if(b.depth>1.5)out.push(patch('drill-char:'+i,LAYER.BOARD,shape(.63*(b.depth-1.5)/1.15),'#241d17'));
 }
 return out;
}
export function sawMaterials(d:SawDamage,H:number,delta=false):MaterialPatch[]{
 const out:MaterialPatch[]=[],stretch=H/d.H;
 for(const [key,c] of delta?d.materialDirty:d.cells){
  const level=layerAt('saw',c.depth);if(level<LAYER.LCD)continue;
  out.push(patch('saw:'+key,LAYER.LCD,sawKerf(c.x,c.y,c.angle,level===2?4:7,c.seed,stretch),'#171521'));
  if(level>=LAYER.BACKLIGHT)out.push(patch('saw-backlight:'+key,LAYER.BACKLIGHT,sawKerf(c.x,c.y,c.angle,5.5,c.seed,stretch)));
  if(level>=LAYER.BOARD)out.push(patch('saw-board:'+key,LAYER.BOARD,sawKerf(c.x,c.y,c.angle,4,c.seed,stretch)));
  if(level>=LAYER.VOID)out.push(patch('saw-void:'+key,LAYER.VOID,sawKerf(c.x,c.y,c.angle,2.5,c.seed,stretch)));
 }
 return out;
}
const extraPatchCache=new WeakMap<object,{sig:string;patches:MaterialPatch[]}>();
export function extraMaterials(d:ExtraState,delta=false):MaterialPatch[]{
 const out:MaterialPatch[]=[];
 for(const [key,c] of delta?d.materialDirty:d.cells){
  const level=layerAt('thermal',c.thermalDepth),laser=layerAt('laser',c.laserDepth),acid=layerAt('acid',c.acid),cold=layerAt('freeze',c.coldDepth),mature=fieldMaturity(c),signature=[level,laser,laserLevel(c.laserDepth),acid,cold,c.hole>.8,mature].join(':');
  const old=extraPatchCache.get(c);if(old?.sig===signature){out.push(...old.patches);continue;}const start=out.length;
  const thermal=(radius:number)=>{const r=rng(Math.floor((c.seed+19)*1373197)>>>0),shift=r()*TAU;return radial(c.x,c.y,14,()=>radius*(.86+r()*.28),1,shift);};
  if(level>=2)out.push(patch('thermal:'+key,LAYER.LCD,thermal(12),'#211a21'));
  if(level>=3)out.push(patch('thermal-backlight:'+key,LAYER.BACKLIGHT,thermal(9.8)));
  if(level>=4)out.push(patch('thermal-board:'+key,LAYER.BOARD,thermal(mature&1?9:7.9)));
  if(level>=5)out.push(patch('thermal-void:'+key,LAYER.VOID,thermal(mature&1?8.6:5.6)));
  if(c.laserDepth>0){
   const r=laserRadius(laserLevel(c.laserDepth));
   if(laser>=LAYER.LCD)out.push(patch('laser:'+key,LAYER.LCD,radial(c.x,c.y,32,()=>r),'#1b151b'));
   if(laser>=3)out.push(patch('laser-backlight:'+key,LAYER.BACKLIGHT,radial(c.x,c.y,32,()=>r*.84)));
   if(laser>=4)out.push(patch('laser-board:'+key,LAYER.BOARD,radial(c.x,c.y,32,()=>r*.65)));
   if(laser>=5)out.push(patch('laser-void:'+key,LAYER.VOID,radial(c.x,c.y,32,()=>mature&2?7.2:r*.38)));
  }
  const acidShape=(radius:number)=>{const r=rng(Math.floor(c.seed*19331)),shift=r()*TAU;return radial(c.x,c.y,18,()=>radius*(.77+r()*.38),1.12,shift);};
  if(acid>=2)out.push(patch('acid:'+key,LAYER.LCD,acidShape(mature&4?10.5:acid>=3?9.3:4.8),'#242f15'));
  if(acid>=3)out.push(patch('acid-backlight:'+key,LAYER.BACKLIGHT,acidShape(mature&4?10.1:7.6)));
  if(acid>=4)out.push(patch('acid-board:'+key,LAYER.BOARD,acidShape(mature&4?9.7:5.9)));
  if(acid>=5)out.push(patch('acid-void:'+key,LAYER.VOID,acidShape(mature&4?9.4:3.8)));
  if(cold>=2)out.push(patch('cold:'+key,LAYER.LCD,thermal(10),'#182331'));
  if(cold>=3)out.push(patch('cold-backlight:'+key,LAYER.BACKLIGHT,thermal(mature&8?9.2:8.2)));
  if(cold>=4)out.push(patch('cold-board:'+key,LAYER.BOARD,thermal(mature&8?8.9:6.2)));
  if(cold>=5)out.push(patch('cold-void:'+key,LAYER.VOID,thermal(mature&8?8.6:3.6)));
  if(c.hole>.8)out.push(patch('old-board:'+key,LAYER.BOARD,radial(c.x,c.y,4,()=>4.1,1,Math.PI/4)));
  extraPatchCache.set(c,{sig:signature,patches:out.slice(start)});
 }
 return out;
}
const inheritedCuts=new WeakMap<MaterialField,WeakMap<object,Map<string,MaterialPatch[]>>>();
export function penetrationMaterials(state:PenetrationState,field?:MaterialField,delta=false):MaterialPatch[]{
 return mp.run('generate',()=>{
 let cache=field&&inheritedCuts.get(field);
 if(field&&!cache)inheritedCuts.set(field,cache=new WeakMap());
 const out:MaterialPatch[]=[];
 for(const c of delta?state.materialDirty:state.cells.values())for(const depth of CORE_LAYERS){
  const radius=c.cores[depth-2];if(!radius)continue;
  const rand=rng(Math.floor(c.seed*4294967295)),shift=rand()*TAU,blast=!!(c.blastCores&(1<<(depth-2)));
  const phase=rand()*TAU,phase2=rand()*TAU;
  // Broad irregular torn lobes, with coherent nested contours and fewer hard
  // alternating polygon corners. Other tools keep their small original shapes.
  const points=blast?radial(c.x,c.y,36,a=>radius*(1+.085*Math.sin(3*a+phase)+.055*Math.sin(5*a+phase2)+.025*Math.sin(9*a+shift)),.92,shift):radial(c.x,c.y,20,()=>radius*(.83+rand()*.31),.92,shift);
  const p=patch('penetration:'+c.id+':'+depth,depth,points,depth===LAYER.LCD?'#181621':undefined,blast?'blast':undefined);
  // Same-site contours are already nested. A displaced contact inherits
  // the real opening from any source, including a different tool.
  if(!field||!cache||blast||depth===2||c.cores.slice(0,depth-2).every(Boolean)){out.push(p);continue;}
  let site=cache.get(c);
  if(!site)cache.set(c,site=new Map());
  const key=depth+':'+p.signature;
  let pieces=site.get(key);
  if(!pieces){
   pieces=exposedParts(field,p,tileKeys(p)).map((part,i)=>patch(p.id+':clip:'+i,depth,part));
   site.set(key,pieces);
  }
  out.push(...pieces);
 }
 return out;
 },()=> 'sites '+(delta?state.materialDirty.size:state.cells.size));
}
function tileKeys(p:MaterialPatch){
 const [x,y,X,Y]=p.bounds,keys:string[]=[];
 for(let a=Math.floor(x/TILE);a<=Math.floor(X/TILE);a++)for(let b=Math.floor(y/TILE);b<=Math.floor(Y/TILE);b++)keys.push(a+':'+b);
 return keys;
}
export function contains(p:MaterialPatch,x:number,y:number){
 const [a,b,A,B]=p.bounds;if(x<a||x>A||y<b||y>B)return false;
 let inside=false;
 for(let i=0,j=p.points.length-1;i<p.points.length;j=i++){
  const [u,v]=p.points[i],[U,V]=p.points[j];
  if((v>y)!==(V>y)&&x<(U-u)*(y-v)/(V-v)+u)inside=!inside;
 }
 return inside;
}
// The same stage geometry drives hit testing and the GPU core. Only cosmetic
// heat rims extend beyond the core; no damage thresholds or radii are changed.
export const isBlastPatch=(p:MaterialPatch)=>p.style==='blast';
export const isThermalPatch=(p:MaterialPatch)=>p.id.startsWith('thermal:')||p.id.startsWith('thermal-')||p.id.startsWith('laser:')||p.id.startsWith('laser-');
export function thermalRimWidth(depth:CoreLayer){return depth===5?2.6:depth===4?1.7:depth===3?1.9:2.6;}
// Cosmetic gun-impact pits are indexed separately from physical material.
// They cannot create a core, increase depth, or enter through-hole coverage.
export type GunMark={x:number;y:number;depth:2|3|4;wear:number;seed:number};
const GUN_MARK_MAX=3.8;
function edgeDistance(points:Point[],x:number,y:number){
 let distance=Infinity;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const [a,b]=points[j],[c,d]=points[i],dx=c-a,dy=d-b;
  const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/Math.max(1e-9,dx*dx+dy*dy)));
  distance=Math.min(distance,Math.hypot(x-a-t*dx,y-b-t*dy));
 }
 return distance;
}
export class MaterialField{
 readonly dose=new MaterialDose();
 readonly sheets=new SheetIndex();
 private openings:BulletHole[]=[];
 private history=0;
 private indexOpening(a:BulletHole,H:number){
  const p=patch('aperture:'+a.id,2,aperture(a,H));
  p.clearLCD=true;
  this.upsert('glass',p);
 }
 puncture(a:BulletHole,H:number){
  this.openings.push(a);
  this.indexOpening(a,H);
 }
 resizeOpenings(H:number){for(const a of this.openings)this.indexOpening(a,H);}
 reset(){
  for(const [key,p] of this.patches)this.remove(key,p);
  inheritedCuts.delete(this);
  this.dose.reset();
  this.openings.length=this.history=0;
  this.clearGunMarks();
 }
 // Runtime writes are monotone. Only discard an older contour when the new
 // contour encloses it. A change of shape or eviction must never heal a cut.
 commit(source:string,next:MaterialPatch[]){
  return mp.run('commit',()=>{
  for(const p of next){
   const key=source+'/'+p.id,old=this.patches.get(key);
   if(old?.signature===p.signature)continue;
   if(old){
    if(!old.points.every(([x,y])=>contains(p,x,y))){
     this.patches.set('archive/'+this.history++,old);
     this.patches.delete(key);
    }else this.remove(key,old);
   }
   this.insert(key,p);
  }
  },()=>source+' writes '+next.length+' total '+this.count);
 }
 private patches=new Map<string,MaterialPatch>();
 private tiles=new Map<string,Set<MaterialPatch>>();
 // Independent point-query bins. A busy render tile can contain thousands
 // of thin fan pieces. A contact only needs polygons crossing its own bin.
 private probes=new Map<string,Set<MaterialPatch>>();
 // A 12px bin contains at most nine 5px grid probes (center and edges
 // of the 10px continuous-weapon footprint). Track exact coordinates only.
 // No caching of arbitrary trajectories, wear/dose or excluded sources.
 private probeMasks=new WeakMap<Set<MaterialPatch>,Int16Array>();
 private probeBin(x:number,y:number){return this.probes.get(Math.floor(x/12)+':'+Math.floor(y/12));}
 private indexProbes(p:MaterialPatch,add:boolean){
  const [x,y,X,Y]=p.bounds;
  for(let a=Math.floor(x/12);a<=Math.floor(X/12);a++)
   for(let b=Math.floor(y/12);b<=Math.floor(Y/12);b++){
    const key=a+':'+b;
    let set=this.probes.get(key);
    if(set)this.probeMasks.delete(set);
    if(add){
     if(!set)this.probes.set(key,set=new Set());
     set.add(p);
    }else if(set){
     set.delete(p);
     if(!set.size)this.probes.delete(key);
    }
   }
 }
 private gunMarks=new Map<string,GunMark>();
 private gunTiles=new Map<string,Set<GunMark>>();
 get gunMarkCount(){return this.gunMarks.size;}
 gunMarksInTile(key:string):Iterable<GunMark>{return this.gunTiles.get(key)??[];}
 // Constrain the entire pit to one real containing polygon, even at the
 // edge of a torn film. Later deeper cores still paint over the pit.
 gunMarkRadius(m:GunMark){
  if(this.at(m.x,m.y)!==m.depth)return 0;
  let radius=0;
  for(const q of this.probeBin(m.x,m.y)??[]){
   if(!q.clearLCD&&q.depth===m.depth&&contains(q,m.x,m.y))radius=Math.max(radius,edgeDistance(q.points,m.x,m.y));
  }
  return Math.max(0,Math.min(2.8+(m.wear-1)*.5,radius-.15));
 }
 markGunContact(x:number,y:number){
  return mp.run('mark',()=>{
  const depth=this.at(x,y);
  if(depth!==2&&depth!==3&&depth!==4)return false;
  const id=depth+':'+Math.floor(x/4)+':'+Math.floor(y/4),old=this.gunMarks.get(id);
  if(old&&old.wear>=3)return false;
  const mark=old??{x,y,depth,wear:0,seed:((Math.imul(Math.floor(x*16),73856093)^Math.imul(Math.floor(y*16),19349663)^depth)>>>0)/4294967296};
  const next={...mark,wear:mark.wear+1};
  if(this.gunMarkRadius(next)<.65)return false;
  mark.wear=next.wear;this.gunMarks.set(id,mark);
  for(let a=Math.floor((mark.x-GUN_MARK_MAX)/TILE);a<=Math.floor((mark.x+GUN_MARK_MAX)/TILE);a++)for(let b=Math.floor((mark.y-GUN_MARK_MAX)/TILE);b<=Math.floor((mark.y+GUN_MARK_MAX)/TILE);b++){
   const key=a+':'+b;let set=this.gunTiles.get(key);if(!set){set=new Set();this.gunTiles.set(key,set);}set.add(mark);this.dirty.add(key);
  }
  this.revision++;return true;
  },()=> 'bin '+(this.probeBin(x,y)?.size??0));
 }
 clearGunMarks(){if(!this.gunMarks.size)return;for(const key of this.gunTiles.keys())this.dirty.add(key);this.gunMarks.clear();this.gunTiles.clear();this.revision++;}
 readonly dirty=new Set<string>();readonly throughDirty=new Set<string>();revision=0;private depthCounts=[0,0,0,0,0,0];
 get deepest():MaterialDepth{for(let i=5;i>=2;i--)if(this.depthCounts[i])return i as CoreLayer;return 0;}
 all(){return this.patches.values();}
 private remove(key:string,old:MaterialPatch){this.indexProbes(old,false);this.sheets.remove(old);for(const tile of tileKeys(old)){const set=this.tiles.get(tile);set?.delete(old);if(!set?.size)this.tiles.delete(tile);this.dirty.add(tile);if(old.depth===LAYER.VOID)this.throughDirty.add(tile);} this.patches.delete(key);this.depthCounts[old.clearLCD?1:old.depth]--;this.revision++;}
 private insert(key:string,p:MaterialPatch){this.indexProbes(p,true);this.sheets.add(p);this.patches.set(key,p);this.depthCounts[p.clearLCD?1:p.depth]++;this.revision++;for(const tile of tileKeys(p)){let set=this.tiles.get(tile);if(!set){set=new Set();this.tiles.set(tile,set);}set.add(p);this.dirty.add(tile);if(p.depth===LAYER.VOID)this.throughDirty.add(tile);}}
 // Update a single stable site without enumerating every historical impact.
 upsert(source:string,p:MaterialPatch){const key=source+'/'+p.id,old=this.patches.get(key);if(old?.signature===p.signature)return;if(old)this.remove(key,old);this.insert(key,p);}
 replace(source:string,next:MaterialPatch[]){
  const incoming=new Map(next.map(p=>[source+'/'+p.id,p]));
  for(const [key,old] of this.patches){if(!key.startsWith(source+'/'))continue;const p=incoming.get(key);if(p?.signature===old.signature){incoming.delete(key);continue;}this.remove(key,old);}
  for(const [key,p] of incoming)this.insert(key,p);
 }
 private sample(x:number,y:number,exclude=''){
  return mp.run('query',()=>{
  const bin=this.probeBin(x,y);
  if(!bin)return 0;
  let cache:Int16Array|undefined,slot=0;
  if(!exclude&&x>=0&&y>=0&&x%5===0&&y%5===0){
   slot=(x/5)%3+3*((y/5)%3);
   cache=this.probeMasks.get(bin);
   if(!cache)this.probeMasks.set(bin,cache=new Int16Array(9).fill(-1));
   if(cache[slot]>=0)return cache[slot];
  }
  let removed=0,damaged=0;
  for(const p of bin){
   if(exclude&&(p.id.startsWith(exclude+':')||p.id.startsWith(exclude+'-')))continue;
   const cut=this.sheets.get(p);
   if(((cut.removed&~removed)||(cut.damaged&~damaged))&&contains(p,x,y)){
    removed|=cut.removed;damaged|=cut.damaged;
    if(removed===ALL)break;
   }
  }
  const value=removed|(damaged<<4);
  if(cache)cache[slot]=value;
  return value;
  },()=> 'bin '+(this.probeBin(x,y)?.size??0));
 }
 layers(x:number,y:number){
  const value=this.sample(x,y);
  const remaining=this.dose.inspect(x,y)?.remaining;
  let damaged=value>>4;
  if(remaining)for(let i=0;i<4;i++)if(remaining[i]<1&&remaining[i]>0)damaged|=1<<i;
  return layersAt(value&ALL,damaged);
 }
 at(x:number,y:number,exclude=''):MaterialDepth{
  return exposure(this.sample(x,y,exclude)&ALL);
 }
 // A containing void with enough edge clearance proves the entire cell empty.
 // Otherwise sample residual material; an inconclusive union never suppresses contact.
 remainingFootprint(x:number,y:number,half:number):MaterialDepth{
  const center=this.at(x,y);if(center!==LAYER.VOID)return center;
  const radius=Math.SQRT2*half;
  for(const p of this.probeBin(x,y)??[])if(p.depth===LAYER.VOID&&contains(p,x,y)&&edgeDistance(p.points,x,y)>=radius)return LAYER.VOID;
  let depth:number=LAYER.VOID;
  for(const dx of [-half,0,half])for(const dy of [-half,0,half])if(dx||dy){depth=Math.min(depth,this.at(x+dx,y+dy));if(depth===0)return 0;}
  return (depth===LAYER.VOID?0:depth) as MaterialDepth;
 }
 get count(){return this.patches.size;}
 keys(){return this.tiles.keys();}
 inTile(key:string){return this.tiles.get(key)??[];}
}
// Sample the pre-explosion surface so one blast cannot recursively deepen its own fresh glass damage.
export function applyBoardBlast(progress:PenetrationState,field:MaterialField,x:number,y:number,H:number){
 const centerDepth=field.at(x,y),contacts:{x:number;y:number}[]=[];
 if(centerDepth===LAYER.BOARD)contacts.push({x,y});
 // A charge can also break the exposed PCB beside its center, even if the center is already a void.
 const rim:{x:number;y:number}[]=[];for(const radius of [19,36])for(let i=0;i<8;i++){const a=i*Math.PI/4+(radius===36?Math.PI/8:0),X=x+Math.cos(a)*radius,Y=y+Math.sin(a)*radius;if(X>=0&&X<=390&&Y>=0&&Y<=H&&field.at(X,Y)===LAYER.BOARD)rim.push({x:X,y:Y});}
 const result=progress.hit(x,y,'bomb',centerDepth,true);let n=0;for(const q of rim){if(n>=4)break;if(contacts.some(c=>Math.hypot(c.x-q.x,c.y-q.y)<16))continue;const r=progress.hit(q.x,q.y,'bomb',LAYER.BOARD,true);if(r.before===LAYER.BOARD){contacts.push(q);n++;}}
 return {...result,boardContacts:contacts};
}
export function createMaterialSurface(game:HTMLElement,d:Damage,drill:DrillDamage,saw:SawDamage,extra:ExtraState){
 const field=new MaterialField(),progress=new PenetrationState(),layer=document.createElement('canvas');
 field.dose.bind([d,drill,saw,extra,progress]);
 layer.id='material-cores';layer.setAttribute('aria-hidden','true');Object.assign(layer.style,{pointerEvents:'none',zIndex:'0'});game.append(layer);
 const guarantees:{x:number;y:number;radius:number;seed:number}[]=[];
 let H=0,impactReset=-1,rev=[-1,-1,-1,-1,-1];layer.width=layer.height=1;layer.style.visibility='hidden';
 // A volley observes each preceding impact, but never replays old sites.
 // GPU tiles and the passage index are flushed once by the normal frame.
 function flushContacts(){
  if(rev[4]===progress.revision)return;
  return mp.run('flush',()=>{
  field.commit('penetration',penetrationMaterials(progress,field,true));
  rev[4]=progress.revision;progress.materialDirty.clear();
  });
 }
 function sync(){
  return mp.run('sync',()=>{
  const nextH=game.clientHeight/Math.max(1,game.clientWidth)*390,changed=H!==nextH;H=nextH;
  const list=[d.revision,drill.revision,saw.revision,extra.materialRevision,progress.revision],sources=['impact','drill','saw','extra','penetration'];
  const build=[()=>impactMaterials(d,H),()=>drillMaterials(drill,H,!changed),()=>sawMaterials(saw,H,!changed),()=>extraMaterials(extra,!changed),()=>penetrationMaterials(progress,field)];
  const queues=[d.materialDirty,drill.materialDirty,saw.materialDirty,extra.materialDirty,progress.materialDirty];
  if(changed||impactReset!==d.resetRevision){
   if(impactReset!==d.resetRevision){rev.fill(-1);}
   else field.resizeOpenings(H);
   field.replace('impact',impactMaterials(d,H));impactReset=d.resetRevision;
  }
  else for(const p of d.materialDirty)field.commit('impact',impactMaterial(p,H));
  d.materialDirty.clear();rev[0]=list[0];
  if(changed)guarantees.forEach(addGuarantee);

  if(!progress.cells.size)field.clearGunMarks();
  for(let i=1;i<list.length;i++)if(changed||rev[i]!==list[i]){
   if(changed)field.replace(sources[i],build[i]());
   else if(i===4){flushContacts();continue;}
   else field.commit(sources[i],build[i]());
   rev[i]=list[i];queues[i].clear();
  }
  },undefined,true);
 }
 function addGuarantee(guarantee:typeof guarantees[number],id:number){
  const {x,y,radius,seed}=guarantee;
  const centerX=Math.max(0,Math.min(390,x*390)),centerY=Math.max(0,Math.min(H,y*H));
  const outline=(scale:number)=>{const random=rng(seed);return radial(centerX,centerY,28,()=>radius*scale*(.88+random()*.24),.93);};
  field.upsert('round',patch('guarantee-board'+id,LAYER.BOARD,outline(1.28)));
  field.upsert('round',patch('guarantee-void'+id,LAYER.VOID,outline(1)));
 }
 let drawnRevision=-1,drawnImpact=-1;
 function draw(){sync();
  if(drawnRevision===field.revision&&drawnImpact===d.revision)return;
  drawnRevision=field.revision;drawnImpact=d.revision;
  layer.dataset.penetrationStage=String(progress.stage);layer.dataset.materialStage=String(field.deepest);layer.dataset.cores=String(field.count);layer.dataset.gunMarks=String(field.gunMarkCount);layer.dataset.impactSites=String(d.records.size);layer.dataset.hammerVoids=String([...d.records.values()].filter(p=>!p.blast&&p.strength>=7).length);layer.dataset.renderer='native-scene-material';}
 return {sync,draw,progress,field,puncture:(a:BulletHole)=>field.puncture(a,H),
  guarantee(x:number,y:number,radius:number){const cut={x,y,radius,seed:Math.floor(Math.random()*4294967296)};addGuarantee(cut,guarantees.length);guarantees.push(cut);},
  resetGuarantee(){guarantees.length=0;field.reset();},
  blast:(x:number,y:number)=>applyBoardBlast(progress,field,x*390,y*H,H),hit:(x:number,y:number,tool:PenetrationTool)=>mp.run('hit',()=>{
   const X=x*390,Y=y*H,depth=field.at(X,Y),gun=tool==='smg'||tool==='shotgun';
   const clear=depth===2&&field.layers(X,Y).lcd==='intact';
   if(gun&&!clear)field.markGunContact(X,Y);
   // A clear aperture exposes LCD but has not spent the LCD failure dose.
   const result=mp.run('dose',()=>progress.hit(X,Y,tool,clear?0:depth,true));
   if(clear){result.glass=false;result.before=2;}
   // Seed the newly exposed physical core at its actual stable site. This
   // avoids a pristine gray disk replacing a cluster of cracked glass.
   if(gun)flushContacts();
   if(gun&&(result.after>result.before||clear&&result.after===2)&&result.after>=LAYER.LCD&&result.after<LAYER.VOID&&result.site){
    field.markGunContact(result.site.x,result.site.y);
   }
   return result;
  },()=>tool+' patches '+field.count,true),at:(x:number,y:number,exclude='')=>field.at(x*390,y*H,exclude),atLogical:(x:number,y:number)=>field.at(x,y)};
}
