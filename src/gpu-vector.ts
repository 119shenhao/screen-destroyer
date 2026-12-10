// Native vector artwork renderer. Each logical overlay keeps a GPU texture;
// adjacent scene layers share a context and are composited in their old order.
// No Canvas2D raster, readback, or bitmap transfer is used.
import {GPUMesh,rgba,type Point,type Color} from './gpu-mesh.ts';
import {GPUAcidDrops,type AcidDrop} from './gpu-acid-drop.ts';
import {GPUEffectAtlas,type SpriteStamp} from './gpu-effect-atlas.ts';
import {RenderProbe} from './render-probe.ts';
type Matrix=[number,number,number,number,number,number];
const identity=():Matrix=>[1,0,0,1,0,0];
const map=(m:Matrix,x:number,y:number):Point=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
function multiply(a:Matrix,b:Matrix):Matrix{return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];}
function inverse(m:Matrix):Matrix{const d=m[0]*m[3]-m[1]*m[2];return Math.abs(d)<1e-9?identity():[m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];}
function color(s:string):Color{
 if(s==='transparent')return [0,0,0,0];if(s==='white')return [1,1,1,1];if(s==='black')return [0,0,0,1];
 if(s[0]==='#'){let h=s.slice(1);if(h.length===3||h.length===4)h=h.split('').map(c=>c+c).join('');const n=parseInt(h,16);return h.length===8?rgba(n>>>24,n>>>16&255,n>>>8&255,(n&255)/255):rgba(n>>16&255,n>>8&255,n&255);}
 const p=s.match(/rgba?\(([^)]+)\)/);if(p){const [r,g,b,a=1]=p[1].split(',').map(Number);return rgba(r,g,b,Math.max(0,Math.min(1,a)));}return [0,0,0,1];
}
class Gradient implements CanvasGradient{
 readonly kind:2|3;readonly inv:Matrix;readonly ab:number[];readonly radii:number[];
 stops:[number,Color][]=[];
 constructor(kind:2|3,m:Matrix,ab:number[],radii:number[]){this.kind=kind;this.inv=inverse(m);this.ab=ab;this.radii=radii;}
 addColorStop(t:number,c:string){this.stops.push([t,color(c)]);this.stops.sort((a,b)=>a[0]-b[0]);}
}
type Subpath={points:Point[];closed:boolean};
type SmokeItem={x:number;y:number;size:number;alpha:number;stops:[number,string][]};
// Preserve the exact original three-stop premultiplied radial gradient.
class RadialBatch{
 private program:WebGLProgram;private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;private size:WebGLUniformLocation|null;private data=new Float32Array(17*128);private capacity=this.data.byteLength;
 constructor(private gl:WebGL2RenderingContext){
  const compile=(kind:number,source:string)=>{const sh=gl.createShader(kind)!;gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh)||'Radial batch shader failed');return sh;};
  const vs=compile(gl.VERTEX_SHADER,`#version 300 es
  layout(location=0) in vec4 box;layout(location=1) in vec4 a;layout(location=2) in vec4 b;layout(location=3) in vec4 c;layout(location=4) in float mid;uniform vec2 size;out vec2 uv;out vec4 ca;out vec4 cb;out vec4 cc;out float m;
  void main(){uv=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1))*2.-1.;vec2 p=box.xy+uv*box.zw;gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);ca=a;cb=b;cc=c;m=mid;}`);
  const fs=compile(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;in vec2 uv;in vec4 ca;in vec4 cb;in vec4 cc;in float m;out vec4 outColor;
  void main(){float t=clamp((length(uv)-.03125)/.96875,0.,1.);outColor=t<m?mix(ca,cb,t/max(.00001,m)):mix(cb,cc,(t-m)/max(.00001,1.-m));}`);
  const p=gl.createProgram()!;gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Radial batch link failed');this.program=p;this.size=gl.getUniformLocation(p,'size');this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);for(let i=0;i<5;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===4?1:4,gl.FLOAT,false,68,i*16);gl.vertexAttribDivisor(i,1);}
 }
 draw(items:SmokeItem[],m:Matrix,w:number,h:number){const gl=this.gl;let n=0;for(const p of items){if(p.size<=0||p.alpha<=0)continue;const [x,y]=map(m,p.x,p.y),rx=p.size*.5*m[0],ry=p.size*.5*m[3];if(x+rx<=0||x-rx>=w||y+ry<=0||y-ry>=h)continue;if(n+17>this.data.length){const next=new Float32Array(this.data.length*2);next.set(this.data);this.data=next;}this.data.set([x,y,rx,ry],n);for(let i=0;i<3;i++){const c=color(p.stops[i][1]),a=c[3]*p.alpha;this.data.set([c[0]*a,c[1]*a,c[2]*a,a],n+4+i*4);}this.data[n+16]=p.stops[1][0];n+=17;}
  if(!n)return;gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);if(this.capacity<this.data.byteLength){this.capacity=this.data.byteLength;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,0,this.data,0,n);gl.uniform2f(this.size,w,h);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n/17);
 }
}
type DirtyRect=[number,number,number,number];
type Target={layer:HTMLCanvasElement;tex:WebGLTexture;fbo:WebGLFramebuffer;w:number;h:number;valid:boolean;order:number;contentVisible?:boolean;hiddenSince?:number;stencil?:WebGLRenderbuffer};
class Group{
 readonly host:HTMLCanvasElement;readonly gl:WebGL2RenderingContext;readonly mesh:GPUMesh;readonly smoke:RadialBatch;readonly acid:GPUAcidDrops;
 private stencils=new Map<string,WebGLRenderbuffer>();private visibleKey='';private program:WebGLProgram;private vao:WebGLVertexArrayObject;private rectUniform:WebGLUniformLocation|null;private imageUniform:WebGLUniformLocation|null;
 atlas?:GPUEffectAtlas;atlasFailed=false;readonly probe?:RenderProbe;
 private targets:Target[]=[];private active?:Target;private dirty=true;
 private staticTex:WebGLTexture;private staticFbo:WebGLFramebuffer;private staticW=0;private staticH=0;private staticDirty=true;private staticKey='';private staticFull=true;private staticRegion?:DirtyRect;
 private callbacks=new Map<number,FrameRequestCallback>();private nextFrame=1;private raf=0;private running=false;
 constructor(private game:HTMLElement){
  // One viewport surface. Scene-local textures get the game's CSS shake transform at composition; viewport shards do not.
  const host=document.createElement('canvas');host.id='gpu-weapon-group-0';host.dataset.gpuGroup='0';host.dataset.renderer='webgl2';host.setAttribute('aria-hidden','true');Object.assign(host.style,{position:'fixed',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'3'});document.body.append(host);
  host.addEventListener('webglcontextlost',e=>{e.preventDefault();host.style.visibility='hidden';game.querySelector('#screen')?.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));});
  const gl=host.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,preserveDrawingBuffer:true});if(!gl)throw Error('WebGL2 required for weapon group');
  this.host=host;this.gl=gl;if(new URLSearchParams(location.search).get('perf')==='1')this.probe=new RenderProbe(gl,host);this.mesh=new GPUMesh(gl);this.smoke=new RadialBatch(gl);this.acid=new GPUAcidDrops(gl);this.staticTex=gl.createTexture()!;this.staticFbo=gl.createFramebuffer()!;
  const compile=(type:number,src:string)=>{const s=gl.createShader(type)!;gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'Weapon compositor shader failed');return s;};
  const vs=compile(gl.VERTEX_SHADER,`#version 300 es
  out vec2 uv;uniform vec4 rect;void main(){uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4((rect.xy+uv*rect.zw)*2.-1.,0.,1.);}`);
  const fs=compile(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;in vec2 uv;uniform sampler2D image;out vec4 color;void main(){if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))discard;color=texture(image,uv);}`);
  const p=gl.createProgram()!;gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Weapon compositor link failed');
  this.program=p;this.vao=gl.createVertexArray()!;this.rectUniform=gl.getUniformLocation(p,'rect');this.imageUniform=gl.getUniformLocation(p,'image');
  this.prewarm();
 }
 // Submit representative shader work into a disposable tiny offscreen surface.
 // No GPU readback, finish() stall, visible pixels, or full-size texture allocation.
 private prewarm(){
  const gl=this.gl,tex=gl.createTexture(),fbo=gl.createFramebuffer();if(!tex||!fbo){if(tex)gl.deleteTexture(tex);if(fbo)gl.deleteFramebuffer(fbo);return;}
  try{
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,8,8,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)return;
   const mesh=this.mesh,m=[1,0,0,1,0,0],stops:[number,Color][]=[[0,[1,1,1,1]],[1,[0,0,0,0]]];
   mesh.begin(8,8,8,8,true);mesh.rect(0,0,8,8,[1,1,1,1]);mesh.flush();
   for(const mode of [2,3] as const){mesh.gradient(mode,m,[4,4,4,4],[0,4],stops);mesh.rect(0,0,8,8,[1,1,1,1]);mesh.solid();}
   for(const mode of [4,5,6,7,8]){mesh.effect(mode,m,[0,0,8,8],[1,0,1,0]);mesh.rect(0,0,8,8,[1,1,1,1]);mesh.solid();}
   this.smoke.draw([{x:4,y:4,size:8,alpha:1,stops:[[0,'rgba(255,255,255,1)'],[.5,'rgba(128,128,128,.5)'],[1,'rgba(0,0,0,0)']]}], [1,0,0,1,0,0],8,8);
   this.acid.draw([{x:4,y:4,w:4,h:6,angle:0,ox:-2,oy:-3,alpha:1}],[1,0,0,1,0,0],8,8,false);
   this.host.dataset.prewarm='submitted';
  }finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,null);gl.deleteFramebuffer(fbo);gl.deleteTexture(tex);}
 }
 add(layer:HTMLCanvasElement,order:number):Target{
  const target={layer,tex:this.gl.createTexture()!,fbo:this.gl.createFramebuffer()!,w:0,h:0,valid:false,order};
  this.targets.push(target);if(layer.id==='screen')layer.style.opacity='0';else layer.style.visibility='hidden';layer.dataset.renderer='webgl2';layer.dataset.gpuGroup=this.host.id;return target;
 }
 bind(t:Target,partial=false){
  if(this.active)this.mesh.flush();
  const gl=this.gl,w=t.layer.width,h=t.layer.height;
  if(w<1||h<1)throw Error('Invalid weapon target size');
  gl.disable(gl.SCISSOR_TEST);gl.disable(gl.STENCIL_TEST);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.colorMask(true,true,true,true);gl.bindFramebuffer(gl.FRAMEBUFFER,t.fbo);
  const resized=w!==t.w||h!==t.h,wasValid=t.valid;
  if(resized){t.w=w;t.h=h;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t.tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.tex,0);}
  // Reuse a stencil per size instead of reallocating on each layer switch.
  const key=w+':'+h;let stencil=this.stencils.get(key);if(!stencil){stencil=gl.createRenderbuffer()!;gl.bindRenderbuffer(gl.RENDERBUFFER,stencil);gl.renderbufferStorage(gl.RENDERBUFFER,gl.STENCIL_INDEX8,w,h);this.stencils.set(key,stencil);}
  if(t.stencil!==stencil||resized){const old=t.stencil;gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.STENCIL_ATTACHMENT,gl.RENDERBUFFER,stencil);t.stencil=stencil;if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Weapon target framebuffer incomplete');if(old&&old!==stencil&&!this.targets.some(target=>target.stencil===old)){for(const [k,v] of this.stencils)if(v===old){this.stencils.delete(k);break;}gl.deleteRenderbuffer(old);}}
  // Stencil is cleared on demand by rebuildClips, not on every target bind.
  this.mesh.begin(w,h,w,h,resized||!t.valid);t.valid=true;this.active=t;this.dirty=true;if(t.order<=60){this.staticDirty=true;if(!partial||resized||!wasValid)this.staticFull=true;}
 }
 markRegion(t:Target,l:number,top:number,r:number,bottom:number){if(t.order>60||this.staticFull)return;const rect:DirtyRect=[Math.max(0,(l-2)/t.w),Math.max(0,(top-2)/t.h),Math.min(1,(r+2)/t.w),Math.min(1,(bottom+2)/t.h)];if(rect[2]<=rect[0]||rect[3]<=rect[1])return;const old=this.staticRegion;this.staticRegion=old?[Math.min(old[0],rect[0]),Math.min(old[1],rect[1]),Math.max(old[2],rect[2]),Math.max(old[3],rect[3])]:rect;}
 finish(){if(this.active){this.mesh.flush();this.active=undefined;}}
 requestFrame(callback:FrameRequestCallback){const id=this.nextFrame++;this.callbacks.set(id,callback);if(!this.raf)this.raf=requestAnimationFrame(this.tick);return id;}
 cancelFrame(id:number){this.callbacks.delete(id);if(!this.callbacks.size&&this.raf){cancelAnimationFrame(this.raf);this.raf=0;}}
 private tick=(ms:number)=>{this.probe?.begin(ms);this.raf=0;this.running=true;const ids=[...this.callbacks.keys()];try{for(const id of ids){const callback=this.callbacks.get(id);if(callback){this.callbacks.delete(id);callback(ms);}}}finally{this.running=false;this.present();this.probe?.end();}};
 requestPresent(){if(!this.running)this.present();}
 private setupComposite(framebuffer:WebGLFramebuffer|null,w:number,h:number,region?:DirtyRect){const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);gl.viewport(0,0,w,h);gl.disable(gl.STENCIL_TEST);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.colorMask(true,true,true,true);gl.clearColor(0,0,0,0);if(region){const l=Math.max(0,Math.floor(region[0]*w)-1),r=Math.min(w,Math.ceil(region[2]*w)+1),top=Math.max(0,Math.floor(region[1]*h)-1),bottom=Math.min(h,Math.ceil(region[3]*h)+1);gl.enable(gl.SCISSOR_TEST);gl.scissor(l,h-bottom,r-l,bottom-top);}gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.activeTexture(gl.TEXTURE0);gl.uniform1i(this.imageUniform,0);}
 private drawTexture(tex:WebGLTexture){const gl=this.gl;gl.bindTexture(gl.TEXTURE_2D,tex);gl.drawArrays(gl.TRIANGLES,0,3);}
 private rebuildStatic(targets:Target[],w:number,h:number){const gl=this.gl,key=targets.map(t=>t.layer.id).join(':');if(!this.staticDirty&&this.staticKey===key&&this.staticW===w&&this.staticH===h)return;
  const partial=!this.staticFull&&this.staticKey===key&&this.staticW===w&&this.staticH===h?this.staticRegion:undefined;
  if(this.staticW!==w||this.staticH!==h){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.staticTex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.bindFramebuffer(gl.FRAMEBUFFER,this.staticFbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.staticTex,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Retained scene framebuffer incomplete');this.staticW=w;this.staticH=h;}
  this.setupComposite(this.staticFbo,w,h,partial);gl.uniform4f(this.rectUniform,0,0,1,1);for(const t of targets){if(t.layer.id==='screen')gl.disable(gl.BLEND);else gl.enable(gl.BLEND);this.drawTexture(t.tex);}gl.disable(gl.SCISSOR_TEST);this.staticDirty=false;this.staticFull=false;this.staticRegion=undefined;this.staticKey=key;this.host.dataset.staticComposite=partial?'partial':'full';
 }
 present(){
  this.finish();const gl=this.gl,now=performance.now();
  for(const t of this.targets){if(t.order<=60||!t.valid||t.contentVisible!==false||t.hiddenSince===undefined||now-t.hiddenSince<1500)continue;
   gl.bindFramebuffer(gl.FRAMEBUFFER,t.fbo);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.STENCIL_ATTACHMENT,gl.RENDERBUFFER,null);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t.tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);t.w=t.h=0;t.valid=false;t.stencil=undefined;
  }
  const targets=this.targets.filter(t=>t.valid&&t.contentVisible!==false&&!t.layer.hidden&&t.layer.style.display!=='none'),w=Math.max(1,...targets.map(t=>t.w)),h=Math.max(1,...targets.map(t=>t.h));
  const visibleKey=targets.map(t=>t.layer.id).join(':')+'|'+this.game.style.transform+'|'+this.game.clientWidth+':'+this.game.clientHeight;
  if(!this.dirty&&this.visibleKey===visibleKey&&this.host.width===w&&this.host.height===h)return;
  this.visibleKey=visibleKey;
  if(this.host.width!==w||this.host.height!==h){this.host.width=w;this.host.height=h;}
  targets.sort((a,b)=>a.order-b.order);const permanent=targets.filter(t=>t.order<=60);if(permanent.length)this.rebuildStatic(permanent,w,h);
  this.setupComposite(null,w,h);
  const view=this.host.getBoundingClientRect(),scene=this.game.getBoundingClientRect(),vw=Math.max(1,view.width),vh=Math.max(1,view.height);
  const rect=[(scene.left-view.left)/vw,(view.bottom-scene.bottom)/vh,scene.width/vw,scene.height/vh] as const;
  gl.uniform4f(this.rectUniform,...rect);if(permanent.length){if(permanent[0].layer.id==='screen')gl.disable(gl.BLEND);this.drawTexture(this.staticTex);gl.enable(gl.BLEND);}
  for(const t of targets){if(t.order<=60)continue;if(t.layer.id==='glass-shards')gl.uniform4f(this.rectUniform,0,0,1,1);else gl.uniform4f(this.rectUniform,...rect);this.drawTexture(t.tex);}
  this.dirty=false;
 }
}
const groups=new WeakMap<HTMLElement,Group>();
function group(game:HTMLElement){let g=groups.get(game);if(!g){g=new Group(game);groups.set(game,g);game.dataset.webglContexts='1';}return g;}
export function presentWeaponVectors(game:HTMLElement){groups.get(game)?.requestPresent();}
export function requestSceneFrame(game:HTMLElement,callback:FrameRequestCallback){return group(game).requestFrame(callback);}
export function cancelSceneFrame(game:HTMLElement,id:number){groups.get(game)?.cancelFrame(id);}
type Style=string|CanvasGradient|CanvasPattern;
type Saved={matrix:Matrix;fill:Style;stroke:Style;alpha:number;width:number;cap:CanvasLineCap;join:CanvasLineJoin;shadowColor:string;shadowBlur:number;clips:Subpath[][]};
// Only the vector drawing subset used by the existing game artwork is exposed.
export type ArtContext=Pick<CanvasRenderingContext2D,'save'|'restore'|'translate'|'scale'|'rotate'|'beginPath'|'moveTo'|'lineTo'|'closePath'|'fill'|'stroke'|'fillRect'|'strokeRect'|'arc'|'ellipse'|'rect'|'clip'|'roundRect'|'quadraticCurveTo'|'bezierCurveTo'|'createLinearGradient'|'createRadialGradient'|'fillStyle'|'strokeStyle'|'lineWidth'|'lineJoin'|'lineCap'|'globalAlpha'|'shadowColor'|'shadowBlur'>;
export class GPUVector implements ArtContext{
 readonly gl:WebGL2RenderingContext;
 private group:Group;private target:Target;private mesh:GPUMesh;
 private matrix:Matrix=identity();private paths:Subpath[]=[];private stack:Saved[]=[];private clips:Subpath[][]=[];
 fillStyle:Style='#000000';strokeStyle:Style='#000000';globalAlpha=1;lineWidth=1;lineCap:CanvasLineCap='butt';lineJoin:CanvasLineJoin='miter';shadowColor='transparent';shadowBlur=0;
 constructor(game:HTMLElement,layer:HTMLCanvasElement,z:number,order=z){
  this.group=group(game);this.gl=this.group.gl;this.mesh=this.group.mesh;this.target=this.group.add(layer,order);
 }
 get framebuffer(){return this.target.fbo;}
 // Empty transient targets must not consume a full-screen compositor draw.
 setContentVisible(visible:boolean){if(this.target.contentVisible!==visible){this.target.contentVisible=visible;this.target.hiddenSince=visible?undefined:performance.now();}}
 beginNative(w:number,h:number,W=390,H=h/w*W){this.group.bind(this.target);this.mesh.begin(w,h,W,H,true);return this.mesh;}
 // Begin a custom native shader pass without clearing retained damage tiles.
 bindRetained(partial=false){this.group.bind(this.target,partial);return this.target.fbo;}
 markDirtyPixels(l:number,top:number,r:number,bottom:number){this.group.markRegion(this.target,l,top,r,bottom);}
 flush(){this.mesh.flush();}
 finish(){this.group.finish();}
 present(){this.group.requestPresent();}
 // Rebind after a custom GPU effect has rendered into this target.
 resume(){this.gl.bindFramebuffer(this.gl.FRAMEBUFFER,this.target.fbo);this.mesh.begin(this.target.w,this.target.h,this.target.w,this.target.h,false);this.rebuildClips();}
 setTransform(a:number,b:number,c:number,d:number,e:number,f:number,partial=false){this.group.bind(this.target,partial);this.matrix=[a,b,c,d,e,f];this.stack=[];this.clips=[];this.beginPath();}
 translate(x:number,y:number){this.matrix=multiply(this.matrix,[1,0,0,1,x,y]);}
 scale(x:number,y:number){this.matrix=multiply(this.matrix,[x,0,0,y,0,0]);}
 rotate(a:number){const c=Math.cos(a),s=Math.sin(a);this.matrix=multiply(this.matrix,[c,s,-s,c,0,0]);}
 save(){this.stack.push({matrix:this.matrix.slice() as Matrix,fill:this.fillStyle,stroke:this.strokeStyle,alpha:this.globalAlpha,width:this.lineWidth,cap:this.lineCap,join:this.lineJoin,shadowColor:this.shadowColor,shadowBlur:this.shadowBlur,clips:this.clips.slice()});}
 restore(){const s=this.stack.pop();if(!s)return;const changed=this.clips.length!==s.clips.length;this.matrix=s.matrix;this.fillStyle=s.fill;this.strokeStyle=s.stroke;this.globalAlpha=s.alpha;this.lineWidth=s.width;this.lineCap=s.cap;this.lineJoin=s.join;this.shadowColor=s.shadowColor;this.shadowBlur=s.shadowBlur;this.clips=s.clips;if(changed)this.rebuildClips();}
 beginPath(){this.paths=[];}
 moveTo(x:number,y:number){this.paths.push({points:[map(this.matrix,x,y)],closed:false});}
 lineTo(x:number,y:number){const p=map(this.matrix,x,y),last=this.paths[this.paths.length-1];if(last)last.points.push(p);else this.paths.push({points:[p],closed:false});}
 closePath(){const p=this.paths[this.paths.length-1];if(p)p.closed=true;}
 rect(x:number,y:number,w:number,h:number){this.moveTo(x,y);this.lineTo(x+w,y);this.lineTo(x+w,y+h);this.lineTo(x,y+h);this.closePath();}
 roundRect(x:number,y:number,w:number,h:number,radii:number|DOMPointInit|(number|DOMPointInit)[]=0){
  const v=Array.isArray(radii)?radii[0]:radii,r=Math.max(0,Math.min(Math.abs(w)/2,Math.abs(h)/2,typeof v==='number'?v:v?.x??0));
  this.moveTo(x+r,y);this.lineTo(x+w-r,y);this.arc(x+w-r,y+r,r,-Math.PI/2,0);this.lineTo(x+w,y+h-r);this.arc(x+w-r,y+h-r,r,0,Math.PI/2);this.lineTo(x+r,y+h);this.arc(x+r,y+h-r,r,Math.PI/2,Math.PI);this.lineTo(x,y+r);this.arc(x+r,y+r,r,Math.PI,Math.PI*1.5);this.closePath();
 }
 arc(x:number,y:number,r:number,a:number,b:number,ccw=false){this.ellipse(x,y,r,r,0,a,b,ccw);}
 ellipse(x:number,y:number,rx:number,ry:number,rot:number,a:number,b:number,ccw=false){
  const tau=Math.PI*2;let d=b-a;if(ccw){d=d<=-tau?-tau:((d%tau)-tau)%tau;}else{d=d>=tau?tau:((d%tau)+tau)%tau;}
  if(Math.abs(b-a)>=tau-1e-7)d=ccw?-tau:tau;
  const n=Math.max(3,Math.min(96,Math.ceil(Math.abs(d)*Math.sqrt(Math.max(rx,ry)*Math.max(1,this.strokeScale()))*2.3))),c=Math.cos(rot),s=Math.sin(rot);
  for(let i=0;i<=n;i++){const t=a+d*i/n,u=rx*Math.cos(t),v=ry*Math.sin(t),px=x+u*c-v*s,py=y+u*s+v*c;if(i===0&&!this.paths.length)this.moveTo(px,py);else this.lineTo(px,py);}
 }
 quadraticCurveTo(cx:number,cy:number,x:number,y:number):void{const p=this.paths[this.paths.length-1];if(!p?.points.length){this.moveTo(cx,cy);return this.quadraticCurveTo(cx,cy,x,y);}const a=p.points[p.points.length-1],b=map(this.matrix,cx,cy),c=map(this.matrix,x,y);for(let i=1;i<=12;i++){const t=i/12,u=1-t;p.points.push([u*u*a[0]+2*u*t*b[0]+t*t*c[0],u*u*a[1]+2*u*t*b[1]+t*t*c[1]]);}}
 bezierCurveTo(x1:number,y1:number,x2:number,y2:number,x:number,y:number):void{const p=this.paths[this.paths.length-1];if(!p?.points.length){this.moveTo(x1,y1);return this.bezierCurveTo(x1,y1,x2,y2,x,y);}const a=p.points[p.points.length-1],b=map(this.matrix,x1,y1),c=map(this.matrix,x2,y2),d=map(this.matrix,x,y);for(let i=1;i<=16;i++){const t=i/16,u=1-t;p.points.push([u*u*u*a[0]+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*d[0],u*u*u*a[1]+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*d[1]]);}}
 createLinearGradient(x:number,y:number,X:number,Y:number){return new Gradient(2,this.matrix,[x,y,X,Y],[0,0]);}
 createRadialGradient(x:number,y:number,r:number,X:number,Y:number,R:number){return new Gradient(3,this.matrix,[x,y,X,Y],[r,R]);}
 private strokeScale(){return Math.sqrt(Math.abs(this.matrix[0]*this.matrix[3]-this.matrix[1]*this.matrix[2]));}
 private paint(style:Style,draw:(c:Color)=>void){if(style instanceof Gradient){if(!style.stops.length)return;this.mesh.gradient(style.kind,style.inv,style.ab,style.radii,style.stops);draw([1,1,1,this.globalAlpha]);this.mesh.solid();}else{const c=color(typeof style==='string'?style:'#000');c[3]*=this.globalAlpha;draw(c);}}
 private shape(paths:Subpath[],c:Color){for(const p of paths)if(p.points.length>=3)this.mesh.polygon(p.points,c);}
 fill(){if(this.shadowBlur>0){const col=color(this.shadowColor);for(let i=4;i>=1;i--){const c:Color=[col[0],col[1],col[2],col[3]*this.globalAlpha*.085];for(const p of this.paths)this.mesh.path(p.points,this.shadowBlur*this.strokeScale()*i/4,c,true);}}this.paint(this.fillStyle,c=>this.shape(this.paths,c));}
 stroke(){const width=this.lineWidth*this.strokeScale();this.paint(this.strokeStyle,c=>{for(const p of this.paths)this.mesh.path(p.points,width,c,p.closed,this.lineCap==='round');});}
 private corners(x:number,y:number,w:number,h:number){return [map(this.matrix,x,y),map(this.matrix,x+w,y),map(this.matrix,x+w,y+h),map(this.matrix,x,y+h)];}
 fillRect(x:number,y:number,w:number,h:number){if(!w||!h)return;this.paint(this.fillStyle,c=>{const p=this.corners(x,y,w,h);this.mesh.triangle(p[0],p[1],p[2],c);this.mesh.triangle(p[0],p[2],p[3],c);});}
 strokeRect(x:number,y:number,w:number,h:number){this.paint(this.strokeStyle,c=>this.mesh.path(this.corners(x,y,w,h),this.lineWidth*this.strokeScale(),c,true));}
 clearRect(x:number,y:number,w:number,h:number){
  const [a,b,c,d,e,f]=this.matrix;
  if(b===0&&c===0&&a>0&&d>0&&w>0&&h>0)this.markDirtyPixels(a*x+e,d*y+f,a*(x+w)+e,d*(y+h)+f);
  // Exact full-target clear, including rounded backing-store pixel dimensions.
  if(!this.clips.length&&b===0&&c===0&&a>0&&d>0&&w>0&&h>0&&a*x+e<=0&&d*y+f<=0&&a*(x+w)+e>=this.target.w-.49&&d*(y+h)+f>=this.target.h-.49){this.mesh.flush();this.gl.clearColor(0,0,0,0);this.gl.clear(this.gl.COLOR_BUFFER_BIT);return;}
  this.mesh.erase();this.mesh.polygon(this.corners(x,y,w,h),[0,0,0,1]);this.mesh.normal();
 }
 clip(){this.clips.push(this.paths.map(p=>({points:p.points.slice(),closed:true})));this.rebuildClips();}
 private rebuildClips(){
  const gl=this.gl;this.mesh.flush();gl.disable(gl.SCISSOR_TEST);
  if(!this.clips.length){gl.disable(gl.STENCIL_TEST);return;}
  // Axis-aligned damage tiles need only a pixel-aligned scissor, not full-target stencil clears.
  let l=0,t=0,r=this.target.w,b=this.target.h,rectangular=true;
  for(const paths of this.clips){const p=paths[0]?.points;if(paths.length!==1||!p||p.length!==4||p[0][1]!==p[1][1]||p[1][0]!==p[2][0]||p[2][1]!==p[3][1]||p[3][0]!==p[0][0]){rectangular=false;break;}
   l=Math.max(l,Math.ceil(Math.min(p[0][0],p[2][0])-.5));r=Math.min(r,Math.ceil(Math.max(p[0][0],p[2][0])-.5));t=Math.max(t,Math.ceil(Math.min(p[0][1],p[2][1])-.5));b=Math.min(b,Math.ceil(Math.max(p[0][1],p[2][1])-.5));}
  if(rectangular){gl.disable(gl.STENCIL_TEST);gl.enable(gl.SCISSOR_TEST);gl.scissor(l,this.target.h-Math.max(t,b),Math.max(0,r-l),Math.max(0,b-t));return;}
  gl.stencilMask(255);gl.clearStencil(0);gl.clear(gl.STENCIL_BUFFER_BIT);
  gl.enable(gl.STENCIL_TEST);gl.colorMask(false,false,false,false);
  for(let i=0;i<this.clips.length;i++){gl.stencilFunc(gl.EQUAL,i,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.INCR);this.shape(this.clips[i],[1,1,1,1]);this.mesh.flush();}
  gl.colorMask(true,true,true,true);gl.stencilMask(0);gl.stencilFunc(gl.EQUAL,this.clips.length,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);
 }
 // Translation-independent cache for fixed solid artwork.
 cachedSolid(key:string,x:number,y:number,draw:()=>void){const [a,b,c,d]=this.matrix,[X,Y]=map(this.matrix,x,y);this.mesh.cachedSolid([key,a,b,c,d,this.globalAlpha,this.lineCap,this.lineJoin,this.shadowBlur,this.shadowColor].join(':'),X,Y,draw);}
 stampSprites(items:SpriteStamp[],paint:(key:string,size:number)=>void){
  if(!items.length)return true;if(this.group.atlasFailed)return false;this.flush();
  try{
   const atlas=this.group.atlas??(this.group.atlas=new GPUEffectAtlas(this.gl));let baked=false;
   for(const item of items){if(atlas.has(item.key))continue;baked=true;atlas.ensure(item.key,(x,y,size)=>{
    const paths=this.paths,clips=this.clips,stack=this.stack;this.save();const saved=this.stack.pop()!;this.stack=[];this.clips=[];this.paths=[];this.matrix=identity();this.globalAlpha=1;this.lineCap='butt';this.lineJoin='miter';this.shadowBlur=0;
    try{this.mesh.begin(size,size,size,size,false);this.gl.viewport(x,y,size,size);paint(item.key,size);this.mesh.flush();}
    finally{this.stack=stack;this.stack.push(saved);this.clips=clips;this.restore();this.paths=paths;}
   });}
   if(baked)this.resume();atlas.draw(items,this.matrix,this.target.w,this.target.h);this.resume();this.group.host.dataset.effectAtlas=String(atlas.count);return true;
  }catch(e){this.group.atlasFailed=true;this.resume();this.group.host.dataset.effectAtlas='fallback';console.warn('Effect atlas fallback',e);return false;}
 }
 acidDrops(items:AcidDrop[]){if(!items.length)return true;if(this.clips.length||this.shadowBlur>0)return false;this.flush();this.group.acid.draw(items,this.matrix,this.target.w,this.target.h,this.lineCap==='round');this.resume();return true;}
 softSmokeBatch(items:SmokeItem[]){if(!items.length)return;const [a,b,c,d]=this.matrix;if(this.clips.length||b!==0||c!==0||a<=0||d<=0||items.some(p=>p.stops.length!==3||p.stops[0][0]!==0||p.stops[2][0]!==1)){const old=this.globalAlpha;for(const p of items){this.globalAlpha=p.alpha;this.softSmoke(p.x,p.y,p.size,p.stops);}this.globalAlpha=old;return;}this.flush();this.group.smoke.draw(items,this.matrix,this.target.w,this.target.h);this.resume();}
 softSmoke(x:number,y:number,size:number,stops:[number,string][]){const g=this.createRadialGradient(x,y,size/64,x,y,size/2);for(const [t,c] of stops)g.addColorStop(t,c);const old=this.fillStyle;this.fillStyle=g;this.fillRect(x-size/2,y-size/2,size,size);this.fillStyle=old;}
 effect(kind:4|5|6|7|8,x:number,y:number,w:number,h:number,seed=0,time=0,amount=0){
  if(w<=0||h<=0)return;
  this.mesh.effect(kind,inverse(this.matrix),[x,y,w,h],[seed,time,amount,0]);
  this.mesh.polygon(this.corners(x,y,w,h),[1,1,1,this.globalAlpha]);this.mesh.solid();
 }

}
