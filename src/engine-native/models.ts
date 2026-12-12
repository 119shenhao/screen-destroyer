// Native art instances. Original detailed gradients are baked once, never
// regenerated on every animation frame. The pose is a GPU affine transform.
import {program} from './renderer.ts';
const N=1024,STRIDE=17;
type Page={texture:WebGLTexture;x:number;y:number;row:number};
export type ModelAsset={page:Page;u:number;v:number;uw:number;vh:number};
export type ModelPose={asset:ModelAsset;x:number;y:number;left:number;top:number;w:number;h:number;angle:number;sx:number;sy:number;alpha?:number;clip?:readonly [number,number,number]};
const vs=`#version 300 es
layout(location=0) in vec4 rect;layout(location=1) in vec4 pose;layout(location=2) in vec4 uvBox;layout(location=3) in vec2 anchor;layout(location=4) in vec3 clipPlane;
uniform vec2 size;out vec2 uv;out float reveal;flat out float opacity;
void main(){vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));vec2 p=(rect.xy+q*rect.zw)*pose.xy;float c=cos(pose.z),s=sin(pose.z);p=anchor+vec2(c*p.x-s*p.y,s*p.x+c*p.y);gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);uv=uvBox.xy+q*uvBox.zw;opacity=pose.w;reveal=dot(vec3(p,1.),clipPlane);}`;
const frag=`#version 300 es
precision highp float;uniform sampler2D atlas;in vec2 uv;in float reveal;flat in float opacity;out vec4 color;void main(){if(reveal<0.)discard;color=texture(atlas,uv)*opacity;}`;
export function bakeArt(w:number,h:number,originX:number,originY:number,paint:(c:CanvasRenderingContext2D)=>void,scale=3){const cv=document.createElement('canvas');cv.width=Math.ceil(w*scale);cv.height=Math.ceil(h*scale);const c=cv.getContext('2d')!;c.scale(scale,scale);c.translate(originX,originY);paint(c);return cv;}
export class ModelBatch{
 private gl:WebGL2RenderingContext;private p:WebGLProgram;private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;private size:WebGLUniformLocation|null;
 private pages:Page[]=[];private assets=new Map<string,ModelAsset>();private data=new Float32Array(STRIDE*64);private capacity=16384;private offset=0;
 constructor(gl:WebGL2RenderingContext){this.gl=gl;this.p=program(gl,vs,frag);this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;this.size=gl.getUniformLocation(this.p,'size');gl.useProgram(this.p);gl.uniform1i(gl.getUniformLocation(this.p,'atlas'),0);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.STREAM_DRAW);gl.bindVertexArray(this.vao);for(let i=0;i<5;i++){gl.enableVertexAttribArray(i);gl.vertexAttribDivisor(i,1);}}
 clearAssets(){for(const p of this.pages)this.gl.deleteTexture(p.texture);this.pages.length=0;this.assets.clear();}
 asset(key:string,make:()=>HTMLCanvasElement){const old=this.assets.get(key);if(old)return old;const cv=make(),w=cv.width+4,h=cv.height+4;if(w>N||h>N)throw Error('Model art exceeds atlas page');const gl=this.gl;let page=this.pages[this.pages.length-1];
  if(page&&page.x+w>N){page.x=0;page.y+=page.row;page.row=0;}
  if(!page||page.y+h>N){const texture=gl.createTexture()!;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,N,N);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);page={texture,x:0,y:0,row:0};this.pages.push(page);}
  const x=page.x+2,y=page.y+2;page.x+=w;page.row=Math.max(page.row,h);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,page.texture);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texSubImage2D(gl.TEXTURE_2D,0,x,y,gl.RGBA,gl.UNSIGNED_BYTE,cv);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  const result={page,u:x/N,v:y/N,uw:cv.width/N,vh:cv.height/N};this.assets.set(key,result);return result;
 }
 draw(items:readonly ModelPose[],w:number,h:number){if(!items.length)return;const gl=this.gl;gl.useProgram(this.p);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.uniform2f(this.size,w,h);gl.activeTexture(gl.TEXTURE0);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  let start=0;while(start<items.length){let end=start+1;const page=items[start].asset.page;while(end<items.length&&items[end].asset.page===page)end++;const count=end-start,n=count*STRIDE;if(n>this.data.length)this.data=new Float32Array(Math.max(n,this.data.length*2));let k=0;const d=this.data;for(let i=start;i<end;i++){const a=items[i],t=a.asset;d[k++]=a.left;d[k++]=a.top;d[k++]=a.w;d[k++]=a.h;d[k++]=a.sx;d[k++]=a.sy;d[k++]=a.angle;d[k++]=a.alpha??1;d[k++]=t.u;d[k++]=t.v;d[k++]=t.uw;d[k++]=t.vh;d[k++]=a.x;d[k++]=a.y;d[k++]=a.clip?.[0]??0;d[k++]=a.clip?.[1]??0;d[k++]=a.clip?.[2]??1;}
  const bytes=n*4;if(this.capacity<this.offset+bytes){this.capacity=Math.max(this.capacity,bytes*4);this.offset=0;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.STREAM_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,this.offset,d,0,n);for(const [i,n,o] of [[0,4,0],[1,4,16],[2,4,32],[3,2,48],[4,3,56]]){gl.vertexAttribPointer(i,n,gl.FLOAT,false,STRIDE*4,this.offset+o);}this.offset+=bytes;gl.bindTexture(gl.TEXTURE_2D,page.texture);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);start=end;
  }gl.disable(gl.BLEND);
 }
}
