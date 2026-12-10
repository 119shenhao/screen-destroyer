import type {Bounds} from './renderer.ts';
export function damageRegions(keys:Iterable<string>,tile:number,w:number,h:number):Bounds[]{
 const rows=new Map<number,Set<number>>();
 for(const key of keys){const [x,y]=key.split(':').map(Number);if(!Number.isFinite(x+y)||x*tile>=w||y*tile>=h||(x+1)*tile<=0||(y+1)*tile<=0)continue;let row=rows.get(y);if(!row){row=new Set();rows.set(y,row);}row.add(x);}
 const result:Bounds[]=[];let prev=new Map<string,Bounds>();
 for(const y of [...rows.keys()].sort((a,b)=>a-b)){const xs=[...rows.get(y)!].sort((a,b)=>a-b),next=new Map<string,Bounds>();for(let i=0;i<xs.length;){const a=xs[i];let b=a;while(++i<xs.length&&xs[i]===b+1)b=xs[i];const x=Math.max(0,a*tile),Y=Math.max(0,y*tile),width=Math.min(w,(b+1)*tile)-x,height=Math.min(h,(y+1)*tile)-Y,k=x+':'+width,old=prev.get(k);
 if(old&&Math.abs(old.y+old.h-Y)<1e-6){old.h+=height;next.set(k,old);}else{const rect={x,y:Y,w:width,h:height};result.push(rect);next.set(k,rect);}}
 prev=next;}
 return result;
}
