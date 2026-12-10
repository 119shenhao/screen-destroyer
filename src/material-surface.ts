// Shared irreversible material cores, independent of weapon draw order.
// Coordinates are 390-wide logical pixels; depths: 2 LCD, 3 board, 4 void.
import {blotRadius,BLOT_Y_SCALE} from './blot.ts';
import {laserLevel,laserRadius} from './laser-scars.ts';
import {thermalStage} from './thermal-damage.ts';
import {acidStage} from './acid-effects.ts';
import {makeBoard} from './board.ts';
import {renderSize} from './resolution.ts';
import {damageRegions} from './engine-native/dirty-regions.ts';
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
const extraPatchCache=new WeakMap<object,{sig:string;patches:MaterialPatch[]}>();
export function extraMaterials(d:ExtraState):MaterialPatch[]{
 const out:MaterialPatch[]=[];
 for(const [key,c] of d.cells){
  const level=thermalStage(c.thermalDepth),signature=[level,laserLevel(c.laserDepth),c.laserDepth>=1,c.laserDepth>=1.75,acidStage(c.acid),freezeStressStage(c.coldDepth),c.hole>.8].join(':');
  const old=extraPatchCache.get(c);if(old?.sig===signature){out.push(...old.patches);continue;}const start=out.length;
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
  extraPatchCache.set(c,{sig:signature,patches:out.slice(start)});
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
 const ctx=layer.getContext('2d')!;let H=0,rev=[-1,-1,-1,-1,-1],board:HTMLCanvasElement|undefined;
 function sync(){
  const nextH=game.clientHeight/Math.max(1,game.clientWidth)*390,changed=H!==nextH;H=nextH;
  const list=[d.revision,drill.revision,saw.revision,extra.materialRevision,progress.revision],sources=['impact','drill','saw','extra','penetration'];
  const build=[()=>impactMaterials(d,H),()=>drillMaterials(drill,H),()=>sawMaterials(saw,H),()=>extraMaterials(extra),()=>penetrationMaterials(progress)];
  for(let i=0;i<list.length;i++)if(changed||rev[i]!==list[i]){field.replace(sources[i],build[i]());rev[i]=list[i];}
 }
 function draw(){
  sync();layer.dataset.penetrationStage=String(progress.stage);if(!field.count){if(layer.width!==1||layer.height!==1){layer.width=1;layer.height=1;}field.dirty.clear();layer.style.display='none';layer.dataset.cores='0';board=undefined;return;}layer.style.display='block';const {width:w,height:h}=renderSize(game.clientWidth,game.clientHeight,'detail'),s=w/390;
  if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h;board=undefined;for(const key of field.keys())field.dirty.add(key);}
  if(!field.dirty.size){layer.dataset.cores=String(field.count);return;}
  ctx.setTransform(s,0,0,s,0,0);
  for(const area of damageRegions(field.dirty,TILE,390,H)){
   const {x,y,w:rw,h:rh}=area;ctx.save();ctx.beginPath();ctx.rect(x,y,rw,rh);ctx.clip();ctx.clearRect(x,y,rw,rh);
   const unique=new Set<MaterialPatch>();for(let a=Math.floor(x/TILE);a<Math.ceil((x+rw)/TILE);a++)for(let b=Math.floor(y/TILE);b<Math.ceil((y+rh)/TILE);b++)for(const p of field.inTile(a+':'+b))unique.add(p);
   const patches=[...unique];
   for(const depth of [2,3,4] as const){
    const group=patches.filter(p=>p.depth===depth);if(!group.length)continue;
    const colors=new Map<string,MaterialPatch[]>();
    for(const p of group){const color=p.color??(depth===3?'board':depth===4?'#030405':'#020305');const list=colors.get(color);if(list)list.push(p);else colors.set(color,[p]);}
    for(const [color,items] of [...colors].sort(([a],[b])=>a==='board'?-1:b==='board'?1:a.localeCompare(b))){
     ctx.beginPath();for(const p of items){ctx.moveTo(...p.points[0]);for(let i=1;i<p.points.length;i++)ctx.lineTo(...p.points[i]);ctx.closePath();}
     if(color==='board'){ctx.save();ctx.clip();board??=makeBoard(w,h,s);ctx.drawImage(board,0,0,390,h/s);ctx.restore();}
     else{ctx.fillStyle=color;ctx.fill();}
    }
   }
   ctx.restore();
  }
  field.dirty.clear();layer.dataset.cores=String(field.count);layer.dataset.penetrationStage=String(progress.stage);
 }
 return {sync,draw,progress,hit:(x:number,y:number,tool:PenetrationTool)=>progress.hit(x*390,y*H,tool,field.at(x*390,y*H)),at:(x:number,y:number,exclude='')=>field.at(x*390,y*H,exclude),atLogical:(x:number,y:number)=>field.at(x,y)};
}
