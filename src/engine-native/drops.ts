import {snapshot,appendRun} from './packed.ts';
import {program} from './renderer.ts';
import type {Ink} from './shapes.ts';

// Same 32-sided ellipse and highlight as the polygon fan. Share the
// vertices across every drop, streaming just its two axes, center and tint.
const stride=10;
export class DropBatch{
 private gl:WebGL2RenderingContext;
 private shader:WebGLProgram;
 private size:WebGLUniformLocation|null;
 private vao:WebGLVertexArrayObject;
 private stream:WebGLBuffer;private circle:WebGLBuffer;
 private data=new Float32Array(64*stride);
 private used=0;
 private offset=0;
 private capacity=0;
 constructor(gl:WebGL2RenderingContext){
  this.gl=gl;
  this.shader=program(gl,`#version 300 es
  layout(location=0) in vec2 unitPoint;
  layout(location=1) in vec2 center;
  layout(location=2) in vec4 axes;
  layout(location=3) in vec4 tint;
  uniform vec2 size;
  flat out vec4 color;
  void main(){
   vec2 p=center+axes.xy*unitPoint.x+axes.zw*unitPoint.y;
   gl_Position=vec4(p/size*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
   color=vec4(tint.rgb*tint.a,tint.a);
  }`,`#version 300 es
  precision highp float;
  flat in vec4 color;
  out vec4 frag;
  void main(){frag=color;}`);
  this.size=gl.getUniformLocation(this.shader,'size');
  this.vao=gl.createVertexArray()!;
  this.stream=gl.createBuffer()!;
  gl.bindVertexArray(this.vao);
  const circle=new Float32Array(34*2);
  for(let i=0;i<=32;i++){
   const a=(i%32)*Math.PI/16;
   circle[2+i*2]=Math.cos(a);circle[3+i*2]=Math.sin(a);
  }
  this.circle=gl.createBuffer()!;gl.bindBuffer(gl.ARRAY_BUFFER,this.circle);
  gl.bufferData(gl.ARRAY_BUFFER,circle,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,8,0);
  for(let i=1;i<=3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribDivisor(i,1);}
 }
 add(x:number,y:number,cos:number,sin:number,rx:number,ry:number,tint:Ink,fade:number){
  if(this.used===this.data.length){
   const next=new Float32Array(this.used*2);
   next.set(this.data);this.data=next;
  }
  const d=this.data,i=this.used;
  d[i]=x;d[i+1]=y;d[i+2]=rx*cos;d[i+3]=rx*sin;d[i+4]=-ry*sin;d[i+5]=ry*cos;
  d[i+6]=tint[0];d[i+7]=tint[1];d[i+8]=tint[2];d[i+9]=tint[3]*fade;
  this.used+=stride;
 }
 // A dedicated instance packs all residue passes before the first draw.
 get packedCount(){return this.used/10;}
 takePacked(previous?:Float32Array){
  const out=snapshot(this.data,this.used,previous);this.used=0;
  return out;
 }
 appendPacked(data:Float32Array,opacity:number){
  this.data=appendRun(this.data,this.used,data,opacity,10,9);
  this.used+=data.length;
 }
 uploadPacked(){
  const gl=this.gl,bytes=this.used*4;
  if(!bytes)return 0;
  gl.bindBuffer(gl.ARRAY_BUFFER,this.stream);
  if(this.capacity<bytes||this.capacity>bytes*4)this.capacity=Math.ceil(bytes/16384)*16384;
  gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.STREAM_DRAW);
  gl.bufferSubData(gl.ARRAY_BUFFER,0,this.data,0,this.used);
  this.used=this.offset=0;
  return bytes;
 }
 dispose(){this.gl.deleteBuffer(this.stream);this.gl.deleteBuffer(this.circle);this.gl.deleteVertexArray(this.vao);}
 drawPacked(w:number,h:number,start:number,count:number){
  const gl=this.gl,offset=start*stride*4;
  gl.useProgram(this.shader);gl.uniform2f(this.size,w,h);
  gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.stream);
  gl.vertexAttribPointer(1,2,gl.FLOAT,false,stride*4,offset);
  gl.vertexAttribPointer(2,4,gl.FLOAT,false,stride*4,offset+8);
  gl.vertexAttribPointer(3,4,gl.FLOAT,false,stride*4,offset+24);
  gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.drawArraysInstanced(gl.TRIANGLE_FAN,0,34,count);
 }
 draw(w:number,h:number){
  if(!this.used)return 0;
  const gl=this.gl,bytes=this.used*4;
  gl.useProgram(this.shader);gl.uniform2f(this.size,w,h);
  gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.stream);
  if(this.offset+bytes>this.capacity){
   this.capacity=Math.max(65536,bytes*2,this.capacity);this.offset=0;
   gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.STREAM_DRAW);
  }
  gl.bufferSubData(gl.ARRAY_BUFFER,this.offset,this.data,0,this.used);
  gl.vertexAttribPointer(1,2,gl.FLOAT,false,stride*4,this.offset);
  gl.vertexAttribPointer(2,4,gl.FLOAT,false,stride*4,this.offset+8);
  gl.vertexAttribPointer(3,4,gl.FLOAT,false,stride*4,this.offset+24);
  gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.drawArraysInstanced(gl.TRIANGLE_FAN,0,34,this.used/stride);
  this.offset+=bytes;this.used=0;return bytes;
 }
}
