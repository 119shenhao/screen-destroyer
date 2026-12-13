import {MaterialDose} from './material-dose.ts';
// Local arcade penetration energy, shared by both guns, explosions and electrical discharge.
// Every weapon reads the same exposed material, including backlight.
import {LAYER,THRESHOLDS,layerAt,type Layer} from './material-layers.ts';
export type {Layer} from './material-layers.ts';
export type PenetrationTool='smg'|'shotgun'|'bomb'|'tesla';
export const PENETRATION_THRESHOLDS=THRESHOLDS.penetration;
const DOSE={bomb:2.2,tesla:.34};
const RADII:Record<PenetrationTool,[number,number,number,number]>={smg:[11,9,7,4.3],shotgun:[13,10.5,8.5,5.2],bomb:[22,18,14,8],tesla:[13,10,8,4.7]};
const CELL=8,MAX_CELLS=8192;
export type PenetrationCell={id:string;x:number;y:number;energy:number;stage:Layer;seed:number;cores:[number,number,number,number];blastCores:number};
export function penetrationStage(value:number):Layer{return layerAt('penetration',value);}
export class PenetrationState{
 doseField=new MaterialDose();
 readonly materialDirty=new Set<PenetrationCell>();
 readonly cells=new Map<string,PenetrationCell>();
 revision=0;stage:Layer=0;
 private nearest(x:number,y:number){
  const ix=Math.round(x/CELL),iy=Math.round(y/CELL);let best=7,found:PenetrationCell|undefined;
  for(let a=ix-1;a<=ix+1;a++)for(let b=iy-1;b<=iy+1;b++){const c=this.cells.get(a+':'+b);if(c){const dist=Math.hypot(c.x-x,c.y-y);if(dist<best){best=dist;found=c;}}}
  return found;
 }
 hit(x:number,y:number,tool:PenetrationTool,foreign:Layer=0,surfaceVerified=false){
  let c=this.nearest(x,y);
  // A spent local cell may only have opened part of its neighborhood. The
  // authoritative polygon query can still find real material at its rim.
  // Keep the normal damage and falloff, but give that contact its own site.
  const bullet=tool==='smg'||tool==='shotgun';
  const rim=surfaceVerified&&c&&foreign<c.stage&&(bullet||c.stage===LAYER.VOID)&&Math.hypot(c.x-x,c.y-y)>.0001;
  const rimId=rim?'rim:'+x.toFixed(4)+':'+y.toFixed(4):undefined;
  if(rimId)c=this.cells.get(rimId);
  const before=Math.max(c?.stage??0,foreign) as Layer;
  if(before===LAYER.VOID)return {before,after:before,glass:false};
  if(!c){
   const id=rimId??Math.round(x/CELL)+':'+Math.round(y/CELL);
   c=this.cells.get(id);
   if(!c){if(this.cells.size>=MAX_CELLS)return {before,after:before,glass:before<2};
    c={id,x,y,energy:0,stage:0,seed:Math.random(),cores:[0,0,0,0],blastCores:0};this.cells.set(id,c);}
  }
  const old=c.stage;
  const boardBlast=tool==='bomb'&&before===LAYER.BOARD;
  // One pellet crosses exactly one boundary after the initial glass + LCD hit.
  // Use a floor so prior heat, blast or electrical wear is never counted twice.
  const floor=bullet?PENETRATION_THRESHOLDS[Math.max(LAYER.LCD,before+1)]:0;
  const amount=bullet?0:boardBlast?3.2:DOSE[tool];
  c.energy=this.doseField.apply(c.x,c.y,'penetration',foreign,amount,PENETRATION_THRESHOLDS[LAYER.VOID],floor,tool);
  c.stage=penetrationStage(c.energy);this.stage=Math.max(this.stage,c.stage) as Layer;
  // Preserve the inherited surface. Create new, nested material cores only
  // when the current hit actually advances beyond the pre-hit material.
  for(let n=Math.max(2,before+1);n<=c.stage;n++){const i=n-2,r=RADII[tool][i];if(r>c.cores[i]){c.cores[i]=r;if(tool==='bomb')c.blastCores|=1<<i;else c.blastCores&=~(1<<i);}}
  // Exposed board is brittle: a direct blast punches a broad through-hole
  // with a torn board rim, independent of the weapon that exposed it.
  if(boardBlast){c.blastCores|=15;c.cores[0]=Math.max(c.cores[0],36);c.cores[1]=Math.max(c.cores[1],30);c.cores[2]=Math.max(c.cores[2],25);c.cores[3]=Math.max(c.cores[3],18);}
  if(old!==c.stage||boardBlast){this.materialDirty.add(c);this.revision++;}
  return {before,after:c.stage,glass:before<2,site:{x:c.x,y:c.y}};
 }
 reset(){this.doseField.resetLocal();this.cells.clear();this.materialDirty.clear();this.stage=0;this.revision++;}
}
