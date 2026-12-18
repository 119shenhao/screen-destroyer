// Order-preserving batches for residue, shell, legs and corpse sprites.
// Each cell stores the last paint pass touching it. A later primitive may
// join an earlier batch only where their padded screen bounds are disjoint.
import {type Ink, type Point, NativeShapes} from './shapes.ts';
import {NativeLines} from './lines.ts';
import type {ModelPose, ModelBatch} from './models.ts';
import {DropBatch} from './drops.ts';

type Fill={kind:0;x:number;y:number;points:Point[];color:Ink};
type Line={kind:1;points:Point[];width:number;color:Ink};
type Drop={kind:2;x:number;y:number;c:number;s:number;rx:number;ry:number;color:Ink;fade:number};
type Sprite={kind:3;item:ModelPose};
type Command=Fill|Line|Drop|Sprite;

// The old painter accumulates shell geometry during the droplet loop,
// then flushes fills, strokes and atlas art in that order. Keep that order.
export class RemainsList{
 readonly commands:Command[]=[];
 private fills:Fill[]=[];
 private lines:Line[]=[];
 fill(x:number,y:number,points:Point[],color:Ink){this.fills.push({kind:0,x,y,points,color});}
 line(points:Point[],width:number,color:Ink){this.lines.push({kind:1,points,width,color});}
 add(x:number,y:number,c:number,s:number,rx:number,ry:number,color:Ink,fade:number){
  this.commands.push({kind:2,x,y,c,s,rx,ry,color,fade});
 }
 flushFills(){for(const f of this.fills)this.commands.push(f);this.fills.length=0;}
 flushLines(){for(const l of this.lines)this.commands.push(l);this.lines.length=0;}
 art(items:ModelPose[]){for(const item of items)this.commands.push({kind:3,item});}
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
 dispose(){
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
   let x:number,y:number,X:number,Y:number;
   if(cmd.kind===2){
    const r=Math.max(cmd.rx,cmd.ry);
    x=cmd.x-r;X=cmd.x+r;y=cmd.y-r;Y=cmd.y+r;
   }else if(cmd.kind===3){
    const a=cmd.item;
    const r=Math.hypot(Math.max(Math.abs(a.left),Math.abs(a.left+a.w))*a.sx,
     Math.max(Math.abs(a.top),Math.abs(a.top+a.h))*a.sy);
    x=a.x-r;X=a.x+r;y=a.y-r;Y=a.y+r;
   }else{
    x=y=Infinity;X=Y=-Infinity;
    for(const p of cmd.points){
     x=Math.min(x,p[0]);X=Math.max(X,p[0]);y=Math.min(y,p[1]);Y=Math.max(Y,p[1]);
    }
    if(cmd.kind===1){
     const pad=(cmd.width*.5+this.pixel)*Math.SQRT2;
     x-=pad;X+=pad;y-=pad;Y+=pad;
    }
   }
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
  const {shapes,lines,drops}=this.streams??={shapes:new NativeShapes(gl),lines:new NativeLines(gl),drops:new DropBatch(gl)};
  const reuse=this.viewport[0]===w&&this.viewport[1]===h&&this.viewport[2]===pixel&&
   this.previous.length===lists.length&&lists.every((list,i)=>list===this.previous[i]);
  this.bytes=0;
  if(!reuse){
   this.begin(w,h,pixel);
   for(const list of lists)this.enqueue(list);
   this.spans.length=0;
   for(let i=0;i<=this.last;i++){
    const group=this.passes[i];
    if(!group?.length)continue;
    const kind=i&3,stream=kind===0?shapes:kind===1?lines:drops;
    const start=stream.packedCount;
    const items:ModelPose[]|undefined=kind===3?[]:undefined;
    for(const c of group)switch(c.kind){
     case 0:shapes.polygon(c.x,c.y,c.points,c.color);break;
     case 1:lines.path(c.points,c.width,c.color);break;
     case 2:drops.add(c.x,c.y,c.c,c.s,c.rx,c.ry,c.color,c.fade);break;
     case 3:items!.push(c.item);break;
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
