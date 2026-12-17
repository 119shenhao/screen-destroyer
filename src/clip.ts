// Sole runtime geometry kernel: bounded original-coordinate float + strict integer recovery.
// No switch, coordinate-transpose retry, or unbounded legacy sweep.
import bounded from '../node_modules/polygon-clipping/dist/sd-bounded-compact.mjs';
import type {MultiPolygon,Polygon} from 'polygon-clipping';
import {materialProfiler as mp} from './material-profiler.ts';
import {integerClip} from './integer-clip.ts';
type Geo=Polygon|MultiPolygon;
type Kind='union'|'intersection'|'difference';
type Operation=(first:Geo,...rest:Geo[])=>MultiPolygon;
export const clipStats={retries:0,fallbacks:0};
export const geometryStats={calls:0,floatSuccess:0,recoveries:0,budgetFailures:0,oversized:0,recoveryFailures:0,unhandled:0,maxOperationMs:0,lastReason:''};
export function resetGeometryStats(){Object.assign(geometryStats,{calls:0,floatSuccess:0,recoveries:0,budgetFailures:0,oversized:0,recoveryFailures:0,unhandled:0,maxOperationMs:0,lastReason:''});}
export function geometryStatsSnapshot(){return {...geometryStats,engine:'bounded-hybrid' as const};}
type ClipTrace=(phase:'begin'|'end',kind:Kind|undefined,first:Geo,rest:Geo[],elapsed:number)=>void;
let trace:ClipTrace|undefined;
export function setClipTrace(observer?:ClipTrace){trace=observer;}
const consumedRing=(e:unknown)=>e instanceof TypeError&&/this\.rings\.length|this\.rings is null|Cannot read properties of null \(reading ['"]length['"]\)/i.test(e.message);
const sweepFailure=(e:unknown)=>e instanceof Error&&/SweepEvent|SweepLine|complete output ring|infinite loop|stack size|too much recursion/i.test(e.message);
// An individual operation either returns a complete geometry or throws.
// Whole-attack rollback and arbitrary large-input partitioning are not claimed.
// Unknown/oversized inputs are never silently dropped or sent to the old sweep.
export function resilient(op:Operation,kind?:Kind):Operation{
 return (first,...rest)=>{
  const observer=trace,traceStart=observer?performance.now():0;
  if(observer)try{observer('begin',kind,first,rest,0);}catch{}
  const start=performance.now();geometryStats.calls++;
  try{
   try{
    const result=mp.run('clip-first',()=>op(first,...rest),()=> (kind??'custom')+' bounded args '+(1+rest.length));
    geometryStats.floatSuccess++;return result;
   }catch(error){
    geometryStats.lastReason=String(error).slice(0,160);
    if(error instanceof Error&&/input vertex budget/i.test(error.message)){geometryStats.oversized++;throw error;}
    if(!kind||(!consumedRing(error)&&!sweepFailure(error))){geometryStats.unhandled++;throw error;}
    if(error instanceof Error&&/infinite loop/i.test(error.message))geometryStats.budgetFailures++;
    geometryStats.recoveries++;
    try{
     const result=mp.run('clip-fallback',()=>integerClip(kind,first,rest,1e8,false),()=>kind+' bounded recovery');
     clipStats.fallbacks++;return result;
    }catch(second){geometryStats.recoveryFailures++;geometryStats.lastReason=String(second).slice(0,160);throw second;}
   }
  }finally{
   geometryStats.maxOperationMs=Math.max(geometryStats.maxOperationMs,performance.now()-start);
   if(observer)try{observer('end',kind,first,rest,performance.now()-traceStart);}catch{}
  }
 };
}
export default {union:resilient(bounded.union,'union'),difference:resilient(bounded.difference,'difference'),intersection:resilient(bounded.intersection,'intersection')};
