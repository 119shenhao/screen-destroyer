import {program} from './renderer.ts';

const segments=20, puffs=22, stride=4;
const vertex=`#version 300 es
layout(location=0) in vec3 unit;
layout(location=1) in vec4 puff;
uniform vec2 size;
out float alpha;
void main(){
 vec2 uv=(puff.xy+unit.xy*puff.z)/size;
 gl_Position=vec4(uv.x*2.-1.,1.-uv.y*2.,0.,1.);
 alpha=unit.z*puff.w;
}`;
const fragment=`#version 300 es
precision highp float;
in float alpha;
out vec4 color;
void main(){color=vec4(vec3(45.,42.,39.)/255.*alpha,alpha);}`;

type Blast={x:number;y:number;at:number;seed:number};
export function writePuffs(out:Float32Array,blasts:readonly Blast[],t:number,h:number){
 let n=0;
 for(const b of blasts){
  const a=Math.max(0,t-b.at),travel=1-Math.exp(-a*7);
  const alpha=Math.sin(Math.PI*Math.min(1,a/.85))*.18;
  for(let i=0;i<puffs;i++){
   const q=b.seed+i*2.399,dist=(35+i%7*10)*travel;
   out[n++]=b.x*390+Math.cos(q)*dist;
   out[n++]=b.y*h+Math.sin(q)*dist-a*22;
   out[n++]=5+a*20+i%4*2;
   out[n++]=alpha;
  }
 }
 return n;
}

// One immutable fan, one instance upload per frame. Submit each group at
// its original position between flashes and rings to retain blend order.
export class BlastSmoke{
 private gl:WebGL2RenderingContext;
 private shader:WebGLProgram;
 private vao:WebGLVertexArrayObject;
 private stream:WebGLBuffer;
 private size:WebGLUniformLocation|null;
 private data=new Float32Array(0);
 constructor(gl:WebGL2RenderingContext){
  this.gl=gl;
  this.shader=program(gl,vertex,fragment);
  this.size=gl.getUniformLocation(this.shader,'size');
  this.vao=gl.createVertexArray()!;
  gl.bindVertexArray(this.vao);
  const fan=new Float32Array((segments+2)*3);
  fan[2]=1;
  for(let i=0;i<=segments;i++){
   const a=i%segments*Math.PI*2/segments;
   fan[3+i*3]=Math.cos(a);fan[4+i*3]=Math.sin(a);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()!);
  gl.bufferData(gl.ARRAY_BUFFER,fan,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,12,0);
  this.stream=gl.createBuffer()!;
  gl.enableVertexAttribArray(1);gl.vertexAttribDivisor(1,1);
 }
 prepare(blasts:readonly Blast[],t:number,h:number){
  const gl=this.gl,n=blasts.length*puffs*stride;
  gl.bindBuffer(gl.ARRAY_BUFFER,this.stream);
  if(n>this.data.length){
   this.data=new Float32Array(Math.max(n,24*puffs*stride));
   gl.bufferData(gl.ARRAY_BUFFER,this.data.byteLength,gl.DYNAMIC_DRAW);
  }
  writePuffs(this.data,blasts,t,h);
  gl.bufferSubData(gl.ARRAY_BUFFER,0,this.data,0,n);
 }
 draw(index:number,h:number,count=1){
  const gl=this.gl;
  gl.useProgram(this.shader);gl.uniform2f(this.size,390,h);
  gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.stream);
  gl.vertexAttribPointer(1,4,gl.FLOAT,false,16,index*puffs*16);
  gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.drawArraysInstanced(gl.TRIANGLE_FAN,0,segments+2,puffs*count);
 }
}
