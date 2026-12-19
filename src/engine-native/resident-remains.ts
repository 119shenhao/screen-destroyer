import type {Command,RemainsList} from './remains.ts';
import {program} from './renderer.ts';

// One RGBA32F row per mark. Pass ordering changes only the compact table
// of instance addresses, never the records of stationary neighbors.
const width=1024,rows=256;
const vertex=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec2 circle;
layout(location=1) in uint address;
uniform highp sampler2D records;
uniform vec4 age[64];
uniform int kind;
uniform vec2 size;
uniform float pixel;
flat out vec4 tint;
out vec2 local;
flat out vec2 dimensions;
vec4 loadAt(ivec2 p,int offset){return texelFetch(records,p+ivec2(offset,0),0);}
void main(){
 int row=int(address>>10u);
 ivec2 base=ivec2(int(address&1023u),row);
 float fade=clamp((5.-age[row/4][row%4])/1.4,0.,1.);
 vec4 a=loadAt(base,0),b=loadAt(base,1);
 vec2 p;
 vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));
 local=vec2(0.);dimensions=vec2(0.);
 if(kind==0){
  // A fan uses the original center and edge order. Surplus vertices
  // repeat the closing point and produce only degenerate triangles.
  int i=gl_VertexID-1;
  if(i<0)p=a.xy;
  else{
   if(i>=int(b.z))i=0;
   vec4 xy=loadAt(base,2+i/2);
   p=(i&1)==0?xy.xy:xy.zw;
  }
  tint=vec4(a.zw,b.x,b.y*fade);
 }else if(kind==1){
  float radius=loadAt(base,2).x;
  vec2 delta=a.zw-a.xy;
  float len=max(length(delta),.0001);
  vec2 axis=delta/len,normal=vec2(-axis.y,axis.x);
  float pad=radius+pixel;
  local=vec2(mix(-pad,len+pad,q.x),mix(-pad,pad,q.y));
  p=a.xy+axis*local.x+normal*local.y;
  dimensions=vec2(len,radius);
  tint=vec4(b.rgb,b.a*fade);
 }else if(kind==2){
  vec4 c=loadAt(base,2);
  p=a.xy+a.zw*circle.x+b.xy*circle.y;
  tint=vec4(b.zw,c.x,c.y*fade);
 }else{
  vec4 uv=loadAt(base,2);
  vec2 anchor=loadAt(base,3).xy;
  p=(a.xy+q*a.zw)*b.xy;
  float co=cos(b.z),si=sin(b.z);
  p=anchor+vec2(co*p.x-si*p.y,si*p.x+co*p.y);
  local=uv.xy+q*uv.zw;
  tint=vec4(b.w*fade);
 }
 gl_Position=vec4(p/size*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
precision highp int;
uniform int kind;
uniform float pixel;
uniform sampler2D atlas;
flat in vec4 tint;
in vec2 local;
flat in vec2 dimensions;
out vec4 frag;
void main(){
 if(kind==3){frag=texture(atlas,local)*tint.a;return;}
 float alpha=tint.a;
 if(kind==1){
  float dist=length(vec2(local.x-clamp(local.x,0.,dimensions.x),local.y));
  alpha*=1.-smoothstep(dimensions.y-pixel*.5,dimensions.y+pixel*.5,dist);
 }
 frag=vec4(tint.rgb*alpha,alpha);
}`;

type Slot={row:number;revision:number};
type Span={kind:number;texture?:WebGLTexture;start:number;count:number;vertices:number};
// Programs are shared per context. Two independent BugDraw instances
// (e.g. the reference and candidate) must never share their age table.
const owner=new WeakMap<WebGLProgram,ResidentRemains>();
export class ResidentRemains{
 private gl:WebGL2RenderingContext;
 private records:WebGLTexture;
 private vao:WebGLVertexArrayObject;
 private circle:WebGLBuffer;
 private order:WebGLBuffer;
 private p:WebGLProgram;
 private loc:{age:WebGLUniformLocation|null;kind:WebGLUniformLocation|null;size:WebGLUniformLocation|null;pixel:WebGLUniformLocation|null};
 private slots=new Map<RemainsList,Slot>();
 private free=Array.from({length:rows},(_,i)=>rows-1-i);
 private ages=new Float32Array(rows);
 private rowData=new Float32Array(width*4);
 private keys=new Uint32Array(4096);
 private spans:Span[]=[];
 private n=0;
 private tableDirty=true;
 private ageDirty=true;
 bytes=0;
 draws=0;
 writes=0;
 constructor(gl:WebGL2RenderingContext){
  this.gl=gl;
  const p=this.p=program(gl,vertex,fragment);
  gl.useProgram(p);
  const u=(name:string)=>gl.getUniformLocation(p,name);
  this.loc={age:u('age[0]'),kind:u('kind'),size:u('size'),pixel:u('pixel')};
  gl.uniform1i(u('records'),3);gl.uniform1i(u('atlas'),0);
  this.records=gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.records);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,width,rows);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.activeTexture(gl.TEXTURE0);
  this.vao=gl.createVertexArray()!;gl.bindVertexArray(this.vao);
  this.circle=gl.createBuffer()!;this.order=gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER,this.circle);
  const fan=new Float32Array(68);
  for(let i=0;i<=32;i++){
   const a=(i%32)*Math.PI/16;
   fan[i*2+2]=Math.cos(a);fan[i*2+3]=Math.sin(a);
  }
  gl.bufferData(gl.ARRAY_BUFFER,fan,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,8,0);
  gl.enableVertexAttribArray(1);gl.vertexAttribDivisor(1,1);
 }
 dispose(){
  const gl=this.gl;
  if(owner.get(this.p)===this)owner.delete(this.p);
  gl.deleteTexture(this.records);gl.deleteBuffer(this.circle);gl.deleteBuffer(this.order);
  gl.deleteVertexArray(this.vao);this.slots.clear();
 }
 private pack(list:RemainsList,row:number){
  const d=this.rowData;
  let k=0;
  for(const c of list.commands){
   c.address=row*width+k/4;
   const a=c.data;
   if(c.kind===0){
    const count=a.length/21;
    if(count>32||k+8+4*Math.ceil(count/2)>d.length)return 0;
    for(let i=0;i<6;i++)d[k++]=a[i];
    d[k++]=count;d[k++]=0;
    for(let i=7;i<a.length;i+=21){d[k++]=a[i];d[k++]=a[i+1];}
    if(count%2)k+=2;
   }else if(c.kind===3){
    for(const item of c.items!){
     if(item.clip||k+16>d.length)return 0;
     const t=item.asset;
     d[k++]=item.left;d[k++]=item.top;d[k++]=item.w;d[k++]=item.h;
     d[k++]=item.sx;d[k++]=item.sy;d[k++]=item.angle;d[k++]=item.alpha??1;
     d[k++]=t.u;d[k++]=t.v;d[k++]=t.uw;d[k++]=t.vh;
     d[k++]=item.x;d[k++]=item.y;k+=2;
    }
   }else{
    const stride=c.kind===1?9:10;
    if(k+12*a.length/stride>d.length)return 0;
    for(let i=0;i<a.length;i+=stride){
     for(let j=0;j<stride;j++)d[k+j]=a[i+j];
     k+=12;
    }
   }
  }
  return k;
 }
 prepare(lists:RemainsList[]){
  const gl=this.gl,active=new Set(lists);
  this.bytes=this.writes=0;
  for(const [list,slot] of this.slots)if(!active.has(list)){
   this.slots.delete(list);this.free.push(slot.row);
  }
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.records);
  for(const list of lists){
   let slot=this.slots.get(list);
   if(!slot){
    slot={row:this.free.pop()!,revision:-1};
    this.slots.set(list,slot);
   }
   const row=slot.row;
   // Simulation age is pause-aware and capped by the game's time step.
   const age=Math.fround(list.age>3.6?list.age:0);
   if(this.ages[row]!==age){this.ageDirty=true;this.ages[row]=age;}
   if(slot.revision===list.geometryRevision)continue;
   const n=this.pack(list,row);
   if(!n){gl.activeTexture(gl.TEXTURE0);return false;}
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,row,n/4,1,gl.RGBA,gl.FLOAT,this.rowData,0);
   this.bytes+=n*4;this.writes++;
   slot.revision=list.geometryRevision;
  }
  gl.activeTexture(gl.TEXTURE0);
  return true;
 }
 begin(){this.n=0;this.spans.length=0;}
 private push(key:number){
  if(this.n===this.keys.length){
   const next=new Uint32Array(this.n*2);next.set(this.keys);this.keys=next;
  }
  if(this.keys[this.n]!==key){this.keys[this.n]=key;this.tableDirty=true;}
  this.n++;
 }
 group(kind:number,commands:Command[]){
  const start=this.n;
  let vertices=kind===2?34:4;
  for(const c of commands){
   const key=c.address!;
   if(kind===3){
    let j=0;
    for(const item of c.items!){
     const texture=item.asset.page.texture,prev=this.spans[this.spans.length-1];
     if(prev?.kind===3&&prev.texture===texture)prev.count++;
     else this.spans.push({kind,texture,start:this.n,count:1,vertices});
     this.push(key+4*j++);
    }
   }else if(kind===0){
    vertices=Math.max(vertices,2+c.data.length/21);
    this.push(key);
   }else{
    const n=c.data.length/(kind===1?9:10);
    for(let j=0;j<n;j++)this.push(key+3*j);
   }
  }
  if(kind!==3)this.spans.push({kind,start,count:this.n-start,vertices});
 }
 private uploaded=0;
 render(w:number,h:number,pixel:number,board:WebGLTexture){
  const gl=this.gl;
  this.draws=this.spans.length;
  if(!this.n)return 0;
  let bytes=0;
  gl.useProgram(this.p);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.order);
  if(this.tableDirty||this.n>this.uploaded){
   gl.bufferData(gl.ARRAY_BUFFER,this.keys.byteLength,gl.STREAM_DRAW);
   gl.bufferSubData(gl.ARRAY_BUFFER,0,this.keys,0,this.n);
   bytes+=this.n*4;this.tableDirty=false;this.uploaded=this.n;
  }
  gl.uniform2f(this.loc.size,w,h);gl.uniform1f(this.loc.pixel,pixel);
  if(this.ageDirty||owner.get(this.p)!==this){
   owner.set(this.p,this);
   gl.uniform4fv(this.loc.age,this.ages);this.ageDirty=false;bytes+=this.ages.byteLength;
  }
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.records);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,board);
  gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  for(const s of this.spans){
   if(s.texture)gl.bindTexture(gl.TEXTURE_2D,s.texture);
   gl.uniform1i(this.loc.kind,s.kind);
   gl.vertexAttribIPointer(1,1,gl.UNSIGNED_INT,4,s.start*4);
   gl.drawArraysInstanced(s.kind===0||s.kind===2?gl.TRIANGLE_FAN:gl.TRIANGLE_STRIP,0,s.vertices,s.count);
  }
  return bytes;
 }
}
