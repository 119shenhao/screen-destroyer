// Native WebGL2 circuit-board texture, in the same logical coordinates and
// deterministic layout as board.ts. No Canvas2D bitmap or readback is needed.
type P=[number,number];
type RGB=[number,number,number];
const rgb=(v:number):RGB=>[(v>>16&255)/255,(v>>8&255)/255,(v&255)/255];
const mix=(a:RGB,b:RGB,t:number):RGB=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
function rng(seed:number){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
class Mesh{
 data:number[]=[];
 vertex(p:P,c:RGB){this.data.push(...p,...c);}
 fan(points:P[],color:(p:P)=>RGB){for(let i=1;i+1<points.length;i++)for(const p of [points[0],points[i],points[i+1]])this.vertex(p,color(p));}
 rect(x:number,y:number,w:number,h:number,c:number){const col=rgb(c);this.fan([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],()=>col);}
 gradient(x:number,y:number,w:number,h:number,stops:[number,number][]){
  const rect:P[]=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
  const project=(p:P)=>((p[0]-x)*w+(p[1]-y)*h)/(w*w+h*h);
  function clip(poly:P[],t:number,above:boolean):P[]{
   const out:P[]=[];for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],u=project(a),v=project(b);
    const ia=above?u>=t:u<=t,ib=above?v>=t:v<=t;
    if(ia)out.push(a);if(ia!==ib){const f=(t-u)/(v-u);out.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]);}
   }return out;
  }
  for(let i=1;i<stops.length;i++){const [lo,a]=stops[i-1],[hi,b]=stops[i];this.fan(clip(clip(rect,lo,true),hi,false),p=>mix(rgb(a),rgb(b),Math.max(0,Math.min(1,(project(p)-lo)/(hi-lo)))));}
 }
 disk(x:number,y:number,r:number,c:number){const pts:P[]=[];for(let i=0;i<16;i++){const a=i*Math.PI/8;pts.push([x+Math.cos(a)*r,y+Math.sin(a)*r]);}this.fan(pts,()=>rgb(c));}
 path(pts:P[],width:number,c:number){const col=rgb(c),r=width/2;
  for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);if(!d)continue;const u=-dy*r/d,v=dx*r/d;this.fan([[a[0]+u,a[1]+v],[a[0]-u,a[1]-v],[b[0]-u,b[1]-v],[b[0]+u,b[1]+v]],()=>col);}
  for(const p of pts)this.disk(...p,r,c);
 }
}
export function boardVertices(W:number,H:number):Float32Array{
 const m=new Mesh(),random=rng(87623);
 m.gradient(0,0,W,H,[[0,0x245340],[.55,0x153d2f],[1,0x244e3c]]);
 for(let j=0;j<Math.ceil(H/42);j++)for(let i=0;i<Math.ceil(W/46);i++){
  const x=i*46,y=j*42;
  for(let k=0;k<4;k++){
   const yy=y+5+k*7,xx=x+5+k*5,pts:P[]=[[x-5,yy],[xx,yy],[xx+9,yy+9],[x+49,yy+9]];
   m.path(pts,2.2,0x112f25);m.path(pts,.9,k%3===0?0xb79a49:0x77966c);
   m.disk(xx,yy,1.5,0xd8b76a);m.disk(xx,yy,.6,0x26372a);
  }
  const cx=x+16,cy=y+15,ww=19+random()*10,hh=15+random()*7;
  if((i+j)%3!==0){
   m.rect(cx-2,cy-2,ww+4,hh+5,0x0d251f);
   for(let k=2;k<ww-1;k+=3.8){m.rect(cx+k,cy-3,1.8,4,0xc8bb8b);m.rect(cx+k,cy+hh-1,1.8,4,0xc8bb8b);}
   for(let k=2;k<hh-1;k+=3.8){m.rect(cx-3,cy+k,4,1.7,0xc8bb8b);m.rect(cx+ww-1,cy+k,4,1.7,0xc8bb8b);}
   m.gradient(cx,cy,ww,hh,[[0,0x555d60],[.23,0x262c2e],[1,0x141a1e]]);
   m.path([[cx+.5,cy+.5],[cx+ww-.5,cy+.5],[cx+ww-.5,cy+hh-.5],[cx+.5,cy+hh-.5],[cx+.5,cy+.5]],.6,0x7c8584);
   m.rect(cx+3,cy+3,2,2,0x929a94);m.rect(cx+6,cy+hh*.45,ww*.42,.9,0x67716d);m.rect(cx+6,cy+hh*.45+3,ww*.29,.8,0x67716d);
  }
  for(let k=0;k<3;k++){const rx=x+4+k*7,ry=y+35;m.rect(rx,ry,5,3.2,0xd3b378);m.rect(rx+1,ry,3,3.2,k%2?0xb3a083:0x34373a);}
 }
 return new Float32Array(m.data);
}
export class GPUBoard{
 private program:WebGLProgram;private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;private fbo:WebGLFramebuffer;private tex:WebGLTexture;
 private size:WebGLUniformLocation|null;private width=0;private height=0;private logicalScale=0;
 private gl:WebGL2RenderingContext;
 constructor(gl:WebGL2RenderingContext){
  this.gl=gl;
  const compile=(type:number,src:string)=>{const sh=gl.createShader(type)!;gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw Error(msg||'Board shader failed');}return sh;};
  const vs=compile(gl.VERTEX_SHADER,`#version 300 es
 layout(location=0) in vec2 pos;layout(location=1) in vec3 rgb;uniform vec2 size;out vec3 v;
 void main(){gl_Position=vec4(pos.x/size.x*2.-1.,1.-pos.y/size.y*2.,0.,1.);v=rgb;}`);
  const fs=compile(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;in vec3 v;out vec4 color;void main(){color=vec4(v,1.);}`);
  const p=gl.createProgram()!;gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const msg=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw Error(msg||'Board link failed');}
  this.program=p;this.size=gl.getUniformLocation(p,'size');this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;this.fbo=gl.createFramebuffer()!;this.tex=gl.createTexture()!;
 }
 getTexture(w:number,h:number,s=w/390):WebGLTexture{
  const gl=this.gl;w=Math.floor(w);h=Math.floor(h);
  if(w<1||h<1||!Number.isFinite(s)||s<=0)throw Error('Invalid board dimensions');
  if(w===this.width&&h===this.height&&s===this.logicalScale)return this.tex;
  const limit=gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;if(w>limit||h>limit)throw Error('Board texture exceeds GPU limit');
  const draw=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING),viewport=gl.getParameter(gl.VIEWPORT) as Int32Array,program=gl.getParameter(gl.CURRENT_PROGRAM),vao=gl.getParameter(gl.VERTEX_ARRAY_BINDING),buffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING),tex=gl.getParameter(gl.TEXTURE_BINDING_2D);
  const mask=gl.getParameter(gl.COLOR_WRITEMASK) as boolean[],caps=[gl.BLEND,gl.DEPTH_TEST,gl.STENCIL_TEST,gl.SCISSOR_TEST,gl.CULL_FACE,gl.RASTERIZER_DISCARD],enabled=caps.map(c=>gl.isEnabled(c));
  try{
   gl.bindTexture(gl.TEXTURE_2D,this.tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,this.fbo);gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.tex,0);
   if(gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Board framebuffer incomplete');
   const W=w/(s*.56),H=h/(s*.56),data=boardVertices(W,H);
   gl.viewport(0,0,w,h);caps.forEach(c=>gl.disable(c));gl.colorMask(true,true,true,true);
   gl.useProgram(this.program);gl.uniform2f(this.size,W,H);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
   gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,20,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,20,8);gl.drawArrays(gl.TRIANGLES,0,data.length/5);
   this.width=w;this.height=h;this.logicalScale=s;return this.tex;
  }finally{
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,draw);gl.viewport(viewport[0],viewport[1],viewport[2],viewport[3]);gl.useProgram(program);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bindTexture(gl.TEXTURE_2D,tex);gl.colorMask(mask[0],mask[1],mask[2],mask[3]);caps.forEach((c,i)=>enabled[i]?gl.enable(c):gl.disable(c));
  }
 }
 dispose(){const gl=this.gl;gl.deleteTexture(this.tex);gl.deleteFramebuffer(this.fbo);gl.deleteBuffer(this.buffer);gl.deleteVertexArray(this.vao);gl.deleteProgram(this.program);}
}

// Both board damage passes now run on the same context and use one retained board texture.
const boardCache=new WeakMap<WebGL2RenderingContext,GPUBoard>();
export function sharedGPUBoard(gl:WebGL2RenderingContext){let board=boardCache.get(gl);if(!board){board=new GPUBoard(gl);boardCache.set(gl,board);}return board;}
