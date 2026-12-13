import operations from 'polygon-clipping';
import type {MultiPolygon,Polygon,Pair} from 'polygon-clipping';

function transpose(g:Polygon|MultiPolygon):MultiPolygon{
 const polygons=(typeof g[0]?.[0]?.[0]==='number'?[g]:g) as MultiPolygon;
 return polygons.map(poly=>poly.map(ring=>ring.map(([x,y]):Pair=>[y,x]).reverse()));
}

// A different sweep order avoids ambiguous near-coincident events without
// snapping coordinates, removing contours or changing the clipping operation.
export function resilient(op:typeof operations.union):typeof operations.union{
 return (first,...rest)=>{
  try{return op(first,...rest);}
  catch(error){
   if(!(error instanceof Error&&error.message.includes('SweepEvent')))throw error;
   return transpose(op(transpose(first),...rest.map(transpose)));
  }
 };
}
export default {
 union:resilient(operations.union),
 difference:resilient(operations.difference),
 intersection:resilient(operations.intersection)
};
