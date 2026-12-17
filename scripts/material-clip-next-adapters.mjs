import {experimentalClipper} from '../src/material-clip-kernel.ts';
import {prepareBoundedFloat} from './prepare-bounded-clip.mjs';
const bounded=(await import(prepareBoundedFloat())).default;
const multi=g=>typeof g[0]?.[0]?.[0]==='number'?[g]:g;
export const nextStats={localCalls:0,decimalCalls:0};
export async function nextKernel(name){
 if(name==='bounded512')return experimentalClipper('hybrid',bounded);
 if(name==='local512'){
  const op=kind=>(first,...rest)=>{
   const [x,y]=multi(first)[0]?.[0]?.[0]??[0,0];
   const map=(g,dx,dy)=>multi(g).map(p=>p.map(r=>r.map(([a,b])=>[a+dx,b+dy])));
   nextStats.localCalls++;return map(bounded[kind](map(first,-x,-y),...rest.map(g=>map(g,-x,-y))),x,y);
  };
  return experimentalClipper('hybrid',{union:op('union'),difference:op('difference'),intersection:op('intersection')});
 }
 if(name==='decimal'){
  if(!process.env.SD_DECIMAL_ENTRY)throw Error('missing isolated decimal package');
  const d=await import(process.env.SD_DECIMAL_ENTRY);
  const op=kind=>(first,...rest)=>{nextStats.decimalCalls++;return d[kind](first,...rest);};
  return {union:op('union'),difference:op('difference'),intersection:op('intersection')};
 }
 throw Error('unknown candidate '+name);
}
