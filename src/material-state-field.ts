// Current-state candidate. Compared against live gameplay in test runs only.
// Each channel is empty, proven full, or the exact current union in one tile.
// No event list, fan pieces, raster sampling or arbitrary history eviction.
import type {MultiPolygon,Polygon,Pair} from 'polygon-clipping';
import clipping from './clip.ts';
import {cutFor,exposure,layersAt} from './physical-layers.ts';
import type {MaterialPatch} from './material-surface.ts';

export type StateClipper=typeof clipping;
type Region=true|MultiPolygon|undefined;
type Tile={channels:Region[]};
const bits=[1,2,4,8,16,32,64,128];
function rect(x:number,y:number,X:number,Y:number):Polygon{return [[[x,y],[X,y],[X,Y],[x,Y],[x,y]]];}
// A necessary condition for full coverage: the actual output reaches all
// four tile edges. A conservative positive gap only proves NOT full;
// no tolerance is used to declare full, and no vertices are modified.
function canCoverBox(g:MultiPolygon,box:Polygon){
 const [x,y]=box[0][0],[X,Y]=box[0][2];
 let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
 for(const p of g)for(const ring of p)for(const [a,c] of ring){
  l=Math.min(l,a);t=Math.min(t,c);r=Math.max(r,a);b=Math.max(b,c);
 }
 const guard=Math.max(1e-7,Math.max(Math.abs(x),Math.abs(y),Math.abs(X),Math.abs(Y))*Number.EPSILON*64);
 return !(l>x+guard||t>y+guard||r<X-guard||b<Y-guard);
}
function inside(ring:Pair[],x:number,y:number){
 let hit=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [a,b]=ring[i],[c,d]=ring[j];
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
 }
 return hit;
}
function has(r:Region,x:number,y:number){return r===true||!!r?.some(p=>inside(p[0],x,y)&&!p.slice(1).some(h=>inside(h,x,y)));}
function area(g:MultiPolygon){
 return g.reduce((sum,p)=>sum+p.reduce((s,r,i)=>{
  let n=0;for(let j=1;j<r.length;j++)n+=r[j-1][0]*r[j][1]-r[j][0]*r[j-1][1];
  return s+(i?-1:1)*Math.abs(n)*.5;
 },0),0);
}
export class MaterialStateField{
 readonly width:number;readonly height:number;readonly size:number;
 private readonly clipper:StateClipper;
 private readonly compact:boolean;
 private cols:number;private rows:number;
 private tiles=new Map<number,Tile>();
 private dirty=new Set<number>();
 readonly stats={stamps:0,tileVisits:0,clipCalls:0,fullSkips:0,noChange:0,changedTiles:0,coverageProofSkips:0};
 constructor(width:number,height:number,size=16,clipper:StateClipper=clipping,compact=false){
  this.clipper=clipper;this.compact=compact;
  if(![width,height,size].every(v=>Number.isFinite(v)&&v>0))throw Error('invalid state field dimensions');
  this.width=width;this.height=height;this.size=size;
  this.cols=Math.ceil(width/size);this.rows=Math.ceil(height/size);
  if(!Number.isSafeInteger(this.cols*this.rows))throw Error('too many tiles');
 }
 private bounds(i:number){const x=i%this.cols*this.size,y=Math.floor(i/this.cols)*this.size;return [x,y,Math.min(this.width,x+this.size),Math.min(this.height,y+this.size)] as const;}
 // Apply accepted irreversible geometry. Replacement and resize use the
 // revision adapter. Exclusions and cosmetic ordering remain external.
 // Stage each stamp atomically; an error cannot leave half a cut committed.
 // An update either publishes a complete revision or leaves the previous
 // one readable. Changed tiles use fresh channel arrays and immutable unions.
 revise(active:Set<MaterialPatch>,previous:Set<MaterialPatch>){
  const invalid=new Set<number>();
  for(const p of previous)if(!active.has(p)){
   const [x,y,X,Y]=p.bounds;
   for(let b=Math.max(0,Math.floor(y/this.size));b<=Math.min(this.rows-1,Math.floor(Y/this.size));b++)
    for(let a=Math.max(0,Math.floor(x/this.size));a<=Math.min(this.cols-1,Math.floor(X/this.size));a++)
     invalid.add(b*this.cols+a);
  }
  const next=new MaterialStateField(this.width,this.height,this.size,this.clipper,this.compact);
  next.tiles=new Map(this.tiles);
  for(const k of invalid)next.tiles.delete(k);
  for(const p of active){
   if(!previous.has(p))next.stamp(p);
   else if(invalid.size)next.stamp(p,invalid);
  }
  this.tiles=next.tiles;
  for(const k of invalid)this.dirty.add(k);
  for(const k of next.dirty)this.dirty.add(k);
  for(const key of Object.keys(this.stats) as (keyof typeof this.stats)[])this.stats[key]+=next.stats[key];
  return invalid.size;
 }
 stamp(p:MaterialPatch,only?:ReadonlySet<number>){
  if(p.points.length<3||p.points.some(q=>!q.every(Number.isFinite)))throw Error('invalid cut');
  const cut=cutFor(p),mask=cut.removed|(cut.damaged<<4),affected=bits.map((bit,i)=>mask&bit?i:-1).filter(i=>i>=0);
  let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;
  for(const [a,b] of p.points){x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b);}
  if(X<=0||Y<=0||x>=this.width||y>=this.height||X<=x||Y<=y)return 0;
  this.stats.stamps++;
  const poly:Polygon=[[...p.points,p.points[0]]],pending=new Map<number,Tile>();
  const clip=(kind:keyof StateClipper,a:Polygon|MultiPolygon,b:Polygon|MultiPolygon)=>{this.stats.clipCalls++;return this.clipper[kind](a,b);};
  const fullCoverage=(box:Polygon,g:MultiPolygon)=>{
   if(this.compact&&!canCoverBox(g,box)){this.stats.coverageProofSkips++;return false;}
   return !clip('difference',box,g).length;
  };
  for(let b=Math.max(0,Math.floor(y/this.size));b<=Math.min(this.rows-1,Math.floor(Y/this.size));b++)
   for(let a=Math.max(0,Math.floor(x/this.size));a<=Math.min(this.cols-1,Math.floor(X/this.size));a++){
    const k=b*this.cols+a;
    if(only&&!only.has(k))continue;
    this.stats.tileVisits++;
    const prev=this.tiles.get(k);
    if(this.compact&&prev&&affected.every(i=>prev.channels[i]===true)){this.stats.fullSkips++;continue;}
    const channels=prev?.channels.slice()??Array<Region>(8).fill(undefined);
    // Damage flags under absent sheets are retained for raw mask parity.
    if(affected.every(i=>channels[i]===true)){this.stats.fullSkips++;continue;}
    const box=rect(...this.bounds(k)),local=clip('intersection',box,poly);
    if(!local.length)continue;
    // Determine fullness by exact difference, never by area or sample count.
    const full=fullCoverage(box,local);
    let changed=false;
    const merged=new Map<Region,Region>();
    for(const i of affected){
     const old=channels[i];if(old===true)continue;
     let next:Region;
     if(merged.has(old))next=merged.get(old);
     else{
      if(full)next=true;
      else if(!old)next=local;
      else if(!clip('difference',local,old).length)next=old;
      else{
       const union=clip('union',old,local);
       next=fullCoverage(box,union)?true:union;
      }
      merged.set(old,next);
     }
     if(next!==old){channels[i]=next;changed=true;}
    }
    if(changed)pending.set(k,{channels});else this.stats.noChange++;
   }
  for(const [k,tile] of pending){this.tiles.set(k,tile);this.dirty.add(k);}
  this.stats.changedTiles+=pending.size;
  return pending.size;
 }
 sample(x:number,y:number){
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=this.width||y>=this.height)return 0;
  const t=this.tiles.get(Math.floor(y/this.size)*this.cols+Math.floor(x/this.size));
  if(!t)return 0;
  let mask=0;for(let i=0;i<8;i++)if(has(t.channels[i],x,y))mask|=bits[i];
  return mask;
 }
 at(x:number,y:number){return exposure(this.sample(x,y)&15);}
 layers(x:number,y:number){const mask=this.sample(x,y);return layersAt(mask&15,mask>>4);}
 removedArea(sheet:number){
  if(!Number.isInteger(sheet)||sheet<0||sheet>3)throw Error('invalid sheet');
  let sum=0;for(const [k,tile] of this.tiles){const r=tile.channels[sheet];if(r===true){const [x,y,X,Y]=this.bounds(k);sum+=(X-x)*(Y-y);}else if(r)sum+=area(r);}
  return sum;
 }
 // Front-contact invariant: board absent implies all upper sheets absent.
 get throughArea(){return this.removedArea(3);}
 takeDirty(){const result=[...this.dirty];this.dirty.clear();return result;}
 reset(){for(const k of this.tiles.keys())this.dirty.add(k);this.tiles.clear();}
 snapshot(){
  let fullChannels=0,boundaryChannels=0,vertices=0;
  const unique=new Set<MultiPolygon>();
  for(const tile of this.tiles.values())for(const r of tile.channels){
   if(r===true)fullChannels++;
   else if(r){boundaryChannels++;unique.add(r);}
  }
  for(const g of unique)for(const p of g)for(const r of p)vertices+=r.length;
  return {tiles:this.tiles.size,capacity:this.cols*this.rows,fullChannels,boundaryChannels,vertices,dirty:this.dirty.size,...this.stats};
 }
}
