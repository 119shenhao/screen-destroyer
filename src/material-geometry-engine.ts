// Experimental geometry service; not imported by the game.
// The budget is an iteration/work limit, not a guaranteed wall-clock timeout.
import type {StateClipper} from './material-state-field.ts';
import {experimentalClipper,kernelStats} from './material-clip-kernel.ts';
export function createMaterialGeometryEngine(backend:StateClipper){
 const clipper=experimentalClipper('hybrid',backend);
 return {clipper,statistics:()=>({...kernelStats})};
}
