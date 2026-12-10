// Persistent native WebGL sprite atlas for immutable surface art.
// 48 acid variants + 16 frost variants; no Canvas2D or per-cell tessellation.
export type SpriteStamp={key:string;x:number;y:number;w:number;h:number;alpha:number};
type Matrix=[number,number,number,number,number,number];
const CELL=128,SIZE=1024,PAD=2;
export class GPUEffectAtlas{
 readonly texture:WebGLTexture;readonly fbo:WebGLFramebuffer;
 private program:WebGLProgram;private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;
 private size:WebGLUniformLocation|null;private transform:WebGLUniformLocation|null;private offset:WebGLUniformLocation|null;private sampler:WebGLUniformLocation|null;
 private slots=new Map<string,number>();private data=new Float32Array(8*256);private capacity=this.data.byteLength;
 constructor(private gl:WebGL2RenderingContext){
  const shader=(kind:number,src:string)=>{const s=gl.createShader(kind)!;gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'effect atlas shader');return s;};
  const vs=shader(gl.VERTEX_SHADER,`#version 300 es
  layout(location=0) in vec4 box;layout(location=1) in vec4 tile;
  uniform vec2 size;uniform mat2 transform;uniform vec2 offset;out vec2 uv;flat out float alpha;
  void main(){vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));
    vec2 p=transform*(box.xy+q*box.zw)+offset;gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);
    uv=tile.xy+vec2(q.x,1.-q.y)*tile.z;alpha=tile.w;}`);
  const fs=shader(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;in vec2 uv;flat in float alpha;uniform sampler2D atlas;out vec4 color;
  void main(){color=texture(atlas,uv)*alpha;}`);
  const p=gl.createProgram()!;gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'effect atlas link');this.program=p;
  this.size=gl.getUniformLocation(p,'size');this.transform=gl.getUniformLocation(p,'transform');this.offset=gl.getUniformLocation(p,'offset');this.sampler=gl.getUniformLocation(p,'atlas');
  this.texture=gl.createTexture()!;this.fbo=gl.createFramebuffer()!;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,SIZE,SIZE,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.texture,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('effect atlas framebuffer');
  this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);
  for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(i,1);}
 }
 has(key:string){return this.slots.has(key);}
 get count(){return this.slots.size;}
 ensure(key:string,paint:(x:number,y:number,size:number)=>void){
  if(this.slots.has(key))return;
  const slot=this.slots.size;if(slot>=64)throw Error('effect atlas full');
  const gl=this.gl,x=(slot%8)*CELL,y=Math.floor(slot/8)*CELL;
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);gl.disable(gl.STENCIL_TEST);gl.enable(gl.SCISSOR_TEST);gl.colorMask(true,true,true,true);
  gl.scissor(x,y,CELL,CELL);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  paint(x+PAD,y+PAD,CELL-PAD*2);this.slots.set(key,slot);
 }
 draw(items:SpriteStamp[],m:Matrix,w:number,h:number){
  const gl=this.gl;let n=0;for(const a of items){const i=this.slots.get(a.key);if(i===undefined||a.alpha<=0)continue;
   if(n+8>this.data.length){const d=new Float32Array(this.data.length*2);d.set(this.data);this.data=d;}
   const d=this.data;d[n++]=a.x;d[n++]=a.y;d[n++]=a.w;d[n++]=a.h;d[n++]=((i%8)*CELL+PAD)/SIZE;d[n++]=(Math.floor(i/8)*CELL+PAD)/SIZE;d[n++]=(CELL-PAD*2)/SIZE;d[n++]=a.alpha;
  }
  if(!n)return;
  gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  if(this.capacity<this.data.byteLength){this.capacity=this.data.byteLength;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,0,this.data,0,n);
  gl.uniform2f(this.size,w,h);gl.uniformMatrix2fv(this.transform,false,[m[0],m[1],m[2],m[3]]);gl.uniform2f(this.offset,m[4],m[5]);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.uniform1i(this.sampler,0);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n/8);
 }
}
