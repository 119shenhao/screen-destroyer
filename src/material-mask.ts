import clipping from './clip.ts';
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
 for(const key of keys)for(const p of field.inTile(key)){
  const [a,b,A,B]=extent(p);
  if(p.depth>=cut.depth-1&&!p.clearLCD&&a<X&&A>x&&b<Y&&B>y)candidates.add(p);
 }
 if(!candidates.size)return [];
 const mask:Polygon[]=[];
 const seen=new Set<Polygon>();
 for(const p of candidates){
  const original=originals.get(p.points);
  if(!original)mask.push([[...p.points,p.points[0]]]);
  else if(!seen.has(original)){seen.add(original);mask.push(original);}
 }
 const parts=clipping.intersection([[...cut.points,cut.points[0]]],mask);
 return parts.flatMap(poly=>{
  const pieces=fanPieces(poly);
  for(const piece of pieces)originals.set(piece,poly);
  return pieces;
 });
}

// Polygon intersection may leave a concavity, an island or disconnected
// pieces. Split only non-star-shaped results into exact scanline trapezoids so
// WebGL triangle fans and point/area queries share the same silhouette.
function fanPieces(poly:Polygon):Pair[][]{
 const ring=poly[0].slice(0,-1);
 // NativeShapes uses the mean of the vertices as its fan origin.
 const cx=ring.reduce((s,p)=>s+p[0],0)/ring.length;
 const cy=ring.reduce((s,p)=>s+p[1],0)/ring.length;
 if(poly.length===1&&ring.every(([x,y],i)=>{
  const [u,v]=ring[(i+1)%ring.length];
  return (u-x)*(cy-y)>=(v-y)*(cx-x);
 }))return [ring];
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
