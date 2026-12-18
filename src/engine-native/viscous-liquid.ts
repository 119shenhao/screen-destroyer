// Shared surface-liquid renderer. Logical-resolution local R8 field,
// not a full-resolution weapon framebuffer. Use the existing game GL context.
// The caller owns the physics; this class never mutates damage or liquid state.
import {program} from './renderer.ts';
export const LIQUID_STRIDE=5;
export type LiquidBounds={x:number;y:number;w:number;h:number};
export function liquidBounds(data:Float32Array,count:number,w:number,h:number):LiquidBounds|undefined{
 if(!Number.isInteger(count)||count<0||count*LIQUID_STRIDE>data.length||!(w>0&&h>0))throw Error('invalid liquid batch');
 let l=w,t=h,r=0,b=0;
 for(let i=0;i<count*LIQUID_STRIDE;i+=LIQUID_STRIDE){
  const x=data[i],y=data[i+1],rx=data[i+2],ry=data[i+3],m=data[i+4];
  if(!Number.isFinite(x+y+rx+ry+m)||rx<0||ry<0||m<0)throw Error('invalid liquid instance');
  if(!m||!rx||!ry)continue;
  l=Math.min(l,x-rx-2);t=Math.min(t,y-ry-2);r=Math.max(r,x+rx+2);b=Math.max(b,y+ry+2);
 }
 l=Math.max(0,Math.floor(l));t=Math.max(0,Math.floor(t));r=Math.min(Math.ceil(w),Math.ceil(r));b=Math.min(Math.ceil(h),Math.ceil(b));
 return r>l&&b>t?{x:l,y:t,w:r-l,h:b-t}:undefined;
}
// Rasterize only occupied portions of the density field at device resolution.
// Build disjoint horizontal runs so overlapping drops are composited exactly
// once. The two-texel perimeter covers linear filtering and gradient taps.
export class LiquidRuns{
 private mask=new Uint8Array(0);
 data=new Float32Array(0);
 count=0;
 pixels=0;
 build(data:Float32Array,count:number,b:LiquidBounds){
  const tile=24,cols=Math.ceil(b.w/tile),rows=Math.ceil(b.h/tile),cells=cols*rows;
  if(cells>this.mask.length){
   this.mask=new Uint8Array(cells*2);
   this.data=new Float32Array(this.mask.length*4);
  }
  const mask=this.mask;
  mask.fill(0,0,cells);
  for(let i=0;i<count*LIQUID_STRIDE;i+=LIQUID_STRIDE){
   const x=data[i]-b.x,y=data[i+1]-b.y,rx=data[i+2],ry=data[i+3];
   if(!data[i+4]||!rx||!ry)continue;
   const left=Math.max(0,Math.floor((x-rx-2)/tile)),right=Math.min(cols,Math.ceil((x+rx+2)/tile));
   const top=Math.max(0,Math.floor((y-ry-2)/tile)),bottom=Math.min(rows,Math.ceil((y+ry+2)/tile));
   if(left>=right)continue;
   for(let j=top;j<bottom;j++)mask.fill(1,j*cols+left,j*cols+right);
  }
  this.count=this.pixels=0;
  for(let row=0;row<rows;row++){
   for(let col=0;col<cols;){
    if(!mask[row*cols+col]){col++;continue;}
    const x=col*tile,y=row*tile;
    while(++col<cols&&mask[row*cols+col]){}
    this.add(x,y,Math.min(col*tile,b.w)-x,Math.min(tile,b.h-y));
   }
  }
  if(this.pixels>=b.w*b.h*.85){
   this.count=this.pixels=0;
   this.add(0,0,b.w,b.h);
  }
 }
 private add(x:number,y:number,w:number,h:number){
  const i=this.count++*4,d=this.data;
  d[i]=x;d[i+1]=y;d[i+2]=w;d[i+3]=h;
  this.pixels+=w*h;
 }
}
// Reserve one shallow strip for a horizontal sweep. Grow geometrically
// for taller streams. The viewport remains the exact occupied rectangle.
export function liquidCapacity(current:number,needed:number,limit:number,initial:number){
 const max=Math.ceil(limit);
 if(current>=needed)return Math.min(max,current);
 return Math.min(max,Math.max(initial,current*2,Math.ceil(needed/32)*32));
}
const densityVS=`#version 300 es
layout(location=0) in vec4 shape;layout(location=1) in float weight;
uniform vec4 region;out vec2 local;out float mass;
void main(){vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1))*2.-1.;local=q;mass=weight;vec2 p=(shape.xy+q*shape.zw-region.xy)/region.zw;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);}`;
const densityFS=`#version 300 es
precision highp float;in vec2 local;in float mass;out vec4 frag;
void main(){float r=dot(local,local),d=max(0.,1.-r);frag=vec4(d*d*mass,0.,0.,0.);}`;
const surfaceVS=`#version 300 es
layout(location=0) in vec4 run;uniform vec4 region;uniform vec2 viewSize,fieldScale;out vec2 uv,fieldUV;
void main(){vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));vec2 offset=run.xy+q*run.zw;vec2 p=(region.xy+offset)/viewSize;uv=vec2(p.x,1.-p.y);fieldUV=vec2(offset.x,region.w-offset.y)*fieldScale;gl_Position=vec4(uv*2.-1.,0.,1.);}`;
const surfaceFS=`#version 300 es
precision highp float;in vec2 uv,fieldUV;uniform sampler2D field,sceneImage;uniform bool useScene;uniform vec2 fieldPixel;out vec4 frag;
vec3 background(vec2 p){if(useScene)return texture(sceneImage,p).rgb;vec3 c=mix(vec3(.075,.115,.15),vec3(.17,.24,.27),p.y);vec2 g=abs(fract(p*vec2(9.,20.))-.5);float line=smoothstep(.47,.5,max(g.x,g.y));return c+line*.013+.025*sin(p.x*8.+p.y*2.);}
void main(){float d=texture(field,fieldUV).r;float alpha=smoothstep(.15,.235,d);if(alpha<.002)discard;
vec2 px=fieldPixel;vec2 grad=vec2(texture(field,fieldUV+vec2(px.x,0.)).r-texture(field,fieldUV-vec2(px.x,0.)).r,texture(field,fieldUV+vec2(0.,px.y)).r-texture(field,fieldUV-vec2(0.,px.y)).r);
vec3 normal=normalize(vec3(-grad*9.,1.));float light=max(0.,dot(normal,normalize(vec3(-.6,.7,.8))));float shine=pow(max(0.,dot(normal,normalize(vec3(-.38,.55,1.)))),24.);float thick=smoothstep(.24,.85,d);
vec3 acid=mix(vec3(.46,.62,.105),vec3(.14,.26,.035),thick);acid*=.56+.62*light;acid+=vec3(.68,.83,.43)*shine*.62;float rim=(1.-smoothstep(.235,.35,d))*alpha;acid=mix(acid,vec3(.67,.81,.35),rim*.42);vec3 refract=background(clamp(uv+grad*.028,0.,1.));vec3 c=mix(refract,acid,.74+thick*.17);frag=vec4(c*alpha,alpha);}`;
export class ViscousLiquidRenderer{
 private gl:WebGL2RenderingContext;private density:WebGLProgram;private surface:WebGLProgram;private vao:WebGLVertexArrayObject;private inst:WebGLVertexArrayObject;private buffer:WebGLBuffer;private texture:WebGLTexture;private fbo:WebGLFramebuffer;
 private dr:WebGLUniformLocation|null;private sr:WebGLUniformLocation|null;private size:WebGLUniformLocation|null;private scale:WebGLUniformLocation|null;private pixel:WebGLUniformLocation|null;private field:WebGLUniformLocation|null;private scene:WebGLUniformLocation|null;private useScene:WebGLUniformLocation|null;
 private runs=new LiquidRuns();private runBuffer:WebGLBuffer;private runCapacity=0;
 private width=0;private height=0;private capacity=0;
 stats={instances:0,fieldBytes:0,uploadBytes:0,regionPixels:0,draws:0};
 constructor(gl:WebGL2RenderingContext){
  this.gl=gl;this.density=program(gl,densityVS,densityFS);this.surface=program(gl,surfaceVS,surfaceFS);
  this.vao=gl.createVertexArray()!;this.inst=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;this.texture=gl.createTexture()!;this.fbo=gl.createFramebuffer()!;
  this.dr=gl.getUniformLocation(this.density,'region');this.sr=gl.getUniformLocation(this.surface,'region');this.size=gl.getUniformLocation(this.surface,'viewSize');this.scale=gl.getUniformLocation(this.surface,'fieldScale');this.pixel=gl.getUniformLocation(this.surface,'fieldPixel');this.field=gl.getUniformLocation(this.surface,'field');this.scene=gl.getUniformLocation(this.surface,'sceneImage');this.useScene=gl.getUniformLocation(this.surface,'useScene');
  this.runBuffer=gl.createBuffer()!;
  gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.runBuffer);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);gl.vertexAttribDivisor(0,1);
  gl.bindVertexArray(this.inst);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,20,0);gl.vertexAttribDivisor(0,1);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.FLOAT,false,20,16);gl.vertexAttribDivisor(1,1);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 }
 // Invoke only after the static scene was presented to the default framebuffer.
 // sceneImage is the already-existing static scene, not a new screenshot/readback.
 draw(data:Float32Array,count:number,logicalW:number,logicalH:number,pixelW:number,pixelH:number,sceneImage?:WebGLTexture){
  const g=this.gl,b=liquidBounds(data,count,logicalW,logicalH);Object.assign(this.stats,{instances:0,fieldBytes:this.width*this.height,uploadBytes:0,regionPixels:0,draws:0});if(!b||g.isContextLost())return;
  const runs=this.runs;
  runs.build(data,count,b);
  if(!runs.count)return;
  const w=liquidCapacity(this.width,b.w,logicalW,390);
  const h=liquidCapacity(this.height,b.h,logicalH,256);
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.texture);g.bindFramebuffer(g.FRAMEBUFFER,this.fbo);
  if(w!==this.width||h!==this.height){
   g.texImage2D(g.TEXTURE_2D,0,g.R8,w,h,0,g.RED,g.UNSIGNED_BYTE,null);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.texture,0);
   if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE){g.bindFramebuffer(g.FRAMEBUFFER,null);throw Error('liquid field incomplete');}
   this.width=w;this.height=h;
  }
  g.disable(g.SCISSOR_TEST);g.disable(g.BLEND);g.viewport(0,0,b.w,b.h);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);
  g.enable(g.BLEND);g.blendEquation(g.FUNC_ADD);g.blendFunc(g.ONE,g.ONE);g.useProgram(this.density);g.bindVertexArray(this.inst);g.bindBuffer(g.ARRAY_BUFFER,this.buffer);
  const bytes=count*20;if(bytes>this.capacity){this.capacity=Math.max(4096,Math.ceil(bytes/1024)*1024);g.bufferData(g.ARRAY_BUFFER,this.capacity,g.DYNAMIC_DRAW);}
  g.bufferSubData(g.ARRAY_BUFFER,0,data,0,count*5);g.uniform4f(this.dr,b.x,b.y,b.w,b.h);g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,count);
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,pixelW,pixelH);g.useProgram(this.surface);g.bindVertexArray(this.vao);g.uniform4f(this.sr,b.x,b.y,b.w,b.h);g.uniform2f(this.size,logicalW,logicalH);g.uniform2f(this.scale,1/this.width,1/this.height);g.uniform2f(this.pixel,1/this.width,1/this.height);
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.texture);g.uniform1i(this.field,0);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,sceneImage??this.texture);g.uniform1i(this.scene,1);g.uniform1i(this.useScene,sceneImage?1:0);
  g.bindBuffer(g.ARRAY_BUFFER,this.runBuffer);
  if(runs.data.byteLength>this.runCapacity){
   this.runCapacity=Math.max(8192,runs.data.byteLength);
   g.bufferData(g.ARRAY_BUFFER,this.runCapacity,g.DYNAMIC_DRAW);
  }
  g.bufferSubData(g.ARRAY_BUFFER,0,runs.data,0,runs.count*4);
  g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,runs.count);g.disable(g.BLEND);g.activeTexture(g.TEXTURE0);
  Object.assign(this.stats,{instances:count,fieldBytes:this.width*this.height,uploadBytes:bytes+runs.count*16,regionPixels:runs.pixels,draws:2});
 }
 dispose(){const g=this.gl;g.deleteTexture(this.texture);g.deleteFramebuffer(this.fbo);g.deleteBuffer(this.buffer);g.deleteBuffer(this.runBuffer);g.deleteVertexArray(this.vao);g.deleteVertexArray(this.inst);}
}
