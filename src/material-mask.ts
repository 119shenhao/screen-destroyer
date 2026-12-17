import clipping from './clip.ts';
import {materialProfiler as mp} from './material-profiler.ts';
import type {MultiPolygon,Polygon,Pair} from 'polygon-clipping';
import type {MaterialField,MaterialPatch} from './material-surface.ts';

// Keep the original, unsplit intersection for later hits. Scanline pieces
// are a rendering detail and their shared internal edges must not be fed
// back into the sweep as hundreds of independent overlapping contours.
const originals=new WeakMap<Pair[],Polygon>();
const exact=new WeakMap<MaterialPatch,number[]>();
const closed=new WeakMap<Pair[],Polygon>();
function contour(points:Pair[]):Polygon{
 let poly=closed.get(points);
 if(!poly){poly=[[...points,points[0]]];closed.set(points,poly);}
 return poly;
}

// A strict containment proof for a simple shell. Any boundary contact or
// ambiguous orientation must use the existing numerical clipping engine.
// Holes are deliberately excluded from this shortcut.
function strictlyCovers(poly:Polygon,cut:Pair[],bounds:number[]){
 if(poly.length!==1)return false;
 const ring=poly[0],eps=1e-9;
 let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;
 for(const [a,b] of ring){x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b);}
 if(x>=bounds[0]-eps||y>=bounds[1]-eps||X<=bounds[2]+eps||Y<=bounds[3]+eps)return false;
 const separated=(a:Pair,b:Pair,p:Pair,q:Pair)=>{
  if(Math.max(a[0],b[0])+eps<Math.min(p[0],q[0])||Math.max(p[0],q[0])+eps<Math.min(a[0],b[0])||
     Math.max(a[1],b[1])+eps<Math.min(p[1],q[1])||Math.max(p[1],q[1])+eps<Math.min(a[1],b[1]))return true;
  const u=side(a,b,p),v=side(a,b,q),r=side(p,q,a),s=side(p,q,b);
  return (u>eps&&v>eps)||(u<-eps&&v<-eps)||(r>eps&&s>eps)||(r<-eps&&s<-eps);
 };
 // Both contours are simple material shells; disjoint boundaries plus one
 // interior point establish containment without sampling interior pixels.
 for(let i=0;i<cut.length;i++)for(let j=1;j<ring.length;j++)
  if(!separated(cut[i],cut[(i+1)%cut.length],ring[j-1],ring[j]))return false;
 const [a,b]=cut[0];let inside=false;
 for(let j=1;j<ring.length;j++){
  const [u,v]=ring[j-1],[U,V]=ring[j];
  if((v>b)!==(V>b)&&a<(U-u)*(b-v)/(V-v)+u)inside=!inside;
 }
 return inside;
}

// Distributivity: cut intersect union(history) equals union of the
// individual local intersections. Never feed unrelated historical edges
// into a single large sweep. A balanced merge keeps intermediate shapes
// local; all operations use the existing resilient floating-point engine.
function localIntersection(cut:Polygon,mask:Polygon[]):MultiPolygon{
 let parts:MultiPolygon[]=mask.map(poly=>clipping.intersection(cut,poly)).filter(p=>p.length>0);
 while(parts.length>1){
  const next:MultiPolygon[]=[];
  for(let i=0;i<parts.length;i+=2)next.push(i+1<parts.length?clipping.union(parts[i],parts[i+1]):parts[i]);
  parts=next;
 }
 return parts[0]??[];
}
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
   if(!original)mask.push(contour(p.points));
   else if(!seen.has(original)){seen.add(original);mask.push(original);}
  }
 },()=> 'match '+candidates.size+' unique '+mask.length);
 const outline=contour(cut.points);
 const vertices=mask.reduce((n,p)=>n+p.reduce((m,r)=>m+r.length,0),0);
 const parts=mp.run('exposed-clip',()=>{
  if(mask.some(p=>strictlyCovers(p,cut.points,[x,y,X,Y])))
   return mp.run('clip-covered',()=>[outline]);
  if(mask.length>=8||vertices>=240){
   // Retain the original whole-mask operation as error recovery. No
   // discarded material, approximate raster, or arbitrary vertex cap.
   try{return mp.run('clip-local',()=>localIntersection(outline,mask),()=> 'poly '+mask.length+' verts '+vertices);}
   catch{return clipping.intersection(outline,mask);}
  }
  return clipping.intersection(outline,mask);
 },()=> 'd'+cut.depth+' poly '+mask.length+' verts '+vertices);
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
