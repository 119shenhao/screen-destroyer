// Shared native geometry primitives for screen overlays. Coordinates are
// logical top-left pixels; colors are premultiplied only in the shader.
export type Point=[number,number];
export type Color=[number,number,number,number];
export const rgba=(r:number,g:number,b:number,a=1):Color=>[r/255,g/255,b/255,a];
export function hex(value:number,a=1):Color{return rgba(value>>16&255,value>>8&255,value&255,a);}
export type Paint=Color|((p:Point)=>Color);
const cross=(a:Point,b:Point,c:Point)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
export function triangles(points:Point[]):Point[][]{
 const out:Point[][]=[],idx=points.map((_,i)=>i);
 if(idx.length<3)return out;
 let area=0;for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-b[0]*a[1];}
 const sign=area<0?-1:1;
 while(idx.length>3){
  let found=false;
  for(let i=0;i<idx.length;i++){
   const j=idx[(i+idx.length-1)%idx.length],k=idx[i],l=idx[(i+1)%idx.length],a=points[j],b=points[k],c=points[l];
   if(sign*cross(a,b,c)<=1e-8)continue;
   if(idx.some(n=>n!==j&&n!==k&&n!==l&&sign*cross(a,b,points[n])>1e-8&&sign*cross(b,c,points[n])>1e-8&&sign*cross(c,a,points[n])>1e-8))continue;
   out.push([a,b,c]);idx.splice(i,1);found=true;break;
  }
  if(!found){for(let i=1;i+1<idx.length;i++)out.push([points[idx[0]],points[idx[i]],points[idx[i+1]]]);return out;}
 }
 out.push(idx.map(i=>points[i]));return out;
}
export class GPUMesh{
 private gl:WebGL2RenderingContext;
 private program:WebGLProgram;private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;
 private size:WebGLUniformLocation|null;private mode:WebGLUniformLocation|null;private tex:WebGLUniformLocation|null;private shade:WebGLUniformLocation|null;
 private data=new Float32Array(8192);private used=0;
 constructor(gl:WebGL2RenderingContext){
  this.gl=gl;
  const compile=(kind:number,source:string)=>{const sh=gl.createShader(kind)!;gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh)||'Mesh shader failed');return sh;};
  const vs=compile(gl.VERTEX_SHADER,`#version 300 es
 layout(location=0) in vec2 pos;layout(location=1) in vec4 tint;uniform vec2 size;out vec4 v;out vec2 uv;out vec2 p;
 void main(){p=pos;uv=vec2(pos.x/size.x,1.-pos.y/size.y);gl_Position=vec4(uv*2.-1.,0.,1.);v=tint;}`);
  const fs=compile(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;in vec4 v;in vec2 uv;in vec2 p;uniform int mode;uniform sampler2D board;uniform vec3 shade;out vec4 color;
 void main(){if(mode==1){float d=length(p-shade.xy)/max(.01,shade.z);float a=d<.72?mix(0.,.18,clamp((d-.42)/.30,0.,1.)):mix(.18,.72,clamp((d-.72)/.41,0.,1.));color=vec4(texture(board,uv).rgb*(1.-a),1.);}else color=vec4(v.rgb*v.a,v.a);}`);
  const p=gl.createProgram()!;gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Mesh link failed');
  this.program=p;this.size=gl.getUniformLocation(p,'size');this.mode=gl.getUniformLocation(p,'mode');this.tex=gl.getUniformLocation(p,'board');this.shade=gl.getUniformLocation(p,'shade');
  this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,24,8);
 }
 begin(w:number,h:number,W=390,H=h/w*W){
  const gl=this.gl;this.used=0;gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.uniform2f(this.size,W,H);gl.uniform1i(this.mode,0);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 }
 private vertex(p:Point,c:Color){if(this.used+6>this.data.length){const n=new Float32Array(this.data.length*2);n.set(this.data);this.data=n;}this.data.set([p[0],p[1],...c],this.used);this.used+=6;}
 triangle(a:Point,b:Point,c:Point,paint:Paint){for(const p of [a,b,c])this.vertex(p,typeof paint==='function'?paint(p):paint);}
 polygon(pts:Point[],paint:Paint){for(const [a,b,c] of triangles(pts))this.triangle(a,b,c,paint);}
 fan(center:Point,pts:Point[],paint:Paint){for(let i=0;i<pts.length;i++)this.triangle(center,pts[i],pts[(i+1)%pts.length],paint);}
 rect(x:number,y:number,w:number,h:number,paint:Paint){this.polygon([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],paint);}
 path(pts:Point[],width:number,paint:Paint,closed=false){
  if(pts.length<2||width<=0)return;
  const p=pts.filter((v,i)=>i===0||Math.hypot(v[0]-pts[i-1][0],v[1]-pts[i-1][1])>1e-7);
  if(p.length<2)return;
  if(closed&&Math.hypot(p[0][0]-p[p.length-1][0],p[0][1]-p[p.length-1][1])<1e-7)p.pop();
  const n=p.length,r=width*.5,normal=(a:Point,b:Point):Point=>{const x=b[0]-a[0],y=b[1]-a[1],d=Math.hypot(x,y)||1;return [-y/d,x/d];};
  const left:Point[]=[],right:Point[]=[];
  for(let i=0;i<n;i++){
   const a=normal(p[(i+n-1)%n],p[i]),b=normal(p[i],p[(i+1)%n]);
   let v:Point;
   if(!closed&&i===0)v=b;else if(!closed&&i===n-1)v=a;else{const d=Math.max(.35,1+a[0]*b[0]+a[1]*b[1]);v=[(a[0]+b[0])/d,(a[1]+b[1])/d];}
   left.push([p[i][0]+v[0]*r,p[i][1]+v[1]*r]);right.push([p[i][0]-v[0]*r,p[i][1]-v[1]*r]);
  }
  for(let i=0;i<(closed?n:n-1);i++){const j=(i+1)%n;this.triangle(left[i],right[i],left[j],paint);this.triangle(right[i],right[j],left[j],paint);}
  if(!closed){for(const i of [0,n-1]){const a=i===0?p[1]:p[n-2],b=p[i],theta=Math.atan2(b[1]-a[1],b[0]-a[0]);let prev:Point=[b[0]+Math.cos(theta-Math.PI*.5)*r,b[1]+Math.sin(theta-Math.PI*.5)*r];for(let j=1;j<=8;j++){const t=theta-Math.PI*.5+j*Math.PI/8,next:Point=[b[0]+Math.cos(t)*r,b[1]+Math.sin(t)*r];this.triangle(b,prev,next,paint);prev=next;}}}
 }
 flush(){if(!this.used)return;const gl=this.gl;gl.bufferData(gl.ARRAY_BUFFER,this.data.subarray(0,this.used),gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,this.used/6);this.used=0;}
 erase(){this.flush();this.gl.blendFunc(this.gl.ZERO,this.gl.ONE_MINUS_SRC_ALPHA);}
 normal(){this.flush();this.gl.blendFunc(this.gl.ONE,this.gl.ONE_MINUS_SRC_ALPHA);}
 board(texture:WebGLTexture,center:Point,r:number,pts:Point[]){
  this.flush();const gl=this.gl;gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(this.tex,3);gl.uniform1i(this.mode,1);gl.uniform3f(this.shade,...center,r);this.fan(center,pts,[1,1,1,1]);this.flush();gl.uniform1i(this.mode,0);gl.activeTexture(gl.TEXTURE0);
 }
}
export function overlayContext(layer:HTMLCanvasElement,retained=false){
 const gl=layer.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:true,preserveDrawingBuffer:retained});if(!gl)throw Error('WebGL2 required for '+layer.id);layer.dataset.renderer='webgl2';return gl;
}
