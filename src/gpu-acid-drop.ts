import {triangles,type Point} from './gpu-mesh.ts';
type Matrix=[number,number,number,number,number,number];
export type AcidDrop={x:number;y:number;angle:number;ox:number;oy:number;w:number;h:number;alpha:number};
// Same cubic and quadratic subdivisions as GPUVector; generate once, not per droplet.
function mesh(){
 const outline:Point[]=[[20,2]];
 const cubic=(b:Point,c:Point,d:Point)=>{const a=outline[outline.length-1];for(let i=1;i<=16;i++){const t=i/16,u=1-t;outline.push([u*u*u*a[0]+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*d[0],u*u*u*a[1]+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*d[1]]);}};
 cubic([25,15],[37,23],[37,33]);cubic([37,49],[3,49],[3,33]);cubic([3,23],[14,15],[20,2]);outline.pop();
 const data:number[]=[];
 const vertex=(p:Point,prev:Point,next:Point,kind:number,side:number,rad=0)=>data.push(...p,...prev,...next,kind,side,rad);
 for(const tri of triangles(outline))for(const p of tri)vertex(p,p,p,0,0);
 const line:Point[]=Array.from({length:13},(_,i)=>{const t=i/12,u=1-t;return [u*u*12+2*u*t*7+t*t*9,u*u*19+2*u*t*27+t*t*34];});
 const v=(i:number,side:number)=>vertex(line[i],line[Math.max(0,i-1)],line[Math.min(12,i+1)],i===0?1:i===12?2:3,side);
 for(let i=0;i<12;i++){v(i,1);v(i,-1);v(i+1,1);v(i,-1);v(i+1,-1);v(i+1,1);}
 for(const i of [0,12]){const p=line[i],other=line[i===0?1:11];for(let j=1;j<=8;j++){vertex(p,other,p,4,0,0);vertex(p,other,p,4,-Math.PI/2+(j-1)*Math.PI/8,1);vertex(p,other,p,4,-Math.PI/2+j*Math.PI/8,1);}}
 return new Float32Array(data);
}
const vertices=mesh();
export class GPUAcidDrops{
 private program:WebGLProgram;private vao:WebGLVertexArrayObject;private instances:WebGLBuffer;private size:WebGLUniformLocation|null;private data=new Float32Array(8*128);private capacity=65536;private offset=0;
 constructor(private gl:WebGL2RenderingContext){
  const compile=(kind:number,src:string)=>{const s=gl.createShader(kind)!;gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'Acid drop shader');return s;};
  const vs=compile(gl.VERTEX_SHADER,`#version 300 es
  layout(location=0) in vec2 pos;layout(location=1) in vec2 prev;layout(location=2) in vec2 next;layout(location=3) in vec3 kind;
  layout(location=4) in vec4 transform;layout(location=5) in vec4 pose;uniform vec2 size;
  out float localX;flat out float highlight;flat out float alpha;
  vec2 normal(vec2 v){return vec2(-v.y,v.x)/max(length(v),.0000001);}
  void main(){mat2 m=mat2(transform.xy,transform.zw);vec2 p=m*pos+pose.xy;
   float r=.5*sqrt(abs(determinant(m)));
   if(kind.x>0.&&kind.x<4.){vec2 a=normal(m*(pos-prev)),b=normal(m*(next-pos));
    vec2 n=kind.x==1.?b:kind.x==2.?a:(a+b)/max(.35,1.+dot(a,b));p+=n*r*kind.y;}
   else if(kind.x==4.){vec2 d=m*(pos-prev);float t=atan(d.y,d.x)+kind.y;p+=vec2(cos(t),sin(t))*r*kind.z*pose.w;}
   localX=pos.x;highlight=kind.x>0.?1.:0.;alpha=pose.z;
   gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);
  }`);
  const fs=compile(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;in float localX;flat in float highlight;flat in float alpha;out vec4 color;
  vec4 pm(vec3 rgb,float a){return vec4(rgb/255.*a,a);}
  void main(){if(highlight>.5){color=pm(vec3(225,239,155),.85)*alpha;return;}
   float t=clamp((localX-3.)/34.,0.,1.);
   vec4 a=pm(vec3(59,85,15),.9),b=pm(vec3(172,202,61),.9),c=pm(vec3(214,229,117),.85),d=pm(vec3(111,150,30),.94),e=pm(vec3(42,65,14),.95);
   color=(t<.28?mix(a,b,t/.28):t<.5?mix(b,c,(t-.28)/.22):t<.74?mix(c,d,(t-.5)/.24):mix(d,e,(t-.74)/.26))*alpha;
  }`);
  const p=gl.createProgram()!;gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Acid drop link');this.program=p;this.size=gl.getUniformLocation(p,'size');
  this.vao=gl.createVertexArray()!;gl.bindVertexArray(this.vao);const shape=gl.createBuffer()!;gl.bindBuffer(gl.ARRAY_BUFFER,shape);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===3?3:2,gl.FLOAT,false,36,i*8);}
  this.instances=gl.createBuffer()!;gl.bindBuffer(gl.ARRAY_BUFFER,this.instances);gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);
  for(let i=4;i<6;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,(i-4)*16);gl.vertexAttribDivisor(i,1);}
 }
 draw(items:AcidDrop[],m:Matrix,w:number,h:number,round:boolean){
  let n=0;const [a,b,c,d,e,f]=m;
  for(const p of items){if(p.alpha<=0||p.w<=0||p.h<=0)continue;
   const co=Math.cos(p.angle),si=Math.sin(p.angle),A=a*co+c*si,B=b*co+d*si,C=-a*si+c*co,D=-b*si+d*co;
   const X=a*p.x+c*p.y+e+A*p.ox+C*p.oy,Y=b*p.x+d*p.y+f+B*p.ox+D*p.oy;
   const ax=A*p.w/40,ay=B*p.w/40,bx=C*p.h/48,by=D*p.h/48;
   const cx=X+20*ax+24*bx,cy=Y+20*ay+24*by,rx=22*Math.abs(ax)+26*Math.abs(bx)+2,ry=22*Math.abs(ay)+26*Math.abs(by)+2;
   if(cx+rx<0||cy+ry<0||cx-rx>w||cy-ry>h)continue;
   if(n+8>this.data.length){const next=new Float32Array(this.data.length*2);next.set(this.data);this.data=next;}
   this.data.set([ax,ay,bx,by,X,Y,p.alpha,Number(round)],n);n+=8;
  }
  if(!n)return;
  const gl=this.gl;gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.instances);
  const bytes=n*4;if(this.capacity<bytes||this.offset+bytes>this.capacity){this.capacity=Math.max(this.capacity,bytes*2);this.offset=0;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);}
  gl.bufferSubData(gl.ARRAY_BUFFER,this.offset,this.data,0,n);for(let i=4;i<6;i++)gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,this.offset+(i-4)*16);this.offset+=bytes;gl.uniform2f(this.size,w,h);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLES,0,vertices.length/9,n/8);
 }
}
