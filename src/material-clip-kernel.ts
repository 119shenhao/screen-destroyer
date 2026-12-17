// Independent experimental candidates; production uses the same strict integer recovery.
import float from 'polygon-clipping';
import type {StateClipper} from './material-state-field.ts';
import {integerClip,kernelStats} from './integer-clip.ts';
export {integerClip,kernelStats} from './integer-clip.ts';
type Kind='union'|'difference'|'intersection'|'xor';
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
