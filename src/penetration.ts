// Local arcade penetration energy, shared by both guns, explosions and electrical discharge.
// The intact -> glass -> dead display -> board -> void sequence never reverses.
export type PenetrationTool='smg'|'shotgun'|'bomb'|'tesla';
export type Layer=0|1|2|3|4;
export const PENETRATION_THRESHOLDS=[0,.01,2,4,6.4] as const;
const DOSE:Record<PenetrationTool,number>={smg:.65,shotgun:.9,bomb:2.2,tesla:.34};
const RADII:Record<PenetrationTool,[number,number,number]>={smg:[11,7,4.3],shotgun:[13,8.5,5.2],bomb:[22,14,8],tesla:[13,8,4.7]};
const CELL=8,MAX_CELLS=8192;
export type PenetrationCell={id:string;x:number;y:number;energy:number;stage:Layer;seed:number;cores:[number,number,number]};
export function penetrationStage(value:number):Layer{return value>=6.4?4:value>=4?3:value>=2?2:value>0?1:0;}
export class PenetrationState{
 readonly cells=new Map<string,PenetrationCell>();
 revision=0;stage:Layer=0;
 private nearest(x:number,y:number){
  const ix=Math.round(x/CELL),iy=Math.round(y/CELL);let best=7,found:PenetrationCell|undefined;
  for(let a=ix-1;a<=ix+1;a++)for(let b=iy-1;b<=iy+1;b++){const c=this.cells.get(a+':'+b);if(c){const dist=Math.hypot(c.x-x,c.y-y);if(dist<best){best=dist;found=c;}}}
  return found;
 }
 hit(x:number,y:number,tool:PenetrationTool,foreign:Layer=0){
  let c=this.nearest(x,y);
  const before=Math.max(c?.stage??0,foreign) as Layer;
  if(before===4)return {before,after:before,glass:false};
  if(!c){
   const id=Math.round(x/CELL)+':'+Math.round(y/CELL);
   c=this.cells.get(id);
   if(!c){if(this.cells.size>=MAX_CELLS)return {before,after:before,glass:before<2};
    c={id,x,y,energy:0,stage:0,seed:Math.random(),cores:[0,0,0]};this.cells.set(id,c);}
  }
  const floor=PENETRATION_THRESHOLDS[foreign],old=c.stage;
  const boardBlast=tool==='bomb'&&before===3;
  c.energy=Math.min(6.4,Math.max(c.energy,floor)+(boardBlast?3.2:DOSE[tool]));
  c.stage=penetrationStage(c.energy);this.stage=Math.max(this.stage,c.stage) as Layer;
  // Preserve the inherited surface. Create new, nested material cores only
  // when the current hit actually advances beyond the pre-hit material.
  for(let n=Math.max(2,before+1);n<=c.stage;n++)c.cores[n-2]=Math.max(c.cores[n-2],RADII[tool][n-2]);
  // Exposed board is brittle: a direct blast punches a broad through-hole
  // with a torn board rim, independent of the weapon that exposed it.
  if(boardBlast){c.cores[0]=Math.max(c.cores[0],32);c.cores[1]=Math.max(c.cores[1],25);c.cores[2]=Math.max(c.cores[2],18);}
  if(old!==c.stage||boardBlast)this.revision++;
  return {before,after:c.stage,glass:before<2};
 }
 reset(){this.cells.clear();this.stage=0;this.revision++;}
}
