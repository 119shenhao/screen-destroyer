// Experimental clipping kernel, never imported by the production game.
// Node sweep budgets are configured before polygon-clipping is imported.
// Integer coordinates are not mathematically exact for arbitrary floating geometry.
import float from 'polygon-clipping';
import type {MultiPolygon,Polygon,Pair} from 'polygon-clipping';
import C from 'clipper-lib';
import type {StateClipper} from './material-state-field.ts';
type Geo=Polygon|MultiPolygon;
type Kind='union'|'difference'|'intersection'|'xor';
const multi=(g:Geo):MultiPolygon=>(typeof g[0]?.[0]?.[0]==='number'?[g]:g) as MultiPolygon;
const signedArea=(r:Pair[])=>{
 if(r.length<3)return 0;
 const [x,y]=r[0];let a=0;
 for(let i=1;i<r.length;i++)a+=(r[i-1][0]-x)*(r[i][1]-y)-(r[i][0]-x)*(r[i-1][1]-y);
 return a/2;
};
export const kernelStats={integerCalls:0,floatCalls:0,recoveries:0,collapsedRings:0,budgetFailures:0};
export function integerClip(kind:Kind,first:Geo,rest:Geo[],scale=1e8,local=true):MultiPolygon{
 kernelStats.integerCalls++;
 if(kind==='intersection'&&rest.length>1)return rest.reduce<MultiPolygon>((a,b)=>a.length?integerClip(kind,a,[b],scale,local):[],multi(first));
 if(kind==='intersection'&&(!multi(first).length||rest.some(g=>!multi(g).length)))return [];
 if(kind==='difference'&&!multi(first).length)return [];
 const [ox,oy]=local?(multi(first)[0]?.[0]?.[0]??[0,0]):[0,0];
 const engine=new C.Clipper();engine.StrictlySimple=true;
 let paths=0;
 const add=(g:Geo,role:C.PolyType)=>{
  for(const poly of multi(g))poly.forEach((r,i)=>{
   const p=r.map(([x,y])=>({X:Math.round((x-ox)*scale),Y:Math.round((y-oy)*scale)}));
   if(p.some(v=>!Number.isSafeInteger(v.X)||!Number.isSafeInteger(v.Y)||Math.abs(v.X)>4.5e15||Math.abs(v.Y)>4.5e15))throw Error('integer coordinate range');
   if(C.Clipper.Orientation(p)!==(i===0))p.reverse();
   if(engine.AddPath(p,role,true))paths++;
   else if(signedArea(r)!==0){kernelStats.collapsedRings++;throw Error('nonzero ring collapsed during integer conversion');}
  });
 };
 add(first,C.PolyType.ptSubject);
 for(const g of rest)add(g,kind==='union'?C.PolyType.ptSubject:C.PolyType.ptClip);
 if(!paths)return [];
 const tree=new C.PolyTree(),fill=C.PolyFillType.pftNonZero;
 const op={union:C.ClipType.ctUnion,difference:C.ClipType.ctDifference,intersection:C.ClipType.ctIntersection,xor:C.ClipType.ctXor}[kind];
 if(!engine.Execute(op,tree,fill,fill))throw Error('integer scanbeam failed');
 const ring=(p:C.PolyNode):Pair[]=>{
  const q=p.Contour().map(({X,Y}):Pair=>[X/scale+ox,Y/scale+oy]);q.push(q[0]);return q;
 };
 const result:MultiPolygon=[];
 for(let p=tree.GetFirst();p;p=p.GetNext())if(!p.IsHole())result.push([ring(p),...p.Childs().map(ring)]);
 return result;
}
const recognized=(e:unknown)=>e instanceof Error&&/SweepEvent|SweepLine|complete output ring|infinite loop|stack size|too much recursion|this\.rings\.length|this\.rings is null|Cannot read properties of null \(reading ['"]length['"]\)/i.test(e.message);
export function experimentalClipper(mode:'integer8'|'integer10'|'hybrid',backend:StateClipper=float):StateClipper{
 const op=(kind:Exclude<Kind,'xor'>):typeof float.union=>(first,...rest)=>{
  if(mode!=='hybrid')return integerClip(kind,first,rest,mode==='integer8'?1e8:1e10,true);
  kernelStats.floatCalls++;
  try{return backend[kind](first,...rest);}
  catch(e){
   if(!recognized(e))throw e;
   kernelStats.recoveries++;
   if(e instanceof Error&&/infinite loop/i.test(e.message))kernelStats.budgetFailures++;
   // One bounded float attempt only. No coordinate-axis retry.
   // Use the same global 1e8 grid as the existing recovery path.
   return integerClip(kind,first,rest,1e8,false);
  }
 };
 return {union:op('union'),difference:op('difference'),intersection:op('intersection')};
}
