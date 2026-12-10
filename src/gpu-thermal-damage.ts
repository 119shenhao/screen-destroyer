import {thermalStage,thermalCrackPaths,thermalOutline,type ThermalCell,type ThermalPoint} from './thermal-damage.ts';

type Color=[number,number,number,number];
type Pass={cells:ThermalCell[];radius:number;color:Color;board?:boolean};
const rgba=(r:number,g:number,b:number,a=1):Color=>[r/255,g/255,b/255,a];
// Draw all cells at one depth before the next depth, so older damage cannot
// cover a deeper opening. The board pass uses the same screen-aligned coordinates.
export function thermalPasses(cells:ThermalCell[]):Pass[]{
 const lcd=cells.filter(c=>thermalStage(c.thermalDepth)>=2);
 const board=lcd.filter(c=>thermalStage(c.thermalDepth)>=3);
 const holes=board.filter(c=>thermalStage(c.thermalDepth)>=4);
 return [
  {cells:lcd,radius:12,color:rgba(64,44,37)},
  {cells:lcd,radius:10.7,color:rgba(20,21,27)},
  {cells:board,radius:10,color:rgba(52,42,35)},
  {cells:board,radius:8.8,color:rgba(23,26,22)},
  {cells:board,radius:7.9,color:rgba(255,255,255),board:true},
  {cells:holes,radius:8.8,color:rgba(48,38,30)},
  {cells:holes,radius:7.5,color:rgba(19,16,15)},
  {cells:holes,radius:6.5,color:rgba(3,4,5)}
 ];
}
class Mesh{
 private data=new Float32Array(4096);private n=0;
 reset(){this.n=0;}
 private vertex(p:ThermalPoint,c:Color){
  if(this.n+6>this.data.length){const next=new Float32Array(this.data.length*2);next.set(this.data);this.data=next;}
  const i=this.n,d=this.data;d[i]=p[0];d[i+1]=p[1];d[i+2]=c[0];d[i+3]=c[1];d[i+4]=c[2];d[i+5]=c[3];this.n+=6;
 }
 triangle(a:ThermalPoint,b:ThermalPoint,c:ThermalPoint,t:Color){this.vertex(a,t);this.vertex(b,t);this.vertex(c,t);}
 polygon(center:ThermalPoint,pts:ThermalPoint[],c:Color){
  for(let i=0;i<pts.length;i++)this.triangle(center,pts[i],pts[(i+1)%pts.length],c);
 }
 line(a:ThermalPoint,b:ThermalPoint,width:number,c:Color){
  const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);if(d<.00001)return;
  const x=-dy/d*width*.5,y=dx/d*width*.5;
  const p:ThermalPoint=[a[0]+x,a[1]+y],q:ThermalPoint=[a[0]-x,a[1]-y],u:ThermalPoint=[b[0]+x,b[1]+y],v:ThermalPoint=[b[0]-x,b[1]-y];
  this.triangle(p,q,u,c);this.triangle(q,v,u,c);
 }
 path(pts:ThermalPoint[],width:number,c:Color,dx=0,dy=0){
  const shifted=pts.map(p=>[p[0]+dx,p[1]+dy] as ThermalPoint);
  for(let i=1;i<shifted.length;i++)this.line(shifted[i-1],shifted[i],width,c);
  for(const p of shifted){const ring:ThermalPoint[]=Array.from({length:8},(_,i)=>[p[0]+Math.cos(i*Math.PI/4)*width*.5,p[1]+Math.sin(i*Math.PI/4)*width*.5]);this.polygon(p,ring,c);}
 }
 get vertices(){return this.data.subarray(0,this.n);}
}
// Native geometry renderer. Caller supplies the GPU-generated circuit board
// texture; no dynamic Canvas2D raster is accepted or created by this class.
export class GPUThermalDamage{
 private gl:WebGL2RenderingContext;private program:WebGLProgram;private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;
 private cracks=new WeakMap<ThermalCell,ReturnType<typeof thermalCrackPaths>>();
 private size:WebGLUniformLocation|null;private boardMode:WebGLUniformLocation|null;private boardTex:WebGLUniformLocation|null;private mesh=new Mesh();private capacity=1048584;private offset=0;
 constructor(gl:WebGL2RenderingContext){
  this.gl=gl;
  const compile=(type:number,src:string)=>{const sh=gl.createShader(type)!;gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh)||'Thermal shader failed');return sh;};
  const vs=compile(gl.VERTEX_SHADER,`#version 300 es
  layout(location=0) in vec2 pos;layout(location=1) in vec4 tint;
  uniform vec2 size;out vec4 v;out vec2 screenUV;
  void main(){screenUV=vec2(pos.x/size.x,1.-pos.y/size.y);gl_Position=vec4(screenUV*2.-1.,0.,1.);v=tint;}`);
  const fs=compile(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;in vec4 v;in vec2 screenUV;uniform bool boardMode;uniform sampler2D boardTex;out vec4 color;
  void main(){color=boardMode?texture(boardTex,screenUV):vec4(v.rgb*v.a,v.a);}`);
  const p=gl.createProgram()!;gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Thermal link failed');
  gl.deleteShader(vs);gl.deleteShader(fs);this.program=p;
  this.size=gl.getUniformLocation(p,'size');this.boardMode=gl.getUniformLocation(p,'boardMode');this.boardTex=gl.getUniformLocation(p,'boardTex');
  this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;
  gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,24,0);
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,24,8);
 }
 private flush(board=false){
  const gl=this.gl,v=this.mesh.vertices;if(!v.length)return;
  gl.uniform1i(this.boardMode,Number(board));const bytes=v.byteLength;if(this.capacity<bytes){this.capacity=Math.ceil(Math.max(131072,bytes*2)/24)*24;this.offset=0;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);}else if(this.offset+bytes>this.capacity){this.offset=0;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,this.offset,v);gl.drawArrays(gl.TRIANGLES,this.offset/24,v.length/6);this.offset+=bytes;this.mesh.reset();
 }
 draw(cells:ThermalCell[],w:number,h:number,board:WebGLTexture){
  const gl=this.gl;if(w<=0||h<=0)return;
  gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  gl.uniform2f(this.size,w,h);gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,board);gl.uniform1i(this.boardTex,3);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);this.mesh.reset();
  for(const c of cells){if(thermalStage(c.thermalDepth)<1)continue;
   let paths=this.cracks.get(c);if(!paths){paths=thermalCrackPaths(c);this.cracks.set(c,paths);}
   for(const p of paths){this.mesh.path(p.points,p.width+.75,rgba(16,12,19,p.alpha*.85),.5,.65);this.mesh.path(p.points,p.width,rgba(233,241,244,p.alpha));}
  }
  this.flush();gl.disable(gl.BLEND);
  for(const pass of thermalPasses(cells)){
   for(const c of pass.cells)this.mesh.polygon([c.x,c.y],thermalOutline(c,pass.radius),pass.color);
   this.flush(pass.board);
  }
  gl.activeTexture(gl.TEXTURE0);
 }
 // The shared material field must be the final opaque pass, regardless of
 // which weapon made a hole. Its coordinates and texture are screen-aligned.
 drawMaterials(patches:Iterable<{depth:2|3|4;points:ThermalPoint[];color?:string}>){
  const gl=this.gl;gl.disable(gl.BLEND);
  const groups=new Map<string,{depth:number;color:string;points:ThermalPoint[][]}>();
  for(const p of patches){
   const color=p.color??(p.depth===3?'board':p.depth===4?'#030405':'#020305');
   const key=p.depth+':'+color;let group=groups.get(key);
   if(!group){group={depth:p.depth,color,points:[]};groups.set(key,group);}
   group.points.push(p.points);
  }
  for(const group of [...groups.values()].sort((a,b)=>a.depth-b.depth||(a.color===b.color?0:a.color==='board'?-1:b.color==='board'?1:a.color.localeCompare(b.color)))){
   const hex=group.color==='board'?0xffffff:Number.parseInt(group.color.slice(1),16);
   const color=rgba(hex>>16&255,hex>>8&255,hex&255);
   for(const pts of group.points){
    if(pts.length<3)continue;
    const center:ThermalPoint=[0,0];for(const p of pts){center[0]+=p[0]/pts.length;center[1]+=p[1]/pts.length;}
    this.mesh.polygon(center,pts,color);
   }
   this.flush(group.color==='board');
  }
 }

}
