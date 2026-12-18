import type {NativeShapes} from './shapes.ts';

type Range={start:number;count:number};
// Immutable contours keep their vertices in the tile VBO. Only the compact
// index stream changes ordering as new solids, lips and shadows interleave.
// The stencil pass still sees one contiguous range per original paint batch.
export class MaterialMesh{
 private ranges=new WeakMap<object,Map<string,Range>>();
 private indices=new Uint32Array(256);
 private buffer?:WebGLBuffer;
 private capacity=0;
 private allocated=0;
 private compact=false;
 private firstChange=0;
 private previous=0;
 count=0;
 generated=0;
 private shape:NativeShapes;
 private x:number;private y:number;private pad:number;
 constructor(shape:NativeShapes,x:number,y:number,viewWidth:number){
  this.shape=shape;this.x=x;this.y=y;
  // Both the unshifted color pass and the shifted stencil pass sample
  // this mesh. Include the viewport shift plus two device pixels for scissor
  // rounding and rasterization. Resize discards all meshes.
  this.pad=(Math.max(1,Math.round(viewWidth/390*1.25))+2)*390/viewWidth;
 }
 begin(){
  this.compact=this.allocated>this.count*1.5;
  if(this.compact){this.ranges=new WeakMap();this.allocated=0;}
  this.previous=this.count;this.firstChange=this.count;this.count=this.generated=0;
 }
 block(owner:object,role:string,emit:()=>void){
  let roles=this.ranges.get(owner);
  if(!roles){roles=new Map();this.ranges.set(owner,roles);}
  let range=roles.get(role);
  if(!range){
   const before=this.shape.vertexCount;
   emit();
   this.shape.filterTile(before,this.x,this.y,this.pad);
   range={start:this.allocated+before,count:this.shape.vertexCount-before};
   roles.set(role,range);this.generated++;
  }
  const end=this.count+range.count;
  if(end>this.indices.length){
   const next=new Uint32Array(Math.max(this.indices.length*2,end));
   next.set(this.indices);this.indices=next;
  }
  for(let i=0;i<range.count;i++){
   const n=this.count+i,v=range.start+i;
   if(this.indices[n]!==v){
    if(n<this.firstChange)this.firstChange=n;
    this.indices[n]=v;
   }
  }
  this.count=end;
 }
 upload(gl:WebGL2RenderingContext){
  // Use the default VAO here. Each tile attaches its own element buffer
  // after the retained VAO has been selected by drawRetained.
  const added=this.shape.vertexCount;
  let bytes=added?this.shape.retain(!this.compact):0;
  this.allocated+=added;
  this.buffer??=gl.createBuffer()!;
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffer);
  if(this.count>this.capacity||this.count<this.capacity/4){
   this.capacity=Math.ceil(this.count*1.5);
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,this.capacity*4,gl.DYNAMIC_DRAW);
   this.firstChange=0;
  }
  const start=Math.min(this.previous,this.firstChange);
  if(start<this.count){
   gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,start*4,this.indices,start,this.count-start);
   bytes+=(this.count-start)*4;
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null);
  return bytes;
 }
 bind(gl:WebGL2RenderingContext){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffer!);}
 dispose(gl:WebGL2RenderingContext){if(this.buffer)gl.deleteBuffer(this.buffer);this.shape.dispose();}
}
