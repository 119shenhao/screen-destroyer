import {program} from './renderer.ts';
import type {Ink,Point} from './shapes.ts';
export class NativeLines{
 private retainedBuffer?:WebGLBuffer;private retainedVAO?:WebGLVertexArrayObject;private retainedCount=0;
 private gl:WebGL2RenderingContext;private p:WebGLProgram;private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;private size:WebGLUniformLocation|null;private pixel:WebGLUniformLocation|null;
 private data=new Float32Array(9*1024);private n=0;private capacity=0;private offset=0;
 constructor(gl:WebGL2RenderingContext){this.gl=gl;
  this.p=program(gl,`#version 300 es
 layout(location=0) in vec4 endpoints;layout(location=1) in vec4 tint;layout(location=2) in float radius;
 uniform vec2 size;uniform float pixel;out vec2 local;flat out vec4 color;flat out vec2 dimensions;
 void main(){vec2 a=endpoints.xy,b=endpoints.zw,delta=b-a;float len=max(length(delta),.0001);vec2 axis=delta/len,normal=vec2(-axis.y,axis.x);float pad=radius+pixel;
 vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));local=vec2(mix(-pad,len+pad,q.x),mix(-pad,pad,q.y));vec2 p=a+axis*local.x+normal*local.y;gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);color=tint;dimensions=vec2(len,radius);}`,`#version 300 es
 precision highp float;in vec2 local;flat in vec4 color;flat in vec2 dimensions;uniform float pixel;out vec4 frag;
 void main(){float dist=length(vec2(local.x-clamp(local.x,0.,dimensions.x),local.y));float a=color.a*(1.-smoothstep(dimensions.y-pixel*.5,dimensions.y+pixel*.5,dist));frag=vec4(color.rgb*a,a);}`);
  this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;this.size=gl.getUniformLocation(this.p,'size');this.pixel=gl.getUniformLocation(this.p,'pixel');
 }
 path(points:Point[],width:number,color:Ink,dx=0,dy=0){for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];if(a[0]===b[0]&&a[1]===b[1])continue;if(this.n+9>this.data.length){const d=new Float32Array(this.data.length*2);d.set(this.data);this.data=d;}const d=this.data,j=this.n;d[j]=a[0]+dx;d[j+1]=a[1]+dy;d[j+2]=b[0]+dx;d[j+3]=b[1]+dy;d[j+4]=color[0];d[j+5]=color[1];d[j+6]=color[2];d[j+7]=color[3];d[j+8]=width*.5;this.n+=9;}}
 retain(){const gl=this.gl;this.retainedBuffer??=gl.createBuffer()!;this.retainedVAO??=gl.createVertexArray()!;gl.bindVertexArray(this.retainedVAO);gl.bindBuffer(gl.ARRAY_BUFFER,this.retainedBuffer);gl.bufferData(gl.ARRAY_BUFFER,this.data.subarray(0,this.n),gl.STATIC_DRAW);for(const [i,n,off] of [[0,4,0],[1,4,16],[2,1,32]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,36,off);gl.vertexAttribDivisor(i,1);}this.retainedCount=this.n/9;const bytes=this.n*4;this.n=0;return bytes;}
 drawRetained(w:number,h:number,pixel:number){if(!this.retainedCount)return false;const gl=this.gl;gl.useProgram(this.p);gl.bindVertexArray(this.retainedVAO!);gl.uniform2f(this.size,w,h);gl.uniform1f(this.pixel,pixel);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.retainedCount);return true;}
 draw(w:number,h:number,pixel:number){if(!this.n)return 0;const gl=this.gl,bytes=this.n*4;gl.useProgram(this.p);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);if(this.capacity<bytes||this.offset+bytes>this.capacity){this.capacity=Math.ceil(Math.max(262144,bytes*2)/36)*36;this.offset=0;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);}
 for(const [i,n,off] of [[0,4,0],[1,4,16],[2,1,32]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,36,this.offset+off);gl.vertexAttribDivisor(i,1);}
 gl.bufferSubData(gl.ARRAY_BUFFER,this.offset,this.data,0,this.n);gl.uniform2f(this.size,w,h);gl.uniform1f(this.pixel,pixel);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.n/9);this.offset+=bytes;this.n=0;return bytes;
 }
}
