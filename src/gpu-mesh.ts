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
 private fallback:WebGLTexture;
 private size:WebGLUniformLocation|null;private mode:WebGLUniformLocation|null;private tex:WebGLUniformLocation|null;private shade:WebGLUniformLocation|null;
 private data=new Float32Array(8192);private used=0;private gpuCapacity=2097168;private gpuOffset=0;private gradientOffsets=new Float32Array(8);private gradientColors=new Float32Array(32);
 private solidCache=new Map<string,Float32Array>();
 private gradientUniforms:Record<string,WebGLUniformLocation|null>={};
 constructor(gl:WebGL2RenderingContext){
  this.gl=gl;
  const compile=(kind:number,source:string)=>{const sh=gl.createShader(kind)!;gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh)||'Mesh shader failed');return sh;};
  const vs=compile(gl.VERTEX_SHADER,`#version 300 es
 layout(location=0) in vec2 pos;layout(location=1) in vec4 tint;uniform vec2 size;out vec4 v;out vec2 uv;out vec2 p;
 void main(){p=pos;uv=vec2(pos.x/size.x,1.-pos.y/size.y);gl_Position=vec4(uv*2.-1.,0.,1.);v=tint;}`);
  const fs=compile(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;in vec4 v;in vec2 uv;in vec2 p;uniform int mode;uniform sampler2D board;uniform vec3 shade;out vec4 color;
 uniform vec3 invX,invY;uniform vec4 gradAB;uniform vec2 radii;uniform vec4 effectBox;uniform vec4 effectArgs;uniform int stopCount;uniform float offsets[8];uniform vec4 colors[8];
 vec4 gradientColor(float t){vec4 c=colors[0];for(int i=1;i<8;i++){if(i>=stopCount)break;float lo=offsets[i-1],hi=offsets[i];if(t>=lo)c=mix(colors[i-1],colors[i],clamp((t-lo)/max(.00001,hi-lo),0.,1.));}return c;}
 float sm(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
 float hash21(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
 float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);}
 vec4 procedural(int k,vec2 uv){
  vec2 q=uv*2.-1.;float seed=effectArgs.x,t=effectArgs.y,r=length(q);
  if(k==4){ // cold vapor, same widening envelope as the original mist
   float u=uv.x,span=clamp(effectArgs.z,12.,1000.),flow=u*span*.035-t*18.;
   float center=(noise2(vec2(flow*.65,13.4))-.5)*(.05+.28*u),radius=(.09+.84*pow(u,.8))*(.88+.24*noise2(vec2(flow*.8,4.1)));
   float l=(q.y-center)/radius,broad=noise2(vec2(flow+q.y*1.7,q.y*4.8+t*.8)),fine=noise2(vec2(flow*2.1,q.y*11.3-t*2.));
   float density=sm(1.-abs(l)/1.12)*(.34+.78*broad+.18*fine),core=exp(-l*l*5.)*(.26+.27*(1.-u));
   float a=clamp((density*.65+core)*sm(u/.018)*(1.-sm((u-.86)/.14))*(.93-.24*u),0.,.87);
   float white=clamp(.42+.45*broad+.13*fine,0.,1.);return vec4((vec3(185,218,237)+vec3(65,34,18)*white)/255.,a);
  }
  if(k==5){ // seeded frost haze
   float n=noise2(uv*7.2+vec2(seed*7.,seed*11.)),fine=noise2(uv*37.6+vec2(seed*5.,0.));
   float a=sm((1.-r)/.40)*clamp((1.-r*.55)*(.49+n*.51)+(fine-.5)*.27,0.,1.)*205./255.;
   return vec4((vec3(202,228,242)+fine*vec3(39,23,13))/255.,a);
  }
  if(k==6){ // acid etch and fine pitting
   float v=effectArgs.z,rr=28.+v*8.,d=length(q*48./rr),a=atan(q.y,q.x);
   float edge=1.+.12*sin(a*5.+seed)+.08*cos(a*9.+seed*2.);
   float f=clamp((edge-d)/.40,0.,1.),grain=hash21(floor(uv*96.)+seed*37.),deep=v*.65+clamp(1.-d,0.,1.)*.35;
   vec3 col=(vec3(143,164,49)-vec3(99,115,25)*deep)*(.7+grain*.3)/255.;
   return vec4(col,f*(.50+v*.44));
  }
  if(k==7){ // attached insect fire, animated directly in the fragment shader
   float u=1.-uv.y,xx=uv.x*47.,yy=uv.y*63.;
   float curl=sin(u*12.-t)*.15*u+sin(u*22.+t*2.)*.07,width=(.12+.5*sin(3.14159265*pow(u,.68)))*(1.-u*.67);
   float n=sin(xx*.38+yy*.26+t)*.1+sin(xx*.79-yy*.48-t*2.)*.07,body=1.-abs(q.x-curl)/max(.05,width);
   float a=sm((body+n)*2.3)*sm(u/.08)*sm((1.-u)/.18)*245./255.,hot=clamp(body*.78+(1.-u)*.48+n,0.,1.);
   return vec4(vec3(195.+60.*hot,31.+211.*hot,3.+182.*hot*hot*hot)/255.,a);
  }
  // World-space smoke sprite composed from seven soft lobes in shader.
  vec4 c=vec4(0.);
  for(int i=0;i<7;i++){float j=float(i),a=j*2.39996+seed*.7,rad=7.+sin(j*3.+seed)*4.,rr=15.+sin(j*1.3+seed)*4.;
   float d=length(q*32.-vec2(cos(a),sin(a))*rad)/rr;
   vec4 col=d<.42?mix(vec4(104.,103.,101.,.47),vec4(74.,73.,72.,.35),clamp(d/.42,0.,1.)):d<.78?mix(vec4(74.,73.,72.,.35),vec4(55.,54.,53.,.13),clamp((d-.42)/.36,0.,1.)):vec4(55.,54.,53.,.13*(1.-clamp((d-.78)/.22,0.,1.)));
   col.rgb/=255.;c=vec4(col.rgb*col.a,col.a)+c*(1.-col.a);
  }return vec4(c.rgb/max(.00001,c.a),c.a);
 }
 void main(){
  if(mode==1){float d=length(p-shade.xy)/max(.01,shade.z);float a=d<.72?mix(0.,.18,clamp((d-.42)/.30,0.,1.)):mix(.18,.72,clamp((d-.72)/.41,0.,1.));color=vec4(texture(board,uv).rgb*(1.-a),1.);}
  else if(mode>=4){vec2 q=vec2(dot(invX,vec3(p,1.)),dot(invY,vec3(p,1.)));vec4 c=procedural(mode,clamp((q-effectBox.xy)/effectBox.zw,0.,1.));color=vec4(c.rgb*c.a,c.a)*v.a;}
  else if(mode>=2){vec2 q=vec2(dot(invX,vec3(p,1.)),dot(invY,vec3(p,1.)));vec2 d=q-gradAB.xy,b=gradAB.zw-gradAB.xy;float t=0.;
   if(mode==2)t=dot(d,b)/max(.00001,dot(b,b));
   else{float dr=radii.y-radii.x,a=dot(b,b)-dr*dr,B=-2.*(dot(d,b)+radii.x*dr),C=dot(d,d)-radii.x*radii.x;if(dot(b,b)<.00001)t=(length(d)-radii.x)/max(.00001,dr);else if(abs(a)<.00001)t=-C/(abs(B)<.00001?.00001:B);else{float z=sqrt(max(0.,B*B-4.*a*C));float t1=(-B-z)/(2.*a),t2=(-B+z)/(2.*a);t=max(radii.x+t1*dr>=0.?t1:-10000.,radii.x+t2*dr>=0.?t2:-10000.);}}
   color=gradientColor(clamp(t,0.,1.))*v.a;
  }else color=vec4(v.rgb*v.a,v.a);
 }`);
  const p=gl.createProgram()!;gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Mesh link failed');
  this.program=p;for(const name of ['invX','invY','gradAB','radii','stopCount','offsets[0]','colors[0]','effectBox','effectArgs'])this.gradientUniforms[name]=gl.getUniformLocation(p,name);this.size=gl.getUniformLocation(p,'size');this.mode=gl.getUniformLocation(p,'mode');this.tex=gl.getUniformLocation(p,'board');this.shade=gl.getUniformLocation(p,'shade');
  this.fallback=gl.createTexture()!;gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.fallback);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.activeTexture(gl.TEXTURE0);
  this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.gpuCapacity,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,24,8);
 }
 begin(w:number,h:number,W=390,H=h/w*W,clear=true){
  const gl=this.gl;this.used=0;gl.viewport(0,0,w,h);if(clear){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}
  gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.uniform2f(this.size,W,H);gl.uniform1i(this.mode,0);gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.fallback);gl.uniform1i(this.tex,3);gl.activeTexture(gl.TEXTURE0);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 }
 // Cache explicitly designated solid geometry; build must not flush or change the GPU program.
 cachedSolid(key:string,x:number,y:number,build:()=>void){
  const cached=this.solidCache.get(key);
  if(!cached){const start=this.used;build();const end=this.used;if(end<=start)return;const data=this.data.slice(start,end);for(let i=0;i<data.length;i+=6){data[i]-=x;data[i+1]-=y;}if(this.solidCache.size>=128)this.solidCache.delete(this.solidCache.keys().next().value!);this.solidCache.set(key,data);return;}
  const end=this.used+cached.length;if(end>this.data.length){const next=new Float32Array(Math.max(end,this.data.length*2));next.set(this.data);this.data=next;}
  this.data.set(cached,this.used);for(let i=this.used;i<end;i+=6){this.data[i]+=x;this.data[i+1]+=y;}this.used=end;
 }
 private vertex(p:Point,c:Color){if(this.used+6>this.data.length){const n=new Float32Array(this.data.length*2);n.set(this.data);this.data=n;}const i=this.used,d=this.data;d[i]=p[0];d[i+1]=p[1];d[i+2]=c[0];d[i+3]=c[1];d[i+4]=c[2];d[i+5]=c[3];this.used=i+6;}
 triangle(a:Point,b:Point,c:Point,paint:Paint){if(typeof paint==='function'){this.vertex(a,paint(a));this.vertex(b,paint(b));this.vertex(c,paint(c));}else{this.vertex(a,paint);this.vertex(b,paint);this.vertex(c,paint);}}
 polygon(pts:Point[],paint:Paint){
  // Convex paths (ellipses, rectangles, small glass facets) need no ear clipping.
  // Keep the general triangulator for concave or self-intersecting input.
  if(pts.length>=3){let sign=0,turn=0,convex=true;for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length],c=pts[(i+2)%pts.length],ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-b[0],vy=c[1]-b[1];if(Math.hypot(ux,uy)<1e-7||Math.hypot(vx,vy)<1e-7)continue;const cross=ux*vy-uy*vx;turn+=Math.atan2(cross,ux*vx+uy*vy);if(Math.abs(cross)<1e-9)continue;const s=Math.sign(cross);if(sign&&sign!==s){convex=false;break;}sign=s;}if(convex&&sign&&Math.abs(Math.abs(turn)-Math.PI*2)<1e-5){for(let i=1;i+1<pts.length;i++)this.triangle(pts[0],pts[i],pts[i+1],paint);return;}}
  for(const [a,b,c] of triangles(pts))this.triangle(a,b,c,paint);
 }
 fan(center:Point,pts:Point[],paint:Paint){for(let i=0;i<pts.length;i++)this.triangle(center,pts[i],pts[(i+1)%pts.length],paint);}
 rect(x:number,y:number,w:number,h:number,paint:Paint){if(!w||!h)return;const a:Point=[x,y],b:Point=[x+w,y],c:Point=[x+w,y+h],d:Point=[x,y+h];this.triangle(a,b,c,paint);this.triangle(a,c,d,paint);}
 path(pts:Point[],width:number,paint:Paint,closed=false,roundCaps=true){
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
  if(!closed&&roundCaps){for(const i of [0,n-1]){const a=i===0?p[1]:p[n-2],b=p[i],theta=Math.atan2(b[1]-a[1],b[0]-a[0]);let prev:Point=[b[0]+Math.cos(theta-Math.PI*.5)*r,b[1]+Math.sin(theta-Math.PI*.5)*r];for(let j=1;j<=8;j++){const t=theta-Math.PI*.5+j*Math.PI/8,next:Point=[b[0]+Math.cos(t)*r,b[1]+Math.sin(t)*r];this.triangle(b,prev,next,paint);prev=next;}}}
 }
 flush(){if(!this.used)return;const gl=this.gl,bytes=this.used*4;if(this.gpuCapacity<bytes){this.gpuCapacity=Math.ceil(Math.max(262144,bytes*2)/24)*24;this.gpuOffset=0;gl.bufferData(gl.ARRAY_BUFFER,this.gpuCapacity,gl.DYNAMIC_DRAW);}else if(this.gpuOffset+bytes>this.gpuCapacity){this.gpuOffset=0;gl.bufferData(gl.ARRAY_BUFFER,this.gpuCapacity,gl.DYNAMIC_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,this.gpuOffset,this.data,0,this.used);gl.drawArrays(gl.TRIANGLES,this.gpuOffset/24,this.used/6);this.gpuOffset+=bytes;this.used=0;}
 gradient(kind:2|3,inverse:number[],ab:number[],radii:number[],stops:[number,Color][]){
  this.flush();const gl=this.gl,u=this.gradientUniforms;
  gl.uniform1i(this.mode,kind);gl.uniform3f(u.invX,inverse[0],inverse[2],inverse[4]);gl.uniform3f(u.invY,inverse[1],inverse[3],inverse[5]);
  gl.uniform4fv(u.gradAB,ab);gl.uniform2fv(u.radii,radii);
  const count=Math.min(8,stops.length),offsets=this.gradientOffsets,colors=this.gradientColors;
  for(let i=0;i<count;i++){const [t,c]=stops[i],j=i*4;offsets[i]=t;colors[j]=c[0]*c[3];colors[j+1]=c[1]*c[3];colors[j+2]=c[2]*c[3];colors[j+3]=c[3];}
  gl.uniform1i(u.stopCount,count);gl.uniform1fv(u['offsets[0]'],offsets);gl.uniform4fv(u['colors[0]'],colors);
 }
 effect(kind:number,inverse:number[],box:number[],args:number[]){
  this.flush();const gl=this.gl,u=this.gradientUniforms;gl.uniform1i(this.mode,kind);
  gl.uniform3f(u.invX,inverse[0],inverse[2],inverse[4]);gl.uniform3f(u.invY,inverse[1],inverse[3],inverse[5]);gl.uniform4fv(u.effectBox,box);gl.uniform4fv(u.effectArgs,args);
 }
 solid(){this.flush();this.gl.uniform1i(this.mode,0);}
 erase(){this.flush();this.gl.blendFunc(this.gl.ZERO,this.gl.ONE_MINUS_SRC_ALPHA);}
 normal(){this.flush();this.gl.blendFunc(this.gl.ONE,this.gl.ONE_MINUS_SRC_ALPHA);}
 board(texture:WebGLTexture,center:Point,r:number,pts:Point[]){
  this.flush();const gl=this.gl;gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(this.tex,3);gl.uniform1i(this.mode,1);gl.uniform3f(this.shade,...center,r);this.fan(center,pts,[1,1,1,1]);this.flush();gl.uniform1i(this.mode,0);gl.bindTexture(gl.TEXTURE_2D,this.fallback);gl.activeTexture(gl.TEXTURE0);
 }
}
export function overlayContext(layer:HTMLCanvasElement,retained=false){
 const gl=layer.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:true,preserveDrawingBuffer:retained});if(!gl)throw Error('WebGL2 required for '+layer.id);layer.dataset.renderer='webgl2';return gl;
}
