import {damageRegions} from './dirty-regions.ts';
import {RemainsList,type Command} from './remains.ts';
import type {Bounds} from './renderer.ts';
import type {RemainsBase} from './scene.ts';

// Exact ordered command identities + revisions. Bounds and revisions on
// command objects are mutable, so keep the old tile membership separately.
const side=64;
type Tile={commands:Command[];versions:number[]};
type Part={rect:Bounds;lists:RemainsList[]};
export class RemainsTiles{
 private tiles=new Map<number,Tile>();
 private revision=-1;
 retained=0;
 updated=0;
 reset(){this.tiles.clear();this.revision=-1;this.retained=this.updated=0;}
 plan(base:RemainsBase,layer:RemainsList[],w:number,h:number):Part[]|undefined{
  const pixel=390/w,H=h*pixel,cols=Math.ceil(390/side),rows=Math.ceil(H/side);
  const next=new Map<number,Tile>(),dirty=new Set<string>();
  const visit=(x:number,y:number,X:number,Y:number,c?:Command)=>{
   const l=Math.max(0,Math.floor(x/side)),r=Math.min(cols-1,Math.floor(X/side));
   const t=Math.max(0,Math.floor(y/side)),b=Math.min(rows-1,Math.floor(Y/side));
   for(let j=t;j<=b;j++)for(let i=l;i<=r;i++){
    if(!c){dirty.add(i+':'+j);continue;}
    const key=i+j*cols;
    let tile=next.get(key);
    if(!tile){tile={commands:[],versions:[]};next.set(key,tile);}
    tile.commands.push(c);tile.versions.push(c.version!);
   }
  };
  for(const list of layer)for(const c of list.commands){
   const pad=pixel*(c.kind===1?4:2);
   visit(c.x-pad,c.y-pad,c.X+pad,c.Y+pad,c);
  }
  const old=this.tiles,prev=this.revision;
  this.tiles=next;this.revision=base.revision;
  this.retained=0;this.updated=cols*rows;
  // Dirty regions only cover the most recent material revision.
  if(prev<0||prev!==base.revision&&(!base.regions?.length||base.revision!==prev+1))return;
  if(prev!==base.revision)for(const r of base.regions!){
   visit(r.x-pixel,r.y-pixel,r.x+r.w+pixel,r.y+r.h+pixel);
  }
  for(let key=0;key<cols*rows;key++){
   const a=old.get(key),b=next.get(key);
   if(!a&&!b)continue;
   if(!a||!b||a.commands.length!==b.commands.length||
    a.commands.some((c,i)=>c!==b.commands[i]||a.versions[i]!==b.versions[i])){
    dirty.add(key%cols+':'+Math.floor(key/cols));
   }
  }
  if(dirty.size>cols*rows*.55)return;
  const regions=damageRegions(dirty,side,390,H);
  // Avoid turning a scattered batch into many tiny GPU submissions.
  if(regions.length>4)return;
  this.updated=dirty.size;this.retained=cols*rows-dirty.size;
  return regions.map(rect=>{
   const lists:RemainsList[]=[];
   const pad=pixel*4;
   for(const list of layer){
    const commands=list.commands.filter(c=>c.X+pad>=rect.x&&c.x-pad<=rect.x+rect.w&&
     c.Y+pad>=rect.y&&c.y-pad<=rect.y+rect.h);
    if(!commands.length)continue;
    if(commands.length===list.commands.length)lists.push(list);
    else{const part=new RemainsList();part.commands.push(...commands);lists.push(part);}
   }
   return {rect,lists};
  });
 }
}
