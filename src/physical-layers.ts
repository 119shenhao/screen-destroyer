import clipping from 'polygon-clipping';
import type { Polygon } from 'polygon-clipping';
import type { MaterialPatch } from './material-surface.ts';
import type { MaterialDepth } from './material-layers.ts';

export const sheets = ['glass','lcd','backlight','board'] as const;
type Sheet = typeof sheets[number];
type State = 'intact' | 'damaged' | 'absent';
type Cut = { removed: number; damaged: number };
const bit = {glass:1,lcd:2,backlight:4,board:8};
export const ALL = 15;

// Front contact always cuts the overlying sheets in the same footprint.
// Therefore board removal is a subset of each other removal. Their exact
// intersection is the set of cuts containing ALL, with no four-way reclip.
export function cutFor(p: MaterialPatch): Cut {
  if (p.clearLCD) return {removed:1,damaged:0};
  return {removed:(1 << (p.depth-1))-1,damaged:p.depth===2?bit.lcd:0};
}
export function exposure(mask:number):MaterialDepth {
  return !(mask&1)?0:!(mask&2)?2:!(mask&4)?3:!(mask&8)?4:5;
}
export function layersAt(removed:number, damaged:number) {
  const state = (sheet:Sheet):State => removed&bit[sheet]?'absent':damaged&bit[sheet]?'damaged':'intact';
  return {glass:state('glass'),lcd:state('lcd'),backlight:state('backlight'),board:state('board'),
    exposed:exposure(removed),through:removed===ALL};
}

function area(poly:Polygon) {
  return poly.reduce((sum,ring,index)=>{
    let twice=0;
    for(let i=1;i<ring.length;i++){
      const [x,y]=ring[i-1], [u,v]=ring[i];
      twice+=x*v-y*u;
    }
    return sum+(index?-1:1)*Math.abs(twice)*.5;
  },0);
}

// Diagnostic, demand-driven areas. The frame loop uses incremental ThroughCoverage.
export class SheetIndex {
  private cuts = new Map<MaterialPatch,Cut>();
  private missing = sheets.map(()=>new Set<MaterialPatch>());
  private cached = new Map<Sheet,{height:number;area:number}>();
  add(p:MaterialPatch) {
    const cut=cutFor(p);
    this.cuts.set(p,cut);
    for (const [i,s] of sheets.entries()) if(cut.removed&bit[s]) {
      this.missing[i].add(p);
      this.cached.delete(s);
    }
  }
  remove(p:MaterialPatch) {
    this.cuts.delete(p);
    for(const [i,s] of sheets.entries()) if(this.missing[i].delete(p)) this.cached.delete(s);
  }
  get(p:MaterialPatch) { return this.cuts.get(p)!; }
  through(p:MaterialPatch) { return this.get(p).removed===ALL; }
  area(sheet:Sheet,height:number) {
    const old=this.cached.get(sheet);
    if(old?.height===height)return old.area;
    const polys:Polygon[]=[];
    for(const p of this.missing[sheets.indexOf(sheet)])polys.push([[...p.points,p.points[0]]]);
    if(!polys.length)return 0;
    let union=clipping.union(polys[0],...polys.slice(1,128));
    for(let i=128;i<polys.length;i+=128)union=clipping.union(union,...polys.slice(i,i+128));
    const value=clipping.intersection(union,[[[0,0],[390,0],[390,height],[0,height],[0,0]]])
      .reduce((sum,p)=>sum+area(p),0);
    this.cached.set(sheet,{height,area:value});
    return value;
  }
}
