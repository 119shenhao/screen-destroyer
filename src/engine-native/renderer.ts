// Clean native rendering core. No Canvas2D command emulation, per-weapon FBOs,
// vector triangulation, per-sprite uniforms or synchronous GPU readbacks.
export type UV=readonly [number,number,number,number];
export type Sprite={x:number;y:number;w:number;h:number;uv:UV;alpha:number;angle?:number;vx?:number;vy?:number;born?:number;life?:number;gravity?:number;spin?:number};
export type Bounds={x:number;y:number;w:number;h:number};
const ATLAS_SIZE=1024,SLOT=100,STRIDE=16;
function shader(gl:WebGL2RenderingContext,kind:number,src:string){
 const s=gl.createShader(kind);if(!s)throw Error('shader allocation');gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const log=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(log||'shader compile');}return s;
}
const programs=new WeakMap<WebGL2RenderingContext,Map<string,WebGLProgram>>();
export function program(gl:WebGL2RenderingContext,vs:string,fs:string){
 let cache=programs.get(gl);if(!cache){cache=new Map();programs.set(gl,cache);}const key=vs+'\u0000'+fs,old=cache.get(key);if(old)return old;
 const p=gl.createProgram();if(!p)throw Error('program allocation');const v=shader(gl,gl.VERTEX_SHADER,vs),f=shader(gl,gl.FRAGMENT_SHADER,fs);gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const log=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw Error(log||'program link');}cache.set(key,p);return p;
}
function texture(gl:WebGL2RenderingContext,w:number,h:number){
 const t=gl.createTexture();if(!t)throw Error('texture allocation');gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;
}
export class Atlas{
 readonly texture:WebGLTexture;private entries=new Map<string,UV>();
 private gl:WebGL2RenderingContext;
 constructor(gl:WebGL2RenderingContext){this.gl=gl;this.texture=texture(gl,ATLAS_SIZE,ATLAS_SIZE);}
 add(key:string,image:HTMLCanvasElement):UV{
  const old=this.entries.get(key);if(old)return old;const n=this.entries.size;if(n>=100||image.width>SLOT-4||image.height>SLOT-4)throw Error('atlas capacity');
  const x=n%10*SLOT+2,y=Math.floor(n/10)*SLOT+2,gl=this.gl;
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  gl.texSubImage2D(gl.TEXTURE_2D,0,x,y,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  const uv:UV=[x/ATLAS_SIZE,y/ATLAS_SIZE,(x+image.width)/ATLAS_SIZE,(y+image.height)/ATLAS_SIZE];this.entries.set(key,uv);return uv;
 }
 get(key:string){const u=this.entries.get(key);if(!u)throw Error('unknown sprite '+key);return u;}
 get count(){return this.entries.size;}
}
const vs=`#version 300 es
layout(location=0) in vec4 box;layout(location=1) in vec4 uvRect;
layout(location=2) in vec4 motion;layout(location=3) in vec4 timing;
uniform vec2 size;uniform float time;out vec2 uv;flat out float opacity;
void main(){
 vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));
 float age=timing.y>0.?max(0.,time-timing.x):0.;
 float angle=motion.y+timing.w*age,c=cos(angle),s=sin(angle);
 vec2 p=(q-.5)*box.zw; p=vec2(c*p.x-s*p.y,s*p.x+c*p.y);
 p+=box.xy+motion.zw*age+vec2(0.,.5*timing.z*age*age);
 opacity=motion.x*(timing.y>0.?clamp(1.-age/timing.y,0.,1.):1.);
 gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);
 uv=mix(uvRect.xy,uvRect.zw,q);
}`;
const frag=`#version 300 es
precision mediump float;uniform sampler2D sprites;in vec2 uv;flat in float opacity;out vec4 color;
void main(){color=texture(sprites,uv)*opacity;}`;
const copyVS=`#version 300 es
out vec2 uv;void main(){uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(uv*2.-1.,0.,1.);}`;
const copyFS=`#version 300 es
precision mediump float;uniform sampler2D image;in vec2 uv;out vec4 color;void main(){color=texture(image,uv);}`;
export function unionDamage(keys:Iterable<string>,tile:number,w:number,h:number):Bounds|undefined{
 let l=w,t=h,r=0,b=0;
 for(const key of keys){const [a,c]=key.split(':').map(Number),x=a*tile,y=c*tile;if(!Number.isFinite(x+y)||x>=w||y>=h||x+tile<=0||y+tile<=0)continue;l=Math.min(l,Math.max(0,x));t=Math.min(t,Math.max(0,y));r=Math.max(r,Math.min(w,x+tile));b=Math.max(b,Math.min(h,y+tile));}
 return r>l&&b>t?{x:l,y:t,w:r-l,h:b-t}:undefined;
}
export class NativeRenderer{
 readonly gl:WebGL2RenderingContext;readonly atlas:Atlas;
 private spriteProgram:WebGLProgram;private copyProgram:WebGLProgram;private vao:WebGLVertexArrayObject;private emptyVAO:WebGLVertexArrayObject;
 private stream:WebGLBuffer;private streamCapacity=65536;private streamOffset=0;private data=new Float32Array(512*STRIDE);private retained?:WebGLTexture;private fbo:WebGLFramebuffer;
 private size:WebGLUniformLocation|null;private time:WebGLUniformLocation|null;private width=0;private height=0;
 stats={draws:0,uploads:0,instances:0,damagePasses:0};
 readonly canvas:HTMLCanvasElement;logicalW:number;logicalH:number;
 private shared:boolean;
 constructor(canvas:HTMLCanvasElement,logicalW:number,logicalH:number,sharedGL?:WebGL2RenderingContext){
  this.canvas=canvas;this.logicalW=logicalW;this.logicalH=logicalH;
  this.shared=!!sharedGL;const gl=sharedGL??canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});if(!gl)throw Error('WebGL2 unavailable');this.gl=gl;
  this.atlas=new Atlas(gl);this.spriteProgram=program(gl,vs,frag);this.copyProgram=program(gl,copyVS,copyFS);this.size=gl.getUniformLocation(this.spriteProgram,'size');this.time=gl.getUniformLocation(this.spriteProgram,'time');
  this.vao=gl.createVertexArray()!;this.emptyVAO=gl.createVertexArray()!;this.fbo=gl.createFramebuffer()!;
  this.stream=gl.createBuffer()!;gl.bindBuffer(gl.ARRAY_BUFFER,this.stream);gl.bufferData(gl.ARRAY_BUFFER,this.streamCapacity,gl.STREAM_DRAW);
  gl.useProgram(this.spriteProgram);gl.uniform1i(gl.getUniformLocation(this.spriteProgram,'sprites'),0);gl.useProgram(this.copyProgram);gl.uniform1i(gl.getUniformLocation(this.copyProgram,'image'),0);
  this.resize(canvas.width,canvas.height);
 }
 resize(w:number,h:number){if(w===this.width&&h===this.height)return false;if(w<=0||h<=0)throw Error('invalid surface');const gl=this.gl;if(!this.shared){this.canvas.width=w;this.canvas.height=h;}this.width=w;this.height=h;
  if(this.retained)gl.deleteTexture(this.retained);this.retained=texture(gl,w,h);gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.retained,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('retained surface incomplete');
  gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return true;
 }
 beginFrame(){this.stats.draws=this.stats.uploads=this.stats.instances=this.stats.damagePasses=0;}
 draw(items:readonly Sprite[],now:number,region?:Bounds){
  const gl=this.gl;let d=this.data,n=0;
  for(const p of items){
   if(p.alpha<=0||p.w<=0||p.h<=0)continue;
   if(region){const r=Math.hypot(p.w,p.h)*.5;if(p.x+r<region.x||p.x-r>region.x+region.w||p.y+r<region.y||p.y-r>region.y+region.h)continue;}
   if(n+STRIDE>d.length){const larger=new Float32Array(d.length*2);larger.set(d);this.data=d=larger;}
   d[n++]=p.x;d[n++]=p.y;d[n++]=p.w;d[n++]=p.h;
   for(const u of p.uv)d[n++]=u;
   d[n++]=p.alpha;d[n++]=p.angle??0;d[n++]=p.vx??0;d[n++]=p.vy??0;
   d[n++]=p.born??0;d[n++]=p.life??0;d[n++]=p.gravity??0;d[n++]=p.spin??0;
  }
  if(!n)return;gl.useProgram(this.spriteProgram);gl.bindVertexArray(this.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,this.stream);const bytes=n*4;if(this.streamOffset+bytes>this.streamCapacity){this.streamCapacity=Math.max(this.streamCapacity,bytes*4);this.streamOffset=0;gl.bufferData(gl.ARRAY_BUFFER,this.streamCapacity,gl.STREAM_DRAW);}
  for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,STRIDE*4,this.streamOffset+i*16);gl.vertexAttribDivisor(i,1);}
  gl.bufferSubData(gl.ARRAY_BUFFER,this.streamOffset,d,0,n);this.streamOffset+=bytes;gl.uniform2f(this.size,this.logicalW,this.logicalH);gl.uniform1f(this.time,now);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.atlas.texture);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n/STRIDE);this.stats.draws++;this.stats.instances+=n/STRIDE;this.stats.uploads+=n*4;
 }
 // Exactly one retained damage target; merge dirty regions into one scissor.
 // Repaint all intersecting stamps in their original order, not historical strokes.
 updateDamage(items:readonly Sprite[],region?:Bounds,orderedPaint?:()=>void){
  const gl=this.gl,b=region??{x:0,y:0,w:this.logicalW,h:this.logicalH};gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);gl.viewport(0,0,this.width,this.height);
  const l=Math.max(0,Math.floor(b.x*this.width/this.logicalW)),r=Math.min(this.width,Math.ceil((b.x+b.w)*this.width/this.logicalW)),top=Math.max(0,Math.floor(b.y*this.height/this.logicalH)),bottom=Math.min(this.height,Math.ceil((b.y+b.h)*this.height/this.logicalH));
  if(r>l&&bottom>top){gl.enable(gl.SCISSOR_TEST);gl.scissor(l,this.height-bottom,r-l,bottom-top);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);if(orderedPaint)orderedPaint();else this.draw(items,0,b);gl.disable(gl.SCISSOR_TEST);this.stats.damagePasses++;}
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 get retainedImage(){return this.retained!;}
 present(dynamic:readonly Sprite[],now:number){
  const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.width,this.height);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);
  gl.useProgram(this.copyProgram);gl.bindVertexArray(this.emptyVAO);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.retained!);gl.drawArrays(gl.TRIANGLES,0,3);this.stats.draws++;
  this.draw(dynamic,now);
 }
}
