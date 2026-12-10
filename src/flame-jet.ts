// Cosmetic, directional fire texture. Independent of impact combustion and damage.
// Fixed-size CPU raster; no per-frame gradients, canvas readbacks or growing particle lists.
export const JET_WIDTH=176,JET_HEIGHT=64,JET_HZ=30;
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(v:number)=>{v=clamp(v);return v*v*(3-2*v);};
const N=64,noise=new Float32Array(N*N);
let seed=17431;
for(let i=0;i<noise.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;noise[i]=seed/4294967296;}
function sample(x:number,y:number){
 const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy);
 const a=(ix&63)+(iy&63)*N,b=((ix+1)&63)+(iy&63)*N,c=(ix&63)+((iy+1)&63)*N,d=((ix+1)&63)+((iy+1)&63)*N;
 return (noise[a]+(noise[b]-noise[a])*fx)*(1-fy)+(noise[c]+(noise[d]-noise[c])*fx)*fy;
}
const colors=[[91,16,4],[191,40,5],[249,89,9],[255,157,37],[255,218,113],[255,247,213]];
// Texture coordinates point away from the muzzle. Advect noise downstream, with
// a tight luminous root, asymmetric rolling folds, and fragmented cooler edges.
export function renderFlameJet(pixels:Uint8ClampedArray,time:number,length:number){
 const span=clamp(length,12,1000),width=JET_WIDTH,height=JET_HEIGHT;
 for(let x=0;x<width;x++){
  const u=x/(width-1),distance=u*span,flow=distance*.044-time*19;
  const taper=smooth((1-u)/.19);
  const center=(sample(flow*.72,11.3)-.5)*(.06+.28*u)+(sample(flow*1.15,32.7)-.5)*.12*u;
  const radius=(.12+.68*Math.pow(u,.64))*(.78+.38*sample(flow*.83,5.2))*(.48+.52*taper);
  const axial=smooth(u/.022)*(1-smooth((u-.87)/.13));
  for(let y=0;y<height;y++){
   const i=(y*width+x)*4,v=(y+.5)/height*2-1;
   const lateral=(v-center)/radius;
   if(Math.abs(lateral)>1.42||axial<=0){pixels[i+3]=0;continue;}
   const n=sample(flow+v*2.8,v*5.2+time*2.2);
   const fine=sample(flow*2.6+v*4.8,v*13.1-time*4);
   const fold=sample(flow*1.4-v*2.3,v*8.4+6.1);
   const density=1-Math.abs(lateral)+(.7*n+.3*fine-.5)*(.36+.8*u);
   const broken=smooth((density-.025)/.44);
   const alpha=broken*axial*(.97-.20*u)*(.78+.22*fold);
   if(alpha<.004){pixels[i+3]=0;continue;}
   const heat=clamp(.24+.55*(1-Math.min(1,Math.abs(lateral)))+.17*(1-u)+(n-.5)*.43+(fine-.5)*.17-(1-fold)*.12);
   const h=heat*(colors.length-1),lo=Math.floor(h),hi=Math.min(lo+1,colors.length-1),f=h-lo;
   for(let k=0;k<3;k++)pixels[i+k]=colors[lo][k]+(colors[hi][k]-colors[lo][k])*f;
   pixels[i+3]=Math.round(alpha*255);
  }
 }
}
export class FlameJet{
 private canvas?:HTMLCanvasElement;
 private ctx?:CanvasRenderingContext2D;
 private frame?:ImageData;
 private last=-Infinity;
 private length=0;
 draw(c:CanvasRenderingContext2D,x:number,y:number,targetX:number,targetY:number,t:number){
  const dx=targetX-x,dy=targetY-y,d=Math.hypot(dx,dy);
  if(d<1)return;
  if(!this.canvas){
   this.canvas=document.createElement('canvas');this.canvas.width=JET_WIDTH;this.canvas.height=JET_HEIGHT;
   this.ctx=this.canvas.getContext('2d')??undefined;
   this.frame=this.ctx?.createImageData(JET_WIDTH,JET_HEIGHT);
  }
  if(!this.ctx||!this.frame)return;
  if(t<this.last||t-this.last>=1/JET_HZ||Math.abs(d-this.length)>24){
   renderFlameJet(this.frame.data,t,d);
   this.ctx.putImageData(this.frame,0,0);this.last=t;this.length=d;
  }
  const halfWidth=clamp(13+d*.085,16,38);
  c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));c.imageSmoothingEnabled=true;
  c.drawImage(this.canvas,0,-halfWidth,d+Math.min(10,d*.06),halfWidth*2);
  c.restore();
 }
 reset(){this.last=-Infinity;this.length=0;}
}

/** Draw the same advected flame field directly into the shared GPU fire layer. */
export class GPUFlameJet{
 private gl:WebGL2RenderingContext;private program:WebGLProgram;private vao:WebGLVertexArrayObject;private tex:WebGLTexture;
 private size:WebGLUniformLocation|null;private pose:WebGLUniformLocation|null;private shape:WebGLUniformLocation|null;
 constructor(layer:HTMLCanvasElement,context?:WebGL2RenderingContext){
  const gl=context??layer.getContext('webgl2');if(!gl)throw Error('WebGL2 required for flame jet');this.gl=gl;
  const compile=(type:number,src:string)=>{const sh=gl.createShader(type)!;gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh)||'Jet shader failed');return sh;};
  const vs=compile(gl.VERTEX_SHADER,`#version 300 es
  uniform vec2 size;uniform vec4 pose;uniform vec4 shape;out vec2 uv;
  void main(){
   uv=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));
   vec2 p=vec2(uv.x*shape.x,(uv.y*2.-1.)*shape.y);
   vec2 world=pose.xy+vec2(p.x*pose.z-p.y*pose.w,p.x*pose.w+p.y*pose.z);
   gl_Position=vec4(world.x/size.x*2.-1.,1.-world.y/size.y*2.,0.,1.);
  }`);
  const fs=compile(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;
  uniform vec4 shape;uniform sampler2D noiseTex;in vec2 uv;out vec4 color;
  float smooth01(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
  float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture(noiseTex,(i+f+.5)/64.).r;}
  vec3 ramp(float heat){
   vec3 c[6]=vec3[6](vec3(91,16,4),vec3(191,40,5),vec3(249,89,9),vec3(255,157,37),vec3(255,218,113),vec3(255,247,213));
   float h=clamp(heat,0.,1.)*5.;int i=int(floor(h));return mix(c[i],c[min(i+1,5)],fract(h))/255.;
  }
  void main(){
   float u=uv.x,v=uv.y*2.-1.,t=shape.w,flow=u*clamp(shape.z,12.,1000.)*.044-t*19.;
   float taper=smooth01((1.-u)/.19);
   float center=(ns(vec2(flow*.72,11.3))-.5)*(.06+.28*u)+(ns(vec2(flow*1.15,32.7))-.5)*.12*u;
   float radius=(.12+.68*pow(u,.64))*(.78+.38*ns(vec2(flow*.83,5.2)))*(.48+.52*taper);
   float axial=smooth01(u/.022)*(1.-smooth01((u-.87)/.13)),lateral=(v-center)/radius;
   if(abs(lateral)>1.42||axial<=0.){color=vec4(0.);return;}
   float n=ns(vec2(flow+v*2.8,v*5.2+t*2.2));
   float fine=ns(vec2(flow*2.6+v*4.8,v*13.1-t*4.));
   float fold=ns(vec2(flow*1.4-v*2.3,v*8.4+6.1));
   float density=1.-abs(lateral)+(.7*n+.3*fine-.5)*(.36+.8*u);
   float a=smooth01((density-.025)/.44)*axial*(.97-.20*u)*(.78+.22*fold);
   float heat=clamp(.24+.55*(1.-min(1.,abs(lateral)))+.17*(1.-u)+(n-.5)*.43+(fine-.5)*.17-(1.-fold)*.12,0.,1.);
   color=vec4(ramp(heat)*a,a);
  }`);
  const p=gl.createProgram()!;gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Jet program link failed');
  gl.deleteShader(vs);gl.deleteShader(fs);this.program=p;this.vao=gl.createVertexArray()!;this.tex=gl.createTexture()!;
  this.size=gl.getUniformLocation(p,'size');this.pose=gl.getUniformLocation(p,'pose');this.shape=gl.getUniformLocation(p,'shape');
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,N,N,0,gl.RED,gl.UNSIGNED_BYTE,Uint8Array.from(noise,n=>Math.round(n*255)));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
  gl.useProgram(p);gl.uniform1i(gl.getUniformLocation(p,'noiseTex'),2);gl.activeTexture(gl.TEXTURE0);
 }
 draw(x:number,y:number,targetX:number,targetY:number,t:number,w:number,h:number){
  const dx=targetX-x,dy=targetY-y,d=Math.hypot(dx,dy);if(d<1)return false;
  const gl=this.gl;gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.tex);
  gl.uniform2f(this.size,w,h);gl.uniform4f(this.pose,x,y,dx/d,dy/d);
  gl.uniform4f(this.shape,d+Math.min(10,d*.06),clamp(13+d*.085,16,38),d,t);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disable(gl.BLEND);gl.activeTexture(gl.TEXTURE0);
  return true;
 }
}

/** Instanced soft radial particles for smoke, steam and residual heat. */
export class GPUWeaponPuffs{
 private gl:WebGL2RenderingContext;
 private program:WebGLProgram;private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;
 private size:WebGLUniformLocation|null;private data=new Float32Array(2048);private count=0;private capacity=0;
 constructor(layer:HTMLCanvasElement,context?:WebGL2RenderingContext){
  const gl=context??layer.getContext('webgl2');if(!gl)throw Error('WebGL2 required for weapon particles');this.gl=gl;
  const compile=(type:number,src:string)=>{const sh=gl.createShader(type)!;gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh)||'Particle shader failed');return sh;};
  const vs=compile(gl.VERTEX_SHADER,`#version 300 es
  layout(location=0) in vec4 box;layout(location=1) in vec4 tint;
  uniform vec2 size;out vec2 uv;out vec4 v;
  void main(){
   uv=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1))*2.-1.;
   vec2 pos=box.xy+uv*box.zw;
   gl_Position=vec4(pos.x/size.x*2.-1.,1.-pos.y/size.y*2.,0.,1.);v=tint;
  }`);
  const fs=compile(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;in vec2 uv;in vec4 v;out vec4 color;
  void main(){float a=v.a*max(0.,1.-length(uv));color=vec4(v.rgb*a,a);}
  `);
  const p=gl.createProgram()!;gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Particle program link failed');
  gl.deleteShader(vs);gl.deleteShader(fs);this.program=p;this.size=gl.getUniformLocation(p,'size');
  this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;
  gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(i,1);}
 }
 begin(){this.count=0;}
 add(x:number,y:number,r:number,kind:'heat'|'smoke'|'steam',alpha:number){
  if(alpha<=0||r<=0)return;
  const i=this.count*8;if(i+8>this.data.length){const next=new Float32Array(this.data.length*2);next.set(this.data);this.data=next;}
  const tint=kind==='heat'?[255,101,20,.7]:kind==='steam'?[226,242,250,.34]:[81,75,69,.32];
  this.data.set([x,y,r,r,tint[0]/255,tint[1]/255,tint[2]/255,tint[3]*alpha],i);this.count++;
 }
 get length(){return this.count;}
 draw(w:number,h:number){
  if(!this.count)return;
  const gl=this.gl;gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  if(this.capacity<this.data.byteLength){this.capacity=this.data.byteLength;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,0,this.data,0,this.count*8);gl.uniform2f(this.size,w,h);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.count);gl.disable(gl.BLEND);
 }
}

/** Shared native mesh for the rectangular metal weapon models. */
export class GPUWeaponModel{
 private gl:WebGL2RenderingContext;private program:WebGLProgram;
 private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;
 private size:WebGLUniformLocation|null;private pose:WebGLUniformLocation|null;private tint:WebGLUniformLocation|null;
 constructor(layer:HTMLCanvasElement,context?:WebGL2RenderingContext){
  const gl=context??layer.getContext('webgl2');if(!gl)throw Error('WebGL2 required for weapon models');this.gl=gl;
  const compile=(type:number,src:string)=>{const sh=gl.createShader(type)!;gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh)||'Weapon model shader failed');return sh;};
  const vs=compile(gl.VERTEX_SHADER,`#version 300 es
  layout(location=0) in vec4 rect;layout(location=1) in vec2 material;
  uniform vec2 size;uniform vec4 pose;out vec2 local;out vec2 extent;out float metalY;flat out vec2 mat;
  void main(){
   vec2 uv=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));
   local=uv*rect.zw;extent=rect.zw;vec2 p=rect.xy+local;metalY=p.y;mat=material;
   vec2 world=pose.xy+vec2(p.x*pose.z-p.y*pose.w,p.x*pose.w+p.y*pose.z);
   gl_Position=vec4(world.x/size.x*2.-1.,1.-world.y/size.y*2.,0.,1.);
  }`);
  const fs=compile(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;in vec2 local;in vec2 extent;in float metalY;flat in vec2 mat;uniform vec3 tint;out vec4 color;
  vec3 metal(float y){
   float k=clamp((y+13.)/28.,0.,1.);
   vec3 a=vec3(195,209,218),b=vec3(86,100,113),c=vec3(39,52,62),d=vec3(17,25,30);
   return (k<.32?mix(a,b,k/.32):k<.75?mix(b,c,(k-.32)/.43):mix(c,d,(k-.75)/.25))/255.;
  }
  void main(){
   vec3 rgb=mat.x<.5?metal(metalY):mat.x<1.5?tint:vec3(21,31,38)/255.;
   float edge=min(min(local.x,extent.x-local.x),min(local.y,extent.y-local.y));
   if(mat.y>.5)rgb=mix(vec3(164,180,190)/255.,rgb,smoothstep(.4,1.1,edge));
   color=vec4(rgb,1.);
  }`);
  const p=gl.createProgram()!;gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Weapon model link failed');
  gl.deleteShader(vs);gl.deleteShader(fs);this.program=p;
  this.size=gl.getUniformLocation(p,'size');this.pose=gl.getUniformLocation(p,'pose');this.tint=gl.getUniformLocation(p,'tint');
  this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  // Original model's drawing order, with optional final fuel/coolant reservoir.
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-94,-13,66,26,0,1,-81,12,15,27,0,1,-88,-8,34,5,1,0,-31,-8,31,16,2,1,-5,-9,5,18,1,0,-59,-23,30,10,1,1]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,24,0);gl.vertexAttribDivisor(0,1);
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,24,16);gl.vertexAttribDivisor(1,1);
 }
 draw(x:number,y:number,angle:number,mode:'laser'|'flamethrower'|'freeze'|'acid',w:number,h:number){
  const gl=this.gl;const rgb=mode==='laser'?[239,87,71]:mode==='flamethrower'?[219,136,58]:mode==='freeze'?[131,217,245]:[167,207,85];
  gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.uniform2f(this.size,w,h);gl.uniform4f(this.pose,x,y,Math.cos(angle),Math.sin(angle));gl.uniform3f(this.tint,rgb[0]/255,rgb[1]/255,rgb[2]/255);
  gl.disable(gl.BLEND);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,mode==='laser'?5:6);
 }
}
