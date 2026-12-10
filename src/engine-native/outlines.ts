import {program} from './renderer.ts';
import type {Ink,Point} from './shapes.ts';
const STRIDE=44;
const vertex=`#version 300 es
layout(location=0) in vec4 pose;layout(location=1) in vec4 tint;
layout(location=2) in vec4 p0;layout(location=3) in vec4 p1;layout(location=4) in vec4 p2;layout(location=5) in vec4 p3;layout(location=6) in vec4 p4;layout(location=7) in vec4 p5;layout(location=8) in vec4 p6;layout(location=9) in vec4 p7;layout(location=10) in vec4 p8;
uniform vec2 size;out float edge;out vec2 uv;flat out vec4 color;flat out float board;
void main(){vec2 pts[18]=vec2[18](p0.xy,p0.zw,p1.xy,p1.zw,p2.xy,p2.zw,p3.xy,p3.zw,p4.xy,p4.zw,p5.xy,p5.zw,p6.xy,p6.zw,p7.xy,p7.zw,p8.xy,p8.zw);
 int i=gl_VertexID/3,k=gl_VertexID%3;vec2 p=pose.xy+(k==0?vec2(0.):pts[(i+k-1)%18]*pose.z);edge=k==0?1.:0.;uv=p/size;gl_Position=vec4(uv.x*2.-1.,1.-uv.y*2.,0.,1.);color=tint;board=pose.w;}`;
const fragment=`#version 300 es
precision highp float;in float edge;in vec2 uv;flat in vec4 color;flat in float board;uniform sampler2D boardImage;uniform vec2 size;out vec4 frag;
void main(){float cover=smoothstep(0.,max(fwidth(edge)*.75,.0001),edge);vec4 base=board>.5&&board<1.5?texture(boardImage,uv):vec4(color.rgb*color.a,color.a);if(board>1.5){vec2 p=floor(uv*size*2.);vec3 h=fract(vec3(p.xyx)*.1031);h+=dot(h,h.yzx+33.33);float grain=fract((h.x+h.y)*h.z);float rim=1.-smoothstep(.015,.18,edge);base.rgb*=.94+.12*grain+.09*rim;}frag=base*cover;}`;
export class NativeOutlines{
 private gl:WebGL2RenderingContext;private p:WebGLProgram;private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;private size:WebGLUniformLocation|null;private sampler:WebGLUniformLocation|null;private data=new Float32Array(STRIDE*128);private n=0;private capacity=0;private offset=0;
 constructor(gl:WebGL2RenderingContext){this.gl=gl;this.p=program(gl,vertex,fragment);this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;this.size=gl.getUniformLocation(this.p,'size');this.sampler=gl.getUniformLocation(this.p,'boardImage');}
 add(x:number,y:number,r:number,points:Point[],c:Ink,board=0){if(this.n+STRIDE>this.data.length){const d=new Float32Array(this.data.length*2);d.set(this.data);this.data=d;}const d=this.data;let n=this.n;d[n++]=x;d[n++]=y;d[n++]=r;d[n++]=board;for(const v of c)d[n++]=v;for(let i=0;i<18;i++){const p=points[i]??points[0];d[n++]=p[0];d[n++]=p[1];}this.n=n;}
 draw(w:number,h:number,board:WebGLTexture){if(!this.n)return 0;const gl=this.gl,bytes=this.n*4;gl.useProgram(this.p);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);if(this.capacity<bytes||this.offset+bytes>this.capacity){this.capacity=Math.max(65536,bytes*4,this.capacity);this.offset=0;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.STREAM_DRAW);}
 gl.bufferSubData(gl.ARRAY_BUFFER,this.offset,this.data,0,this.n);for(let i=0;i<11;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,STRIDE*4,this.offset+i*16);gl.vertexAttribDivisor(i,1);}this.offset+=bytes;
 gl.uniform2f(this.size,w,h);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,board);gl.uniform1i(this.sampler,1);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLES,0,54,this.n/STRIDE);this.n=0;gl.activeTexture(gl.TEXTURE0);return bytes;}
}
