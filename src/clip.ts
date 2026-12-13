import operations from 'polygon-clipping';
import type {MultiPolygon,Polygon,Pair} from 'polygon-clipping';
import C from 'clipper-lib';

type Geo=Polygon|MultiPolygon;
type Kind='union'|'intersection'|'difference';
const multi=(g:Geo):MultiPolygon=>(typeof g[0]?.[0]?.[0]==='number'?[g]:g) as MultiPolygon;
function transpose(g:Geo):MultiPolygon{
 return multi(g).map(poly=>poly.map(ring=>ring.map(([x,y]):Pair=>[y,x]).reverse()));
}
export const clipStats={retries:0,fallbacks:0};
const sweepFailure=(e:unknown)=>e instanceof Error&&
 /SweepEvent|SweepLine|complete output ring|infinite loop|stack size|too much recursion/i.test(e.message);

// Independent integer scanbeam only after BOTH floating point sweeps failed.
// Preserve hole winding, islands, and nonzero union of overlapping shells.
function recover(kind:Kind,first:Geo,rest:Geo[]):MultiPolygon{
 const scale=1e8;
 const engine=new C.Clipper();engine.StrictlySimple=true;
 const add=(g:Geo,role:C.PolyType)=>{
  for(const poly of multi(g))poly.forEach((ring,i)=>{
   const path=ring.map(([x,y])=>({X:Math.round(x*scale),Y:Math.round(y*scale)}));
   if(C.Clipper.Orientation(path)!==(i===0))path.reverse();
   engine.AddPath(path,role,true);
  });
 };
 if(kind==='intersection'&&rest.length>1){
  return rest.reduce<MultiPolygon>((a,b)=>a.length?recover(kind,a,[b]):[],multi(first));
 }
 add(first,C.PolyType.ptSubject);
 for(const g of rest)add(g,kind==='union'?C.PolyType.ptSubject:C.PolyType.ptClip);
 const tree=new C.PolyTree(),fill=C.PolyFillType.pftNonZero;
 const op={intersection:C.ClipType.ctIntersection,difference:C.ClipType.ctDifference,union:C.ClipType.ctUnion}[kind];
 if(!engine.Execute(op,tree,fill,fill))throw Error('Geometry recovery failed');
 const ring=(p:C.PolyNode)=>{
  const points=p.Contour().map(({X,Y}):Pair=>[X/scale,Y/scale]);
  points.push(points[0]);return points;
 };
 const result:MultiPolygon=[];
 for(let p=tree.GetFirst();p;p=p.GetNext())if(!p.IsHole())result.push([ring(p),...p.Childs().map(ring)]);
 return result;
}
export function resilient(op:typeof operations.union,kind?:Kind):typeof operations.union{
 return (first,...rest)=>{
  try{return op(first,...rest);}
  catch(error){
   if(!sweepFailure(error))throw error;
   clipStats.retries++;
   try{return transpose(op(transpose(first),...rest.map(transpose)));}
   catch(second){
    if(!kind||!sweepFailure(second))throw second;
    clipStats.fallbacks++;
    return recover(kind,first,rest);
   }
  }
 };
}
export default {
 union:resilient(operations.union,'union'),
 difference:resilient(operations.difference,'difference'),
 intersection:resilient(operations.intersection,'intersection')
};
