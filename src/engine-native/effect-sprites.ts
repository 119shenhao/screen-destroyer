import {program} from './renderer.ts';
import {makeDrop} from '../acid-effects.ts';
import {paintGlassFleck} from '../glass-spray.ts';
export type EffectStamp={kind:'drop'|'heat'|'steam'|'smoke'|'glass'|'spark';x:number;y:number;w:number;h:number;angle:number;alpha:number};
const names=['drop','heat','steam','smoke','glass','spark'] as const;
const vertex=`#version 300 es
layout(location=0) in vec4 box;layout(location=1) in vec4 pose;uniform vec2 size;out vec2 uv;flat out float alpha;
void main(){vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));vec2 p=(q-.5)*box.zw;float c=cos(pose.x),s=sin(pose.x);p=box.xy+vec2(c*p.x-s*p.y,s*p.x+c*p.y);gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);float id=pose.z;uv=(vec2(mod(id,4.),floor(id/4.))*64.+vec2(2.)+q*60.)/256.;alpha=pose.y;}`;
const fragment=`#version 300 es
precision mediump float;in vec2 uv;flat in float alpha;uniform sampler2D atlas;out vec4 color;void main(){color=texture(atlas,uv)*alpha;}`;
function art(kind:EffectStamp['kind']){const cv=document.createElement('canvas');cv.width=cv.height=60;const g=cv.getContext('2d')!;
 if(kind==='drop'){g.drawImage(makeDrop(),0,0,60,60);return cv;}
 if(kind==='glass'){g.translate(30,30);paintGlassFleck(g,24);return cv;}
 if(kind==='spark'){g.fillStyle='#ffd492';g.fillRect(0,0,60,60);return cv;}
 const color=kind==='heat'?'rgba(255,101,20,.7)':kind==='steam'?'rgba(226,242,250,.34)':'rgba(81,75,69,.32)',z=g.createRadialGradient(30,30,0,30,30,30);z.addColorStop(0,color);z.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=z;g.beginPath();g.arc(30,30,30,0,Math.PI*2);g.fill();return cv;}
export class EffectSprites{
 private gl:WebGL2RenderingContext;private p:WebGLProgram;private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;private tex:WebGLTexture;private size:WebGLUniformLocation|null;private sampler:WebGLUniformLocation|null;
 private data=new Float32Array(8*512);private capacity=65536;private offset=0;
 constructor(gl:WebGL2RenderingContext){this.gl=gl;this.p=program(gl,vertex,fragment);this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;this.tex=gl.createTexture()!;this.size=gl.getUniformLocation(this.p,'size');this.sampler=gl.getUniformLocation(this.p,'atlas');
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.tex);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,256,256);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);for(let i=0;i<names.length;i++)gl.texSubImage2D(gl.TEXTURE_2D,0,i%4*64+2,Math.floor(i/4)*64+2,gl.RGBA,gl.UNSIGNED_BYTE,art(names[i]));gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.STREAM_DRAW);}
 draw(items:readonly EffectStamp[],w:number,h:number){let n=0;for(const p of items){if(p.alpha<=0||p.w<=0||p.h<=0)continue;if(n+8>this.data.length){const d=new Float32Array(this.data.length*2);d.set(this.data);this.data=d;}const d=this.data;d[n++]=p.x;d[n++]=p.y;d[n++]=p.w;d[n++]=p.h;d[n++]=p.angle;d[n++]=p.alpha;d[n++]=names.indexOf(p.kind);d[n++]=0;}
 if(!n)return;const gl=this.gl,bytes=n*4;gl.useProgram(this.p);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);if(this.capacity<bytes||this.offset+bytes>this.capacity){this.capacity=Math.max(this.capacity,bytes*4);this.offset=0;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.STREAM_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,this.offset,this.data,0,n);for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,this.offset+i*16);gl.vertexAttribDivisor(i,1);}this.offset+=bytes;
 gl.uniform2f(this.size,w,h);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.tex);gl.uniform1i(this.sampler,0);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n/8);gl.disable(gl.BLEND);}
}
