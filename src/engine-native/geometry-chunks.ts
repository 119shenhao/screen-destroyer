import type {Bounds} from './renderer.ts';
export function intersects(a:Bounds,b:Bounds){return a.x<=b.x+b.w&&a.x+a.w>=b.x&&a.y<=b.y+b.h&&a.y+a.h>=b.y;}
export function markTiles(out:Set<string>,b:Bounds){for(let y=Math.floor(b.y/64);y<=Math.floor((b.y+b.h)/64);y++)for(let x=Math.floor(b.x/64);x<=Math.floor((b.x+b.w)/64);x++)out.add(x+':'+y);}
export function joinBounds(a:Bounds|undefined,b:Bounds):Bounds{if(!a)return {...b};const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);return {x,y,w:Math.max(a.x+a.w,b.x+b.w)-x,h:Math.max(a.y+a.h,b.y+b.h)-y};}
export type GeometryChunk<A>={art:A;key:string;bounds:Bounds};
export class GeometryChunks<A>{
 readonly chunks:GeometryChunk<A>[]=[];
 private aspect='';
 update<T>(items:readonly T[],aspect:string,signature:(t:T)=>string,bounds:(t:T)=>Bounds,create:()=>A,build:(a:A,items:readonly T[])=>number,dispose:(a:A)=>void){
  const tiles=new Set<string>();let rebuilt=0,bytes=0;const full=this.aspect!==aspect;this.aspect=aspect;const limit=24,n=Math.ceil(items.length/limit);
  for(let i=0;i<n;i++){const part=items.slice(i*limit,(i+1)*limit),key=part.map(signature).join('|'),old=this.chunks[i];if(!full&&old?.key===key)continue;let b:Bounds|undefined;for(const p of part)b=joinBounds(b,bounds(p));if(old)markTiles(tiles,old.bounds);markTiles(tiles,b!);const a=old?.art??create();bytes+=build(a,part);rebuilt+=part.length;this.chunks[i]={art:a,key,bounds:b!};}
  while(this.chunks.length>n){const old=this.chunks.pop()!;markTiles(tiles,old.bounds);dispose(old.art);}
  return {tiles,rebuilt,bytes,full};
 }
}
