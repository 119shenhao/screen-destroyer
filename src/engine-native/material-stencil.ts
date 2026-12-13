import type {MaterialMesh} from './material-mesh.ts';
// The low nibble stores the four missing sheets at this pixel. The high
// nibble samples the same union toward the light, for recessed edges.
// All ranges share the tile's retained vertex buffer and scissor.
type Range={first:number;count:number;mask:number};
export class MaterialStencil {
 private mesh:MaterialMesh;
 constructor(mesh:MaterialMesh){this.mesh=mesh;}
 private start=0;
 private solids:Range[]=[];
 private details:Range[]=[];
 private shadow=0;
 private finish(list:Range[],end:number,mask:number){
  if(end>this.start)list.push({first:this.start,count:end-this.start,mask});
  this.start=end;
 }
 solid(end:number,mask:number){this.finish(this.solids,end,mask);}
 detail(end:number,mask:number){this.finish(this.details,end,mask);}
 shadeAt(first:number){this.shadow=first;}
 draw(gl:WebGL2RenderingContext,maskOnly:WebGLUniformLocation|null){
  this.mesh.bind(gl);
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
  const offset=Math.max(1,Math.round(w/390*1.25));
  gl.enable(gl.STENCIL_TEST);
  gl.stencilMask(255);
  gl.clearStencil(0);
  gl.clear(gl.STENCIL_BUFFER_BIT);
  gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);
  try{
   // Reuse the geometry, with no color writes and no fragment texture reads.
   gl.uniform1i(maskOnly,1);
   gl.colorMask(false,false,false,false);
   gl.viewport(offset,-offset,w,h);
   // OR each cut into four independent sheet unions, regardless of draw order.
   gl.stencilFunc(gl.ALWAYS,255,255);
   for(const r of this.solids){
    gl.stencilMask(r.mask<<4);
    gl.drawElements(gl.TRIANGLES,r.count,gl.UNSIGNED_INT,r.first*4);
   }
   gl.viewport(0,0,w,h);
   for(const r of this.solids){
    gl.stencilMask(r.mask);
    gl.drawElements(gl.TRIANGLES,r.count,gl.UNSIGNED_INT,r.first*4);
   }
   gl.stencilMask(0);
   gl.colorMask(true,true,true,true);
   gl.uniform1i(maskOnly,0);
   // Each material can paint only the intersection of missing upper sheets
   // with its own surviving footprint. The void requires all four bits.
   for(const r of this.solids){
    gl.stencilFunc(gl.EQUAL,r.mask,15);
    gl.drawElements(gl.TRIANGLES,r.count,gl.UNSIGNED_INT,r.first*4);
   }
   // A bevel belongs to the surviving parent only. Pits stay on their
   // own sheet. No edge band can spill across glass or a through-hole.
   for(const r of this.details){
    gl.stencilFunc(gl.EQUAL,r.mask,15);
    gl.drawElements(gl.TRIANGLES,r.count,gl.UNSIGNED_INT,r.first*4);
   }
   // Shade only if the next pixel toward the light still has the parent.
   // Overlapping cuts of equal depth leave no internal rings.
   let last=0;
   for(const r of this.solids){
    if(r.mask===15||r.mask===last)continue;
    last=r.mask;
    gl.stencilFunc(gl.EQUAL,r.mask,15|((r.mask+1)<<3));
    gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_INT,this.shadow*4);
   }
  }finally{
   gl.uniform1i(maskOnly,0);
   gl.viewport(0,0,w,h);
   gl.colorMask(true,true,true,true);
   gl.stencilMask(255);
   gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);
   gl.disable(gl.STENCIL_TEST);
  }
 }
}
