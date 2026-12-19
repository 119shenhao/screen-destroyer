// Order-preserving batches for residue, shell, legs and corpse sprites.
// Each cell stores the last paint pass touching it. A later primitive may
// join an earlier batch only where their padded screen bounds are disjoint.
import {ResidentRemains} from './resident-remains.ts';
import {NativeShapes} from './shapes.ts';
import {NativeLines} from './lines.ts';
import type {ModelPose, ModelBatch} from './models.ts';
import {DropBatch} from './drops.ts';

export type Command={version?:number;address?:number;kind:number;x:number;y:number;X:number;Y:number;data:Float32Array;items?:ModelPose[];opacity:number};
const empty=new Float32Array(0);

// Record a single packed run per original flush. Do not retain temporary
// points or rebuild the tessellation of a resting mark when a neighbor moves.
export class RemainsList{
 readonly commands:Command[]=[];
 changed=true;
 revision=0;
 geometryRevision=0;
 age=0;
 cacheable=false;
 stationary=false;
 private n=0;
 private buffers:Float32Array[]=[];
 private cursor=0;
 private ends:number[][]=[[],[]];
 boundary(kind:0|1,end:number){this.ends[kind].push(end*(kind?9:7));}
 private opacity=1;
 begin(){this.geometryRevision++;this.revision++;this.n=this.cursor=0;this.changed=true;}
 end(){this.commands.length=this.n;this.buffers.length=this.cursor;}
 fade(opacity:number,defer=false){
  if(this.opacity===opacity)return;
  this.revision++;this.changed=true;this.opacity=opacity;
  if(!defer)this.applyOpacity();
 }
 applyOpacity(){
  for(const c of this.commands)c.opacity=this.opacity;
 }
 private run(kind:number){
  const c:Command=this.commands[this.n++]??={kind,x:0,y:0,X:0,Y:0,data:empty,opacity:1};
  c.version=this.geometryRevision;c.kind=kind;c.opacity=this.opacity;
  c.x=c.y=Infinity;c.X=c.Y=-Infinity;
  return c;
 }
 capture(kind:0|1|2,src:NativeShapes|NativeLines|DropBatch){
  const ends=kind===2?undefined:this.ends[kind];
  if(!src.packedCount){if(ends)ends.length=0;return;}
  const idx=this.cursor++;
  const a=this.buffers[idx]=src.takePacked(this.buffers[idx]);
  if(ends&&ends[ends.length-1]!==a.length)throw Error('Missing residue path boundary');
  for(let start=0,j=0;start<a.length;j++){
   const end=ends?ends[j]:start+10;
   if(end===start)continue;
   const c=this.run(kind);
   if(c.data.buffer!==a.buffer||c.data.byteOffset!==start*4||c.data.length!==end-start){
    c.data=a.subarray(start,end);
   }
   c.items=undefined;
   this.bounds(c,kind,c.data);
   start=end;
  }
  if(ends)ends.length=0;
 }
 private bounds(c:Command,kind:number,a:Float32Array){
  let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;
  if(kind===0){
   // Each triangle is center, edge start, edge end. The next edge
   // repeats the end, and the center lies within the polygon bounds.
   for(let i=7;i<a.length;i+=21){
    x=Math.min(x,a[i]);X=Math.max(X,a[i]);y=Math.min(y,a[i+1]);Y=Math.max(Y,a[i+1]);
   }
  }else if(kind===1){
   for(let i=0;i<a.length;i+=9){
    const r=a[i+8]*Math.SQRT2;
    x=Math.min(x,a[i]-r,a[i+2]-r);X=Math.max(X,a[i]+r,a[i+2]+r);
    y=Math.min(y,a[i+1]-r,a[i+3]-r);Y=Math.max(Y,a[i+1]+r,a[i+3]+r);
   }
  }else{
   for(let i=0;i<a.length;i+=10){
    const dx=Math.abs(a[i+2])+Math.abs(a[i+4]),dy=Math.abs(a[i+3])+Math.abs(a[i+5]);
    x=Math.min(x,a[i]-dx);X=Math.max(X,a[i]+dx);y=Math.min(y,a[i+1]-dy);Y=Math.max(Y,a[i+1]+dy);
   }
  }
  c.x=x;c.y=y;c.X=X;c.Y=Y;
 }
 art(items:ModelPose[]){
  if(!items.length)return;
  const c=this.run(3);c.items=items.slice();c.data=empty;
  for(const a of items){
   const r=Math.hypot(Math.max(Math.abs(a.left),Math.abs(a.left+a.w))*a.sx,
    Math.max(Math.abs(a.top),Math.abs(a.top+a.h))*a.sy);
   c.x=Math.min(c.x,a.x-r);c.X=Math.max(c.X,a.x+r);c.y=Math.min(c.y,a.y-r);c.Y=Math.max(c.Y,a.y+r);
  }
 }
}

const cell=8;
export class RemainsBatch{
 private cells=new Uint32Array(0);
 private columns=0;
 private rows=0;
 private pixel=0;
 private passes:Command[][]=[];
 private streams?:{shapes:NativeShapes;lines:NativeLines;drops:DropBatch};
 private previous:RemainsList[]=[];
 private viewport=[0,0,0];
 private spans:{kind:number;start:number;count:number;items?:ModelPose[]}[]=[];
 bytes=0;
 private resident?:ResidentRemains;
 private usingRows=false;
 private ordered:RemainsList[]=[];
 private revisions:number[]=[];
 private rowViewport=[0,0,0];
 prepare(gl:WebGL2RenderingContext,lists:RemainsList[]){
  this.usingRows=false;
  if(lists.length<32){
   if(this.resident){this.resident.dispose();this.resident=undefined;this.ordered=[];}
   for(const list of lists)if(list.changed)list.applyOpacity();
   return 0;
  }
  const store=this.resident??=new ResidentRemains(gl);
  this.usingRows=store.prepare(lists);
  if(!this.usingRows){this.ordered=[];for(const list of lists)list.applyOpacity();}
  // Unusual oversized paths retain the original unbounded-per-mark stream.
  return store.bytes;
 }
 get writes(){return this.usingRows?this.resident!.writes:0;}
 dispose(){
  this.resident?.dispose();this.resident=undefined;this.usingRows=false;this.ordered=[];
  this.streams?.shapes.dispose();this.streams?.lines.dispose();this.streams?.drops.dispose();
  this.streams=undefined;this.previous.length=this.spans.length=0;this.bytes=this.draws=0;
 }
 private last=0;
 draws=0;
 begin(w:number,h:number,pixel:number){
  this.columns=Math.ceil(w/cell);this.rows=Math.ceil(h/cell);this.pixel=pixel;
  const n=this.columns*this.rows;
  if(this.cells.length<n)this.cells=new Uint32Array(n);
  else this.cells.fill(0,0,n);
  this.draws=this.last=0;
 }
 enqueue(list:RemainsList){
  for(const cmd of list.commands){
   const pad=cmd.kind===1?this.pixel*Math.SQRT2:0;
   const x=cmd.x-pad,X=cmd.X+pad,y=cmd.y-pad,Y=cmd.Y+pad;
   // Include a device pixel for Float32 transforms and edge rounding.
   const l=Math.max(0,Math.floor((x-this.pixel)/cell)),r=Math.min(this.columns-1,Math.floor((X+this.pixel)/cell));
   const t=Math.max(0,Math.floor((y-this.pixel)/cell)),b=Math.min(this.rows-1,Math.floor((Y+this.pixel)/cell));
   if(l>r||t>b)continue;
   let pass=0;
   for(let j=t;j<=b;j++){
    const row=j*this.columns;
    for(let i=l;i<=r;i++)pass=Math.max(pass,this.cells[row+i]);
   }
   // Same-program draws retain their original insertion order within a pass.
   pass+=(cmd.kind-pass)&3;
   for(let j=t;j<=b;j++){
    const row=j*this.columns;
    for(let i=l;i<=r;i++)this.cells[row+i]=pass;
   }
   (this.passes[pass]??=[]).push(cmd);
   this.last=Math.max(this.last,pass);
  }
 }
 render(gl:WebGL2RenderingContext,w:number,h:number,pixel:number,lists:RemainsList[],atlas:ModelBatch,board:WebGLTexture){
  if(this.usingRows){
   const store=this.resident!;
   const reuse=this.rowViewport[0]===w&&this.rowViewport[1]===h&&this.rowViewport[2]===pixel&&
    this.ordered.length===lists.length&&lists.every((list,i)=>list===this.ordered[i]&&list.geometryRevision===this.revisions[i]);
   if(reuse){
    this.bytes=store.render(w,h,pixel,board);this.draws=store.draws;return;
   }
   this.rowViewport=[w,h,pixel];this.ordered=lists;
   for(let i=0;i<lists.length;i++)this.revisions[i]=lists[i].geometryRevision;
   this.begin(w,h,pixel);store.begin();
   for(const list of lists)this.enqueue(list);
   for(let i=0;i<=this.last;i++){
    const group=this.passes[i];
    if(!group?.length)continue;
    store.group(i&3,group);group.length=0;
   }
   this.bytes=store.render(w,h,pixel,board);this.draws=store.draws;
   return;
  }
  const {shapes,lines,drops}=this.streams??={shapes:new NativeShapes(gl),lines:new NativeLines(gl),drops:new DropBatch(gl)};
  const reuse=this.viewport[0]===w&&this.viewport[1]===h&&this.viewport[2]===pixel&&
   this.previous.length===lists.length&&lists.every((list,i)=>!list.changed&&list===this.previous[i]);
  this.bytes=0;
  if(!reuse){
   this.begin(w,h,pixel);
   for(const list of lists){this.enqueue(list);list.changed=false;}
   this.spans.length=0;
   for(let i=0;i<=this.last;i++){
    const group=this.passes[i];
    if(!group?.length)continue;
    const kind=i&3,stream=kind===0?shapes:kind===1?lines:drops;
    const start=stream.packedCount;
    const items:ModelPose[]|undefined=kind===3?[]:undefined;
    for(const c of group){
     if(items){
      for(const a of c.items!)items.push(c.opacity===1?a:{...a,alpha:(a.alpha??1)*c.opacity});
     }else stream.appendPacked(c.data,c.opacity);
    }
    this.spans.push({kind,start,count:stream.packedCount-start,items});
    group.length=0;
   }
   this.bytes=shapes.uploadPacked()+lines.uploadPacked()+drops.uploadPacked();
   this.viewport=[w,h,pixel];this.previous=lists;
  }
  this.draws=this.spans.length;
  for(const {kind,start,count,items} of this.spans)switch(kind){
   case 0:shapes.drawPacked(w,h,board,start,count);break;
   case 1:lines.drawPacked(w,h,pixel,start,count);break;
   case 2:drops.drawPacked(w,h,start,count);break;
   case 3:atlas.draw(items!,w,h);break;
  }
 }
}
