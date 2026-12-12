import clipping from 'polygon-clipping';
import type {Polygon,Pair} from 'polygon-clipping';
import type {MaterialField,MaterialPatch} from './material-surface.ts';

// A deeper hit on an existing opening can remove only exposed material.
// Freeze this intersection at contact time: a future enlargement of the
// parent opening must not enlarge the old hit. Only query overlapping tiles.
export function exposedParts(field:MaterialField,cut:MaterialPatch,keys:string[]):Pair[][]{
 const [x,y,X,Y]=cut.bounds;
 const candidates=new Set<MaterialPatch>();
 for(const key of keys)for(const p of field.inTile(key)){
  const [a,b,A,B]=p.bounds;
  if(p.depth>=cut.depth-1&&!p.clearLCD&&a<X&&A>x&&b<Y&&B>y)candidates.add(p);
 }
 if(!candidates.size)return [];
 const mask:Polygon[]=[];
 for(const p of candidates)mask.push([[...p.points,p.points[0]]]);
 const parts=clipping.intersection([[...cut.points,cut.points[0]]],mask);
 return parts.flatMap(fanPieces);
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
