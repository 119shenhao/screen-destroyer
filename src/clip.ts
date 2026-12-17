import operations from 'polygon-clipping';
import {materialProfiler as mp} from './material-profiler.ts';
import type {MultiPolygon,Polygon,Pair} from 'polygon-clipping';
import C from 'clipper-lib';

type Geo=Polygon|MultiPolygon;
type Kind='union'|'intersection'|'difference';
const multi=(g:Geo):MultiPolygon=>(typeof g[0]?.[0]?.[0]==='number'?[g]:g) as MultiPolygon;
function transpose(g:Geo):MultiPolygon{
 return multi(g).map(poly=>poly.map(ring=>ring.map(([x,y]):Pair=>[y,x]).reverse()));
}
export const clipStats={retries:0,fallbacks:0};
type ClipTrace=(phase:'begin'|'end',kind:Kind|undefined,first:Geo,rest:Geo[],elapsed:number)=>void;
let trace:ClipTrace|undefined;
// Used only by explicitly started DEV stress sessions. Never retain operands.
export function setClipTrace(observer?:ClipTrace){trace=observer;}

// polygon-clipping consumes a segment by clearing rings. A stale sweep
// reference can subsequently reach Segment.afterState (Safari / V8).
// Limit recovery to the geometry operation itself, never the game loop.
const consumedRing=(e:unknown)=>e instanceof TypeError&&
 /this\.rings\.length|this\.rings is null|Cannot read properties of null \(reading ['"]length['"]\)/i.test(e.message);
const sweepFailure=(e:unknown)=>e instanceof Error&&
 /SweepEvent|SweepLine|complete output ring|infinite loop|stack size|too much recursion/i.test(e.message);

// Independent integer scanbeam after a consumed segment or two failed sweeps.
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
  const observer=trace,start=observer?performance.now():0;
  if(observer)try{observer('begin',kind,first,rest,0);}catch{/* diagnostics must not alter clipping */}
  try{
  try{return mp.run('clip-first',()=>op(first,...rest),()=> (kind??'custom')+' args '+(1+rest.length));}
  catch(error){
   if(kind&&consumedRing(error)){
    clipStats.fallbacks++;
    return mp.run('clip-fallback',()=>recover(kind,first,rest),()=>kind+' args '+(1+rest.length));
   }
   if(!sweepFailure(error))throw error;
   clipStats.retries++;
   try{return mp.run('clip-retry',()=>transpose(op(transpose(first),...rest.map(transpose))),()=> (kind??'custom')+' args '+(1+rest.length));}
   catch(second){
    if(!kind||(!sweepFailure(second)&&!consumedRing(second)))throw second;
    clipStats.fallbacks++;
    return mp.run('clip-fallback',()=>recover(kind,first,rest),()=>kind+' args '+(1+rest.length));
   }
  }
  }finally{if(observer)try{observer('end',kind,first,rest,performance.now()-start);}catch{/* diagnostic only */}}
 };
}
export default {
 union:resilient(operations.union,'union'),
 difference:resilient(operations.difference,'difference'),
 intersection:resilient(operations.intersection,'intersection')
};
