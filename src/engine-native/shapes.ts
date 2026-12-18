import {snapshot,appendRun} from './packed.ts';
import {program} from './renderer.ts';
import {RetainedBuffer} from './retained-buffer.ts';
import {lcdMaterialGLSL} from './lcd-material.ts';
import {thermalMaterialGLSL} from './thermal-material.ts';
export type Point=[number,number];
export type Ink=[number,number,number,number];
export const ink=(rgb:number,a=1):Ink=>[(rgb>>16&255)/255,(rgb>>8&255)/255,(rgb&255)/255,a];
// Explicit native material geometry. No Canvas-style path API, no per-shape
// uniform changes. Board sampling is aligned to the entire logical screen.
// Keep the original triangle order and full Float32 attributes. A triangle
// entirely outside one side of the padded scissor cannot touch its pixels.
// No polygon clipping, coordinate rounding or damage-state changes.
export function filterTileTriangles(data:Float32Array,start:number,end:number,
 left:number,top:number,right:number,bottom:number){
 let write=start;
 for(let i=start;i<end;i+=21){
  const ax=data[i],ay=data[i+1],bx=data[i+7],by=data[i+8],cx=data[i+14],cy=data[i+15];
  if((ax<left&&bx<left&&cx<left)||(ax>right&&bx>right&&cx>right)||
     (ay<top&&by<top&&cy<top)||(ay>bottom&&by>bottom&&cy>bottom)||
     (ax===bx&&ay===by)||(ax===cx&&ay===cy)||(bx===cx&&by===cy))continue;
  if(write!==i)data.copyWithin(write,i,i+21);
  write+=21;
 }
 return write;
}
const emptyStaging=new Float32Array(0);
export class NativeShapes{
 private p:WebGLProgram;private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;
 private maskOnly:WebGLUniformLocation|null;private lcd:WebGLUniformLocation|null;private size:WebGLUniformLocation|null;private board:WebGLUniformLocation|null;
 private data=new Float32Array(2048);private n=0;private capacity=0;private offset=0;
 private gl:WebGL2RenderingContext;private retained?:RetainedBuffer;private staticCount=0;
 constructor(gl:WebGL2RenderingContext){this.gl=gl;
  this.p=program(gl,`#version 300 es
  layout(location=0) in vec2 position;layout(location=1) in vec4 tint;layout(location=2) in float board;
  uniform vec2 size;out vec4 color;out vec2 uv;flat out float useBoard;
  void main(){uv=position/size;gl_Position=vec4(uv.x*2.-1.,1.-uv.y*2.,0.,1.);color=tint;useBoard=board;}`,`#version 300 es
  precision highp float;in vec4 color;in vec2 uv;flat in float useBoard;uniform bool maskOnly;uniform sampler2D boardImage,lcdImage;uniform vec2 size;out vec4 frag;
  ${lcdMaterialGLSL}
  ${thermalMaterialGLSL}
  void main(){if(maskOnly){frag=vec4(0.);return;}if(useBoard>7.5){frag=texelFetch(lcdImage,ivec2(gl_FragCoord.xy),0);return;}if(useBoard>6.5){frag=vec4(tornFilm(uv*size),1.);return;}if(useBoard>5.5){frag=vec4(scorchedRim(uv*size,color.rgb),1.);return;}if(useBoard>4.5){frag=vec4(burnedPCB(uv*size,texture(boardImage,uv).rgb),1.);return;}if(useBoard>3.5){frag=vec4(burnedFilm(uv*size),1.);return;}if(useBoard>.5&&useBoard<1.5){frag=texture(boardImage,uv);return;}if(useBoard>2.5){frag=vec4(damagedLCD(uv*size,color.rgb),1.);return;}if(useBoard>1.5){vec2 p=uv*size;vec2 cell=floor(p*2.5);vec3 h=fract(vec3(cell.xyx)*.1031);h+=dot(h,h.yzx+33.33);float grain=fract((h.x+h.y)*h.z);float brush=.5+.5*sin(p.y*7.7+p.x*.27);float weave=.5+.5*sin(p.x*5.8-p.y*.33);float sweep=.5+.5*sin((p.x+p.y*.33)*.047);vec3 base=vec3(.255,.274,.30)+vec3(.075)*sweep+vec3(.027)*(grain-.5)+vec3(.022)*(brush-.5)+vec3(.011)*(weave-.5);frag=vec4(base,1.);return;}frag=vec4(color.rgb*color.a,color.a);}`);
  this.maskOnly=gl.getUniformLocation(this.p,'maskOnly');this.lcd=gl.getUniformLocation(this.p,'lcdImage');this.size=gl.getUniformLocation(this.p,'size');this.board=gl.getUniformLocation(this.p,'boardImage');this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);for(const [i,n,off] of [[0,2,0],[1,4,8],[2,1,24]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,28,off);}
 }
 private v(x:number,y:number,c:Ink,b:number){const i=this.n;if(i+7>this.data.length){const d=new Float32Array(this.data.length*2);d.set(this.data);this.data=d;}const d=this.data;d[i]=x;d[i+1]=y;d[i+2]=c[0];d[i+3]=c[1];d[i+4]=c[2];d[i+5]=c[3];d[i+6]=b;this.n+=7;}
 private tri(a:Point,b:Point,c:Point,color:Ink,board=0){this.v(a[0],a[1],color,board);this.v(b[0],b[1],color,board);this.v(c[0],c[1],color,board);}
 polygon(x:number,y:number,points:Point[],color:Ink,board=0){for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];this.v(x,y,color,board);this.v(a[0],a[1],color,board);this.v(b[0],b[1],color,board);}}
 bevel(x:number,y:number,points:Point[],width:number,light:Ink,dark:Ink){for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],inset=(p:Point):Point=>{const dx=p[0]-x,dy=p[1]-y,r=Math.hypot(dx,dy),f=Math.max(0,r-width)/Math.max(.0001,r);return [x+dx*f,y+dy*f];};const A=inset(a),B=inset(b),t=(a[1]+b[1])*.5<y?light:dark;this.tri(a,b,B,t);this.tri(a,B,A,t);}}
 gradientPolygon(x:number,y:number,points:Point[],colorAt:(x:number,y:number)=>Ink){for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];this.v(x,y,colorAt(x,y),0);this.v(a[0],a[1],colorAt(a[0],a[1]),0);this.v(b[0],b[1],colorAt(b[0],b[1]),0);}}
 radialPolygon(x:number,y:number,points:Point[],stops:readonly (readonly [number,Ink])[]){const rings=stops[0][0]>0?[[0,stops[0][1]] as const,...stops]:stops;for(let i=1;i<rings.length;i++){const [r0,c0]=rings[i-1],[r1,c1]=rings[i];for(let j=0;j<points.length;j++){const a=points[j],b=points[(j+1)%points.length],ax=a[0]-x,ay=a[1]-y,bx=b[0]-x,by=b[1]-y;this.v(x+ax*r0,y+ay*r0,c0,0);this.v(x+ax*r1,y+ay*r1,c1,0);this.v(x+bx*r1,y+by*r1,c1,0);if(r0>0){this.v(x+ax*r0,y+ay*r0,c0,0);this.v(x+bx*r1,y+by*r1,c1,0);this.v(x+bx*r0,y+by*r0,c0,0);}}}}
 radial(x:number,y:number,r:number,stops:readonly (readonly [number,Ink])[],segments=32){const pts:Point[]=[];for(let i=0;i<segments;i++){const a=i*Math.PI*2/segments;pts.push([x+Math.cos(a)*r,y+Math.sin(a)*r]);}this.radialPolygon(x,y,pts,stops);}
 circle(x:number,y:number,r:number,color:Ink,segments=24){const points:Point[]=[];for(let i=0;i<segments;i++){const a=i*Math.PI*2/segments;points.push([x+Math.cos(a)*r,y+Math.sin(a)*r]);}this.polygon(x,y,points,color);}
 rect(x:number,y:number,w:number,h:number,c:Ink){this.tri([x,y],[x+w,y],[x+w,y+h],c);this.tri([x,y],[x+w,y+h],[x,y+h],c);}
 // Rounded joins; two triangles per segment and small round caps.
 path(points:Point[],width:number,c:Ink,dx=0,dy=0){const r=width/2;for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],x=b[0]-a[0],y=b[1]-a[1],d=Math.hypot(x,y);if(d<1e-7)continue;const nx=-y/d*r,ny=x/d*r,p:Point=[a[0]+dx+nx,a[1]+dy+ny],q:Point=[a[0]+dx-nx,a[1]+dy-ny],u:Point=[b[0]+dx+nx,b[1]+dy+ny],v:Point=[b[0]+dx-nx,b[1]+dy-ny];this.tri(p,q,u,c);this.tri(q,v,u,c);}for(const p of points)this.circle(p[0]+dx,p[1]+dy,r,c,8);}
 seal(){this.retained?.seal();}
 dispose(){this.gl.deleteBuffer(this.buffer);this.gl.deleteVertexArray(this.vao);this.retained?.dispose();}
 retain(append=false){if(!this.n&&!this.retained)return 0;this.retained??=new RetainedBuffer(this.gl,[[0,2,0],[1,4,8],[2,1,24]],28,false);const bytes=this.retained.update(this.data,this.n,append);this.staticCount=this.retained.length/7;this.n=0;return bytes;}
 // Material tiles upload synchronously in sequence. Hand back the staging
 // allocation after upload instead of pinning each tile's peak on the JS heap.
 beginTile(staging:Float32Array<ArrayBuffer>){
  this.n=0;
  this.data=staging;
 }
 endTile(){
  const staging=this.data;
  this.data=emptyStaging;
  return staging;
 }
 filterTile(first:number,x:number,y:number,pad:number){
  this.n=filterTileTriangles(this.data,first*7,this.n,x-pad,y-pad,x+64+pad,y+64+pad);
 }
 get vertexCount(){return this.n/7;}
 drawRetained(w:number,h:number,board:WebGLTexture,lcd?:WebGLTexture,pass?:{draw(gl:WebGL2RenderingContext,maskOnly:WebGLUniformLocation|null):void}){if(!this.staticCount)return;const gl=this.gl;gl.useProgram(this.p);gl.bindVertexArray(this.retained!.vao);if(lcd){gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,lcd);}gl.uniform1i(this.lcd,lcd?2:1);gl.uniform2f(this.size,w,h);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,board);gl.uniform1i(this.board,1);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);if(pass)pass.draw(gl,this.maskOnly);else gl.drawArrays(gl.TRIANGLES,0,this.staticCount);gl.activeTexture(gl.TEXTURE0);}
 // A dedicated instance packs all residue passes before the first draw.
 get packedCount(){return this.n/7;}
 takePacked(previous?:Float32Array){
  const out=snapshot(this.data,this.n,previous);this.n=0;
  return out;
 }
 appendPacked(data:Float32Array,opacity:number){
  this.data=appendRun(this.data,this.n,data,opacity,7,5);
  this.n+=data.length;
 }
 uploadPacked(){
  const gl=this.gl,bytes=this.n*4;
  if(!bytes)return 0;
  gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  if(this.capacity<bytes||this.capacity>bytes*4)this.capacity=Math.ceil(bytes/16384)*16384;
  gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.STREAM_DRAW);
  gl.bufferSubData(gl.ARRAY_BUFFER,0,this.data,0,this.n);
  this.n=this.offset=0;
  return bytes;
 }
 drawPacked(w:number,h:number,board:WebGLTexture,start:number,count:number){
  const gl=this.gl;
  gl.useProgram(this.p);gl.uniform1i(this.lcd,1);gl.bindVertexArray(this.vao);
  gl.uniform2f(this.size,w,h);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,board);gl.uniform1i(this.board,1);
  gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.drawArrays(gl.TRIANGLES,start,count);gl.activeTexture(gl.TEXTURE0);
 }
 draw(w:number,h:number,board:WebGLTexture,erase=false){if(!this.n)return 0;const gl=this.gl,bytes=this.n*4;gl.useProgram(this.p);gl.uniform1i(this.lcd,1);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  if(this.capacity<bytes||this.offset+bytes>this.capacity){this.capacity=Math.ceil(Math.max(this.capacity,524288,bytes*2)/28)*28;this.offset=0;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);}
  gl.bufferSubData(gl.ARRAY_BUFFER,this.offset,this.data,0,this.n);gl.uniform2f(this.size,w,h);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,board);gl.uniform1i(this.board,1);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(erase?gl.ZERO:gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.TRIANGLES,this.offset/28,this.n/7);this.n=0;this.offset+=bytes;gl.activeTexture(gl.TEXTURE0);return bytes;
 }
}
