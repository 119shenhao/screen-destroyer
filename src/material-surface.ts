// Shared irreversible material cores, independent of weapon draw order.
// Coordinates are 390-wide logical pixels; depths: 2 LCD, 3 board, 4 void.
import {blotRadius,BLOT_Y_SCALE} from './blot.ts';
import {laserLevel,laserRadius} from './laser-scars.ts';
import {thermalStage} from './thermal-damage.ts';
import {acidStage} from './acid-effects.ts';
import {sharedGPUBoard} from './gpu-board.ts';
import {GPUVector} from './gpu-vector.ts';
import {takeDamageRegion} from './damage-work.ts';
import {GPUThermalDamage} from './gpu-thermal-damage.ts';
import {THERMAL_SUPPORT,type ThermalCell} from './thermal-damage.ts';
import {renderSize} from './resolution.ts';
import {PenetrationState,type PenetrationTool} from './penetration.ts';
import {freezeStressStage} from './extra-weapons.ts';
import type {Damage} from './damage';
import type {DrillDamage} from './drill';
import type {SawDamage} from './saw';
import type {ExtraState} from './extra-weapons';
type Point=[number,number];
export type MaterialDepth=0|2|3|4;
export type MaterialPatch={id:string;depth:2|3|4;points:Point[];signature:string;color?:string;bounds:[number,number,number,number]};
const TAU=Math.PI*2,TILE=64;
function rng(seed:number){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function radial(x:number,y:number,n:number,r:(a:number)=>number,stretch=1,shift=0):Point[]{
 return Array.from({length:n},(_,i)=>{const a=i*TAU/n+shift,d=r(a);return [x+Math.cos(a)*d,y+Math.sin(a)*d*stretch];});
}
function patch(id:string,depth:2|3|4,points:Point[],color?:string):MaterialPatch{
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 return {id,depth,points,color,bounds:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],signature:depth+':'+(color??'')+':'+points.map(p=>p.map(v=>v.toFixed(3)).join(',')).join(';')};
}
function capsule(x:number,y:number,angle:number,r:number,stretch=1):Point[]{
 // Match the rounded 7.6px saw segments, including their resized Y axis.
 const dx=Math.cos(angle)*3.8,dy=Math.sin(angle)*3.8;
 const points:Point[]=[];
 for(let i=0;i<=10;i++){const a=angle-Math.PI/2+i*Math.PI/10;points.push([x+dx+Math.cos(a)*r,(y+dy+Math.sin(a)*r)*stretch]);}
 for(let i=0;i<=10;i++){const a=angle+Math.PI/2+i*Math.PI/10;points.push([x-dx+Math.cos(a)*r,(y-dy+Math.sin(a)*r)*stretch]);}
 return points;
}
export function impactMaterials(d:Damage,H:number):MaterialPatch[]{
 const out:MaterialPatch[]=[];
 for(let i=0;i<d.count;i++){
  const k=i*4,n=d.data[k+2],seed=d.data[k+3],x=d.data[k]*390,y=d.data[k+1]*H;if(n<3)continue;
  out.push(patch('impact:'+i,2,radial(x,y,120,a=>Math.max(0,blotRadius(a,n,seed)-.9)/Math.hypot(Math.cos(a),Math.sin(a)*BLOT_Y_SCALE)),'#020203'));
  if(n>=4&&!d.blastSlots[i]){
   const r=rng(Math.floor(seed*193573)),radius=8.5+(n-4)*1.6;
   out.push(patch('impact-board:'+i,3,radial(x,y,34,()=>radius*(.79+r()*.37),.84)));
   if(n>=7){const rv=rng(Math.floor(seed*193573));out.push(patch('impact-void:'+i,4,radial(x,y,34,()=>radius*(.44+(n-7)*.10)*(.79+rv()*.37),.84),'#030405'));}
  }
 }
 return out;
}
export function drillMaterials(d:DrillDamage,H:number):MaterialPatch[]{
 const out:MaterialPatch[]=[];
 for(const [i,b] of d.holes.entries()){
  if(b.depth<.8)continue;
  const x=b.x*390,y=b.y*H,radius=3+Math.min(1.7,b.depth)*7;
  const shape=(factor:number)=>{const rand=rng(((b.seed+.123)*4294967295)>>>0);return radial(x,y,22,()=>radius*factor*(.86+rand()*.25));};
  out.push(patch('drill:'+i,2,shape(1),'#080b10'));
  if(b.depth>=1.5)out.push(patch('drill-board:'+i,3,shape(.74)));
  if(b.depth>=2.65)out.push(patch('drill-void:'+i,4,shape(.72),'#080a0c'));
  else if(b.depth>1.5)out.push(patch('drill-char:'+i,3,shape(.72*(b.depth-1.5)/1.15),'#241d17'));
 }
 return out;
}
export function sawMaterials(d:SawDamage,H:number):MaterialPatch[]{
 const out:MaterialPatch[]=[],stretch=H/d.H;
 for(const [key,c] of d.cells){
  if(c.stage<2)continue;
  out.push(patch('saw:'+key,2,capsule(c.x,c.y,c.angle,c.stage===2?3.5:5.5,stretch),'#0d1116'));
  if(c.stage>=3)out.push(patch('saw-board:'+key,3,capsule(c.x,c.y,c.angle,4,stretch)));
  if(c.stage>=4)out.push(patch('saw-void:'+key,4,capsule(c.x,c.y,c.angle,2.5,stretch),'#151315'));
 }
 return out;
}
const extraPatchCache=new WeakMap<object,{key:string;patches:MaterialPatch[]}>();
export function extraMaterials(d:ExtraState):MaterialPatch[]{
 const out:MaterialPatch[]=[];
 for(const [key,c] of d.cells){
  const level=thermalStage(c.thermalDepth),signature=[key,c.x,c.y,c.seed,level,c.laserDepth>0?laserLevel(c.laserDepth):0,c.laserDepth>=1,c.laserDepth>=1.75,acidStage(c.acid),freezeStressStage(c.coldDepth),c.hole>.8].join(':');
  const cached=extraPatchCache.get(c);if(cached?.key===signature){out.push(...cached.patches);continue;}const start=out.length;
  const thermal=(radius:number)=>{const r=rng(Math.floor((c.seed+19)*1373197)>>>0),shift=r()*TAU;return radial(c.x,c.y,14,()=>radius*(.86+r()*.28),1,shift);};
  if(level>=2)out.push(patch('thermal:'+key,2,thermal(10.7),'#14151b'));
  if(level>=3)out.push(patch('thermal-board:'+key,3,thermal(7.9)));
  if(level>=4)out.push(patch('thermal-void:'+key,4,thermal(6.5)));
  if(c.laserDepth>0){
   const r=laserRadius(laserLevel(c.laserDepth));
   out.push(patch('laser:'+key,2,radial(c.x,c.y,32,()=>r),'#040405'));
   if(c.laserDepth>=1)out.push(patch('laser-board:'+key,3,radial(c.x,c.y,32,()=>r*.65)));
   if(c.laserDepth>=1.75)out.push(patch('laser-void:'+key,4,radial(c.x,c.y,32,()=>r*.38),'#030405'));
  }
  const acid=acidStage(c.acid);
  const acidShape=(radius:number)=>{const r=rng(Math.floor(c.seed*19331)),shift=r()*TAU;return radial(c.x,c.y,18,()=>radius*(.77+r()*.38),1.12,shift);};
  if(acid>=2)out.push(patch('acid:'+key,2,acidShape(acid>=3?7.6:4.8),'#242f15'));
  if(acid>=3)out.push(patch('acid-board:'+key,3,acidShape(5.9)));
  if(acid>=4)out.push(patch('acid-void:'+key,4,acidShape(3.8),'#070b08'));
  const cold=freezeStressStage(c.coldDepth);
  if(cold>=2)out.push(patch('cold:'+key,2,thermal(9),'#121b27'));
  if(cold>=3)out.push(patch('cold-board:'+key,3,thermal(6.2)));
  if(cold>=4)out.push(patch('cold-void:'+key,4,thermal(3.6),'#030509'));
  if(c.hole>.8)out.push(patch('old-board:'+key,3,radial(c.x,c.y,4,()=>4.1,1,Math.PI/4)));
  extraPatchCache.set(c,{key:signature,patches:out.slice(start)});
 }
 return out;
}
export function penetrationMaterials(state:PenetrationState):MaterialPatch[]{
 const out:MaterialPatch[]=[];
 for(const c of state.cells.values())for(const depth of [2,3,4] as const){
  const radius=c.cores[depth-2];if(!radius)continue;
  const rand=rng(Math.floor(c.seed*4294967295)),shift=rand()*TAU;
  out.push(patch('penetration:'+c.id+':'+depth,depth,radial(c.x,c.y,20,()=>radius*(.83+rand()*.31),.92,shift),depth===2?'#080a10':depth===4?'#030405':undefined));
 }
 return out;
}
function tileKeys(p:MaterialPatch){
 const [x,y,X,Y]=p.bounds,keys:string[]=[];
 for(let a=Math.floor(x/TILE);a<=Math.floor(X/TILE);a++)for(let b=Math.floor(y/TILE);b<=Math.floor(Y/TILE);b++)keys.push(a+':'+b);
 return keys;
}
function contains(p:MaterialPatch,x:number,y:number){
 const [a,b,A,B]=p.bounds;if(x<a||x>A||y<b||y>B)return false;
 let inside=false;
 for(let i=0,j=p.points.length-1;i<p.points.length;j=i++){
  const [u,v]=p.points[i],[U,V]=p.points[j];
  if((v>y)!==(V>y)&&x<(U-u)*(y-v)/(V-v)+u)inside=!inside;
 }
 return inside;
}
export class MaterialField{
 private patches=new Map<string,MaterialPatch>();
 private tiles=new Map<string,Set<MaterialPatch>>();
 readonly dirty=new Set<string>();
 replace(source:string,next:MaterialPatch[]){
  const incoming=new Map(next.map(p=>[source+'/'+p.id,p]));
  for(const [key,old] of this.patches){if(!key.startsWith(source+'/'))continue;const p=incoming.get(key);
   if(p?.signature===old.signature){incoming.delete(key);continue;}
   for(const tile of tileKeys(old)){const set=this.tiles.get(tile);set?.delete(old);if(!set?.size)this.tiles.delete(tile);this.dirty.add(tile);}
   this.patches.delete(key);
  }
  for(const [key,p] of incoming){this.patches.set(key,p);for(const tile of tileKeys(p)){let set=this.tiles.get(tile);if(!set){set=new Set();this.tiles.set(tile,set);}set.add(p);this.dirty.add(tile);}}
 }
 at(x:number,y:number,exclude=''):MaterialDepth{
  let depth:MaterialDepth=0;for(const p of this.tiles.get(Math.floor(x/TILE)+':'+Math.floor(y/TILE))??[]){if((!exclude||!(p.id.startsWith(exclude+':')||p.id.startsWith(exclude+'-')))&&p.depth>depth&&contains(p,x,y))depth=p.depth;if(depth===4)break;}return depth;
 }
 get count(){return this.patches.size;}
 keys(){return this.tiles.keys();}
 inTile(key:string){return this.tiles.get(key)??[];}
}
export function createMaterialSurface(game:HTMLElement,d:Damage,drill:DrillDamage,saw:SawDamage,extra:ExtraState){
 const field=new MaterialField(),progress=new PenetrationState(),layer=document.createElement('canvas');
 layer.id='material-cores';layer.setAttribute('aria-hidden','true');Object.assign(layer.style,{pointerEvents:'none',zIndex:'0'});game.append(layer);
 const pass=new GPUVector(game,layer,60,60);
 const gpu=pass.gl,board=sharedGPUBoard(gpu),damage=new GPUThermalDamage(gpu);let H=0,rev=[-1,-1,-1,-1,-1],thermalRevision=-1;
 let thermalTiles=new Map<string,ThermalCell[]>(),thermalPrevious=new Map<string,{signature:string;tiles:string[]}>();
 layer.dataset.renderer='webgl2';
 function sync(){
  const nextH=game.clientHeight/Math.max(1,game.clientWidth)*390,changed=H!==nextH;H=nextH;
  if(!changed&&rev[0]===d.revision&&rev[1]===drill.revision&&rev[2]===saw.revision&&rev[3]===extra.materialRevision&&rev[4]===progress.revision)return;
  const list=[d.revision,drill.revision,saw.revision,extra.materialRevision,progress.revision],sources=['impact','drill','saw','extra','penetration'];
  const build=[()=>impactMaterials(d,H),()=>drillMaterials(drill,H),()=>sawMaterials(saw,H),()=>extraMaterials(extra),()=>penetrationMaterials(progress)];
  for(let i=0;i<list.length;i++)if(changed||rev[i]!==list[i]){field.replace(sources[i],build[i]());rev[i]=list[i];}
 }
 function syncThermal(){
  if(thermalRevision===extra.thermalRevision)return;
  thermalRevision=extra.thermalRevision;
  const next=new Map<string,{signature:string;tiles:string[]}>(),tiles=new Map<string,ThermalCell[]>();
  for(const [id,c] of extra.cells){
   const stage=thermalStage(c.thermalDepth);if(stage<1)continue;
   const r=THERMAL_SUPPORT,keys:string[]=[];
   for(let x=Math.floor((c.x-r)/TILE);x<=Math.floor((c.x+r)/TILE);x++)for(let y=Math.floor((c.y-r)/TILE);y<=Math.floor((c.y+r)/TILE);y++){
    const k=x+':'+y;keys.push(k);const list=tiles.get(k);if(list)list.push(c);else tiles.set(k,[c]);
   }
   const signature=[c.x,c.y,c.seed,stage].join(':');next.set(id,{signature,tiles:keys});
   const old=thermalPrevious.get(id);
   if(old?.signature!==signature){for(const k of keys)field.dirty.add(k);for(const k of old?.tiles??[])field.dirty.add(k);}
  }
  for(const [id,old] of thermalPrevious)if(!next.has(id))for(const k of old.tiles)field.dirty.add(k);
  for(const list of tiles.values())list.sort((a,b)=>a.y-b.y||a.x-b.x);
  thermalPrevious=next;thermalTiles=tiles;
 }
 function draw(){
  sync();syncThermal();layer.dataset.penetrationStage=String(progress.stage);
  if(!field.count&&!thermalPrevious.size){
   if(layer.width!==1||layer.height!==1){layer.width=1;layer.height=1;}
   // Invalidate the retained texture too: reset followed by damage at the same size must not resurrect old holes.
   if(layer.style.display!=='none'){pass.bindRetained();gpu.clearColor(0,0,0,0);gpu.clear(gpu.COLOR_BUFFER_BIT);pass.finish();}
   field.dirty.clear();layer.style.display='none';pass.setContentVisible(false);layer.dataset.cores='0';layer.dataset.thermalCells='0';return;
  }
  layer.style.display='block';pass.setContentVisible(true);const {width:w,height:h}=renderSize(game.clientWidth,game.clientHeight,'detail'),s=w/390;
  if(w<1||h<1)return;
  if(layer.width!==w||layer.height!==h){
   layer.width=w;layer.height=h;for(const key of field.keys())field.dirty.add(key);for(const key of thermalTiles.keys())field.dirty.add(key);
  }
  layer.dataset.cores=String(field.count);layer.dataset.thermalCells=String(thermalPrevious.size);
  if(!field.dirty.size)return;
  // Cache one stationary board texture and repaint only dirty tiles; the
  // shared opaque cores are composited after the thermal fracture/rim passes.
  const framebuffer=pass.bindRetained(true);
  const texture=board.getTexture(w,h,s);
  gpu.bindFramebuffer(gpu.FRAMEBUFFER,framebuffer);
  gpu.viewport(0,0,w,h);gpu.clearColor(0,0,0,0);gpu.colorMask(true,true,true,true);
  gpu.disable(gpu.DEPTH_TEST);gpu.disable(gpu.STENCIL_TEST);gpu.disable(gpu.CULL_FACE);
  gpu.enable(gpu.SCISSOR_TEST);
  try{
   const start=performance.now();let jobs=0;
   while(field.dirty.size&&jobs<2&&(jobs===0||performance.now()-start<3)){
    const region=takeDamageRegion(field.dirty,TILE,390,h/s);if(!region)break;jobs++;
    const {x,y,w:rw,h:rh,keys}=region;
    const l=Math.max(0,Math.round(x*s)),r=Math.min(w,Math.round((x+rw)*s)),top=Math.max(0,Math.round(y*s)),bottom=Math.min(h,Math.round((y+rh)*s));
    if(r<=l||bottom<=top)continue;
    pass.markDirtyPixels(l,top,r,bottom);gpu.scissor(l,h-bottom,r-l,bottom-top);gpu.clear(gpu.COLOR_BUFFER_BIT);
    const cells=new Set<ThermalCell>(),patches=new Set<MaterialPatch>();
    for(const key of keys){for(const cell of thermalTiles.get(key)??[])cells.add(cell);for(const patch of field.inTile(key))patches.add(patch);}
    damage.draw([...cells].sort((a,b)=>a.y-b.y||a.x-b.x),390,h/s,texture);
    // Keep original insertion order in each tile when painting equal-depth patches.
    damage.drawMaterials(patches);
   }
  }finally{gpu.disable(gpu.SCISSOR_TEST);pass.finish();}
  layer.dataset.pendingTiles=String(field.dirty.size);
 }
 return {sync,draw,progress,get pending(){return field.dirty.size>0;},hit:(x:number,y:number,tool:PenetrationTool)=>progress.hit(x*390,y*H,tool,field.at(x*390,y*H)),at:(x:number,y:number,exclude='')=>field.at(x*390,y*H,exclude),atLogical:(x:number,y:number)=>field.at(x,y)};
}
