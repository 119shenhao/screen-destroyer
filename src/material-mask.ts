import clipping from './clip.ts';
import {materialProfiler as mp} from './material-profiler.ts';
import type {Polygon,Pair} from 'polygon-clipping';
import type {MaterialField,MaterialPatch} from './material-surface.ts';

// Keep the original, unsplit intersection for later hits. Scanline pieces
// are a rendering detail and their shared internal edges must not be fed
// back into the sweep as hundreds of independent overlapping contours.
const originals=new WeakMap<Pair[],Polygon>();
const exact=new WeakMap<MaterialPatch,number[]>();
function extent(p:MaterialPatch){
 let bounds=exact.get(p);
 if(!bounds){
  let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;
  for(const [a,b] of p.points){x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b);}
  bounds=[x,y,X,Y];exact.set(p,bounds);
 }
 return bounds;
}

// A deeper hit on an existing opening can remove only exposed material.
// Freeze this intersection at contact time: a future enlargement of the
// parent opening must not enlarge the old hit. Only query overlapping tiles.
export function exposedParts(field:MaterialField,cut:MaterialPatch,keys:string[]):Pair[][]{
 const [x,y,X,Y]=extent(cut);
 const candidates=new Set<MaterialPatch>();
 let visits=0;
 mp.run('candidates',()=>{
  for(const key of keys)for(const p of field.inTile(key)){
   if(mp.enabled)visits++;
   const [a,b,A,B]=extent(p);
   if(p.depth>=cut.depth-1&&!p.clearLCD&&a<X&&A>x&&b<Y&&B>y)candidates.add(p);
  }
 },()=> 'visit '+visits+' match '+candidates.size);
 if(!candidates.size)return [];
 const mask:Polygon[]=[];
 const seen=new Set<Polygon>();
 mp.run('mask',()=>{
  for(const p of candidates){
   const original=originals.get(p.points);
   if(!original)mask.push([[...p.points,p.points[0]]]);
   else if(!seen.has(original)){seen.add(original);mask.push(original);}
  }
 },()=> 'match '+candidates.size+' unique '+mask.length);
 const parts=mp.run('exposed-clip',()=>clipping.intersection([[...cut.points,cut.points[0]]],mask),()=> 'd'+cut.depth+' poly '+mask.length+' verts '+mask.reduce((n,p)=>n+p.reduce((m,r)=>m+r.length,0),0));
 let piecesCount=0;
 return mp.run('split',()=>parts.flatMap(poly=>{
  const pieces=fanPieces(poly);
  if(mp.enabled)piecesCount+=pieces.length;
  for(const piece of pieces)originals.set(piece,poly);
  return pieces;
 }),()=> 'poly '+parts.length+' verts '+parts.reduce((n,p)=>n+p.reduce((m,r)=>m+r.length,0),0)+' pieces '+piecesCount);
}

// Split a simple concavity at an existing diagonal instead of emitting
// a separate strip for every y coordinate. No new contour vertices or
// approximate outlines. Degenerate inputs and islands use the sweep below.
function side(a:Pair,b:Pair,p:Pair){
 return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
}
function diagonal(ring:Pair[],i:number,j:number){
 const a=ring[i],b=ring[j],n=ring.length;
 const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;
 let inside=false;
 for(let k=0;k<n;k++){
  const l=(k+1)%n,p=ring[k],q=ring[l];
  if((p[1]>y)!==(q[1]>y)&&x<p[0]+(y-p[1])*(q[0]-p[0])/(q[1]-p[1]))inside=!inside;
  if(k===i||k===j||l===i||l===j){
   const other=k===i||k===j?q:p;
   if(Math.abs(side(a,b,other))<1e-10)return false;
   continue;
  }
  // Demand strict separation, including vertex-on-diagonal contacts.
  const u=side(a,b,p),v=side(a,b,q);
  if(Math.min(u,v)>1e-10||Math.max(u,v)<-1e-10)continue;
  const r=side(p,q,a),s=side(p,q,b);
  if(Math.min(r,s)<=1e-10&&Math.max(r,s)>=-1e-10)return false;
 }
 return inside;
}
function splitFan(ring:Pair[],depth=0):Pair[][]|undefined{
 const n=ring.length;
 if(n<3)return;
 const center:Pair=[ring.reduce((s,p)=>s+p[0],0)/n,ring.reduce((s,p)=>s+p[1],0)/n];
 if(ring.every((p,i)=>side(p,ring[(i+1)%n],center)>=0))return [ring];
 if(depth>=8||n>96)return;
 const i=ring.findIndex((p,k)=>side(ring[(k+n-1)%n],p,ring[(k+1)%n])<0);
 if(i<0)return;
 // Try balanced splits first. Never fan across a hole or a reflex edge.
 for(let k=0;k<n-3;k++){
  const offset=Math.floor(n/2)+(k%2===0?-k/2:(k+1)/2);
  const j=(i+offset)%n;
  if(!diagonal(ring,i,j))continue;
  const a=Math.min(i,j),b=Math.max(i,j);
  const left=splitFan(ring.slice(a,b+1),depth+1);
  const right=splitFan(ring.slice(b).concat(ring.slice(0,a+1)),depth+1);
  if(left&&right)return left.concat(right);
  return;
 }
}
function fanPieces(poly:Polygon):Pair[][]{
 if(poly.length===1){
  const fans=splitFan(poly[0].slice(0,-1));
  if(fans)return fans;
 }
 const ys=[...new Set(poly.flat().map(p=>p[1]))].sort((a,b)=>a-b);
 const result:Pair[][]=[];
 for(let i=1;i<ys.length;i++){
  const lo=ys[i-1],hi=ys[i],sides:Pair[]=[];
  for(const edge of poly)for(let j=1;j<edge.length;j++){
   const [x,y]=edge[j-1],[X,Y]=edge[j];
   if(Math.min(y,Y)>lo||Math.max(y,Y)<hi)continue;
   const at=(v:number)=>v===y?x:v===Y?X:x+(X-x)*((v-y)/(Y-y));
   sides.push([at(lo),at(hi)]);
  }
  sides.sort((a,b)=>a[0]+a[1]-b[0]-b[1]);
  for(let j=1;j<sides.length;j+=2){
   const [a,b]=sides[j-1],[c,d]=sides[j];
   const points:Pair[]=[[a,lo],[d,hi]];
   if(c!==a)points.splice(1,0,[c,lo]);
   if(b!==d)points.push([b,hi]);
   if(points.length>=3)result.push(points);
  }
 }
 return result;
}
