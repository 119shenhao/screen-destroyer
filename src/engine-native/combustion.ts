import {program} from './renderer.ts';
import {damageRegions} from './dirty-regions.ts';
import type {NativeScene} from './scene.ts';
import {NativeJets,type Jet} from './jets.ts';
import {EffectSprites,type EffectStamp} from './effect-sprites.ts';
import {combustionNoise,fireEnvelope,type FireParticle} from '../fire-particles.ts';
import {renderSize} from '../resolution.ts';
const sources=new WeakMap<HTMLElement,Map<string,readonly FireParticle[]>>();
export function collectFire(game:HTMLElement,key:string,particles:readonly FireParticle[]){let map=sources.get(game);if(!map){map=new Map();sources.set(game,map);}map.set(key,particles);}
const vertex=`#version 300 es
layout(location=0) in vec4 pose;layout(location=1) in vec4 params;
uniform vec2 size;uniform bool ember;out vec2 q;out vec4 v;
void main(){q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1))*2.-1.;
 vec2 p=q*pose.zw;if(ember){float c=cos(params.w),s=sin(params.w);p=vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
 p+=pose.xy;gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);v=params;}`;
const fieldFragment=`#version 300 es
precision highp float;in vec2 q;in vec4 v;uniform float encode;uniform bool ember;out vec4 color;
void main(){if(ember){float alpha=v.x*(1.-smoothstep(.75,1.,abs(q.x)));vec3 tint=mix(vec3(1.,.86,.57),vec3(.72,.30,.08),step(.4,v.y));color=vec4(tint*alpha,alpha);return;}
 float z=max(0.,1.-dot(q,q)),m=z*z*v.x*.91*encode;color=vec4(m,m*v.y,m*v.z,0.);}`;
const quad=`#version 300 es
out vec2 uv;void main(){uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(uv*2.-1.,0.,1.);}`;
const shade=`#version 300 es
precision highp float;in vec2 uv;uniform sampler2D field;uniform sampler2D noiseTex;uniform vec2 size;uniform float clock;uniform float encode;out vec4 color;
float sm(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
float ns(vec2 p){return texture(noiseTex,(p+.5)/128.).r;}
vec3 ramp(float h){vec3 c[6]=vec3[6](vec3(105,13,3),vec3(206,43,5),vec3(255,100,12),vec3(255,174,52),vec3(255,226,141),vec3(255,248,216));float p=clamp(h,0.,1.)*5.;int i=int(floor(p));return mix(c[i],c[min(i+1,5)],fract(p))/255.;}
void main(){vec3 f=texture(field,uv).rgb/encode;float m=f.x;if(m<.012){color=vec4(0.);return;}
 vec2 p=vec2(uv.x,1.-uv.y)*size;float swirl=sin(p.y*.17+clock*6.)*5.;
 float n=ns(vec2(p.x*.92+swirl,p.y*1.1+clock*47.)),fine=ns(vec2(p.x*1.8,p.y*1.9+clock*76.));
 float height=clamp((f.z/m*size.y-p.y)/68.,0.,1.);
 float threshold=.12+height*.07+(n-.48)*.44+(fine-.5)*.14,flame=max(0.,m-threshold),a=sm(flame/.62)*(.93-height*.31);
 float hot=sm((m-.32)/.82)*sm((fine-.30)/.56)*(1.-height*.52);float temp=clamp(f.y/m*.83+min(.16,flame*.06)+(n-.5)*.23-height*.10+hot*.09,0.,1.);
 vec3 rgb=ramp(temp);rgb=mix(rgb,vec3(1.,.965,.83),hot*.22);color=vec4(rgb*a,a);
}`;
const copy=`#version 300 es
precision mediump float;in vec2 uv;uniform sampler2D image;out vec4 color;void main(){color=texture(image,uv);}`;
class Combustion{
 private gl:WebGL2RenderingContext;private field:WebGLProgram;private shade:WebGLProgram;private copy:WebGLProgram;private vao:WebGLVertexArrayObject;private quad:WebGLVertexArrayObject;
 private buffer:WebGLBuffer;private data=new Float32Array(4096*8);private capacity=0;private n=0;private offset=0;
 private density:WebGLTexture;private colored:WebGLTexture;private noise:WebGLTexture;private densityFbo:WebGLFramebuffer;private colorFbo:WebGLFramebuffer;private w=0;private h=0;private encode=1;
 private fieldSize:WebGLUniformLocation|null;private fieldEncode:WebGLUniformLocation|null;private fieldEmber:WebGLUniformLocation|null;private shadeSize:WebGLUniformLocation|null;private shadeClock:WebGLUniformLocation|null;private shadeEncode:WebGLUniformLocation|null;
 private fireTiles=new Set<string>();private arrays:(readonly FireParticle[])[]=[];
 visible=false;private jets?:NativeJets;private effects?:EffectSprites;
 private canvas:HTMLCanvasElement;
 constructor(canvas:HTMLCanvasElement,gl:WebGL2RenderingContext){this.canvas=canvas;this.gl=gl;
  this.field=program(gl,vertex,fieldFragment);this.shade=program(gl,quad,shade);this.copy=program(gl,quad,copy);
  this.fieldSize=gl.getUniformLocation(this.field,'size');this.fieldEncode=gl.getUniformLocation(this.field,'encode');this.fieldEmber=gl.getUniformLocation(this.field,'ember');this.shadeSize=gl.getUniformLocation(this.shade,'size');this.shadeClock=gl.getUniformLocation(this.shade,'clock');this.shadeEncode=gl.getUniformLocation(this.shade,'encode');
  this.vao=gl.createVertexArray()!;this.quad=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);this.capacity=this.data.byteLength*4;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);
  for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(i,1);}
  this.density=gl.createTexture()!;this.colored=gl.createTexture()!;this.noise=gl.createTexture()!;this.densityFbo=gl.createFramebuffer()!;this.colorFbo=gl.createFramebuffer()!;
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.noise);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,128,128,0,gl.RED,gl.UNSIGNED_BYTE,Uint8Array.from(combustionNoise(),x=>Math.round(x*255)));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
  gl.useProgram(this.shade);gl.uniform1i(gl.getUniformLocation(this.shade,'field'),0);gl.uniform1i(gl.getUniformLocation(this.shade,'noiseTex'),1);gl.useProgram(this.copy);gl.uniform1i(gl.getUniformLocation(this.copy,'image'),0);gl.activeTexture(gl.TEXTURE0);
  canvas.dataset.renderer='native-shared-combustion';
 }
 private allocate(tex:WebGLTexture,fbo:WebGLFramebuffer,w:number,h:number,half:boolean){
  const gl=this.gl;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,half?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,half?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);return gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
 }
 private resize(w:number,h:number){
  if(this.w===w&&this.h===h)return;const gl=this.gl;this.w=w;this.h=h;let half=!!gl.getExtension('EXT_color_buffer_float');
  if(!this.allocate(this.density,this.densityFbo,w,h,half)){half=false;if(!this.allocate(this.density,this.densityFbo,w,h,false))throw Error('combustion density framebuffer');}
  this.encode=half?1:.125;if(!this.allocate(this.colored,this.colorFbo,w,h,false))throw Error('combustion color framebuffer');this.canvas.dataset.fieldFormat=half?'rgba16f':'rgba8';
 }
 private push(x:number,y:number,rx:number,ry:number,a:number,b:number,c:number,d:number){if(this.n+8>this.data.length){const v=new Float32Array(this.data.length*2);v.set(this.data);this.data=v;}const i=this.n;this.data[i]=x;this.data[i+1]=y;this.data[i+2]=rx;this.data[i+3]=ry;this.data[i+4]=a;this.data[i+5]=b;this.data[i+6]=c;this.data[i+7]=d;this.n+=8;}
 private batch(w:number,h:number,ember:boolean){if(!this.n)return;const gl=this.gl;gl.useProgram(this.field);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  // Orphan once per submission, never overwrite storage queued for density.
  const bytes=this.n*4;if(this.capacity<bytes||this.offset+bytes>this.capacity){this.capacity=Math.max(this.capacity,bytes*4);this.offset=0;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.STREAM_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,this.offset,this.data,0,this.n);for(let i=0;i<2;i++)gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,this.offset+i*16);this.offset+=bytes;
  gl.uniform2f(this.fieldSize,w,h);gl.uniform1f(this.fieldEncode,this.encode);gl.uniform1i(this.fieldEmber,Number(ember));gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.n/8);
 }
 draw(groups:Iterable<readonly FireParticle[]>,clock:number,cssW:number,cssH:number,jet?:Jet,stamps:readonly EffectStamp[]=[],targetW=1,targetH=1){
  const gl=this.gl,arrays=this.arrays;arrays.length=0;let count=0;for(const a of groups){arrays.push(a);count+=a.length;}
  if(!count&&!jet&&!stamps.length){this.canvas.dataset.fireShadePixels='0';this.canvas.dataset.fireShadeRegions='0';this.visible=false;this.canvas.dataset.gpuBlobs='0';this.canvas.dataset.gpuEmbers='0';this.canvas.dataset.nativeJet='';this.canvas.dataset.nativeEffectInstances='0';return;}
  this.visible=true;const s=cssW/390,H=cssH/s,W=390;
  const drawJet=()=>{if(jet){this.jets??=new NativeJets(gl);this.jets.draw(jet,W,H);this.canvas.dataset.nativeJet=jet.kind;}else this.canvas.dataset.nativeJet='';if(stamps.length){this.effects??=new EffectSprites(gl);this.effects.draw(stamps,W,H);}this.canvas.dataset.nativeEffectInstances=String(stamps.length);};
  if(!count){this.canvas.dataset.fireShadePixels='0';this.canvas.dataset.fireShadeRegions='0';gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,targetW,targetH);gl.disable(gl.SCISSOR_TEST);drawJet();this.canvas.dataset.gpuBlobs='0';this.canvas.dataset.gpuEmbers='0';return;}
  // The original Canvas combustion raster was one pixel per logical unit.
  // Shade at that same sampling density, not at high-DPR output resolution.
  this.resize(W,Math.max(1,Math.round(H)));this.n=0;const tiles=this.fireTiles;tiles.clear();let l=W,top=H,r=0,b=0;
  for(const a of arrays)for(const p of a){if(p.ember)continue;const u=p.age/p.life,k=Math.max(0,Math.min(1,(u-.62)/.38)),rad=p.size/s*(.75+u*.65)*(1-.46*k*k*(3-2*k)),ry=rad*(1.55+u*.45),x=p.x/s,y=p.y/s,alpha=fireEnvelope(u);if(alpha<=0||x+rad<0||x-rad>W||y+ry<0||y-ry>H)continue;this.push(x,y,rad,ry,alpha,1-u*.82,p.oy/s/H,0);l=Math.min(l,x-rad);r=Math.max(r,x+rad);top=Math.min(top,y-ry);b=Math.max(b,y+ry);for(let ty=Math.max(0,Math.floor((y-ry-4)/32));ty<=Math.min(Math.ceil(H/32)-1,Math.floor((y+ry+4)/32));ty++)for(let tx=Math.max(0,Math.floor((x-rad-4)/32));tx<=Math.min(Math.ceil(W/32)-1,Math.floor((x+rad+4)/32));tx++)tiles.add(tx+':'+ty);}
  const blobs=this.n/8,x0=Math.max(0,Math.floor(l)-4),x1=Math.min(this.w,Math.ceil(r)+4),y0=Math.max(0,Math.floor((1-b/H)*this.h)-4),y1=Math.min(this.h,Math.ceil((1-top/H)*this.h)+4);
  let pixels=0,passes=0;gl.disable(gl.SCISSOR_TEST);
  if(blobs&&x1>x0&&y1>y0){
   const box=[{x:x0,y:y0,w:x1-x0,h:y1-y0}],rects=damageRegions(tiles,32,W,H).map(q=>{const L=Math.floor(q.x*this.w/W),R=Math.floor((q.x+q.w)*this.w/W),B=Math.floor((1-(q.y+q.h)/H)*this.h),T=Math.floor((1-q.y/H)*this.h);return{x:L,y:B,w:R-L,h:T-B};}).filter(q=>q.w>0&&q.h>0);
   const area=rects.reduce((n,q)=>n+q.w*q.h,0),full=box[0].w*box[0].h,regions=rects.length>0&&rects.length<=8&&area<full*.75?rects:box;
   gl.bindFramebuffer(gl.FRAMEBUFFER,this.densityFbo);gl.viewport(0,0,this.w,this.h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE);this.batch(W,H,false);
   gl.bindFramebuffer(gl.FRAMEBUFFER,this.colorFbo);gl.viewport(0,0,this.w,this.h);gl.clear(gl.COLOR_BUFFER_BIT);gl.disable(gl.BLEND);gl.useProgram(this.shade);gl.bindVertexArray(this.quad);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.density);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.noise);gl.uniform2f(this.shadeSize,W,H);gl.uniform1f(this.shadeClock,clock);gl.uniform1f(this.shadeEncode,this.encode);
   gl.enable(gl.SCISSOR_TEST);for(const q of regions){gl.scissor(q.x,q.y,q.w,q.h);gl.drawArrays(gl.TRIANGLES,0,3);pixels+=q.w*q.h;passes++;}
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,targetW,targetH);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(this.copy);gl.bindVertexArray(this.quad);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.colored);
   for(const q of regions){const X=Math.floor(q.x*targetW/this.w),Y=Math.floor(q.y*targetH/this.h),R=Math.floor((q.x+q.w)*targetW/this.w),B=Math.floor((q.y+q.h)*targetH/this.h);gl.scissor(X,Y,R-X,B-Y);gl.drawArrays(gl.TRIANGLES,0,3);}
  }
  this.canvas.dataset.fireShadePixels=String(pixels);this.canvas.dataset.fireShadeRegions=String(passes);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,targetW,targetH);gl.disable(gl.SCISSOR_TEST);
  this.n=0;for(const a of arrays)for(const p of a){if(!p.ember)continue;const dx=p.vx*.015/s,dy=p.vy*.015/s;this.push(p.x/s-dx*.5,p.y/s-dy*.5,Math.max(.25,p.size/s*.5),Math.max(.25,Math.hypot(dx,dy)*.5),fireEnvelope(p.age/p.life)*.82,p.age/p.life,0,Math.atan2(-dx,dy));}
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);this.batch(W,H,true);gl.disable(gl.BLEND);this.canvas.dataset.gpuBlobs=String(blobs);this.canvas.dataset.gpuEmbers=String(this.n/8);drawJet();
 }
}
const renderers=new WeakMap<HTMLCanvasElement,Combustion>();
export function renderSharedFire(game:HTMLElement,canvas:HTMLCanvasElement,t:number,w:number,h:number,jet:Jet|undefined,stamps:readonly EffectStamp[],host:NativeScene){
 const map=sources.get(game);if(!map)return;let renderer=renderers.get(canvas);
 if(!jet&&!stamps.length&&![...map.values()].some(p=>p.length)){
  if(renderer?.visible)renderer.draw(map.values(),t,w,h);
  host.setEffects(undefined);return;
 }
 if(!renderer){renderer=new Combustion(canvas,host.gl);renderers.set(canvas,renderer);}
 const current=renderer;host.setEffects((_gl,tw,th)=>current.draw(map.values(),t,w,h,jet,stamps,tw,th));
}
