import type {Damage} from './damage';
import {homeTexture} from './home';
import {hammerOverlay} from './hammer';
import {fractureOverlay} from './fracture';
const vertex=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
const fragment=`#version 300 es
precision highp float;
uniform vec2 resolution;
uniform vec4 impacts[16];
uniform int count;
uniform vec2 last;
uniform float elapsed;
uniform sampler2D home;
out vec4 color;
const float TAU=6.2831853;
float hash(float x){return fract(sin(x*127.1)*43758.5453);}
float line(float d,float w){return 1.-smoothstep(w,w+.65,abs(d));}
void main(){
 vec2 uv=vec2(gl_FragCoord.x,resolution.y-gl_FragCoord.y)/resolution;
 vec2 size=resolution/resolution.x*390.;
 vec2 p=uv*size;
 vec3 c=texture(home,uv).rgb;
 for(int i=0;i<16;i++){
  if(i>=count)break;
  vec4 hit=impacts[i];vec2 q=p-hit.xy*size;float r=length(q);float a=atan(q.y,q.x);float n=hit.z;float seed=hit.w;
  if(n>=2.){
   float span=12.+min(n,7.)*7.;
   float col=floor((q.x+span)/2.8);
   float rnd=hash(col+seed*17.);
   float column=line(mod(q.x+span,2.8)-1.4+(rnd-.5)*1.4,.14+hash(col+seed)*.42)*step(abs(q.x),span)*step(.47,rnd);
   float choice=hash(col*9.+seed);
   vec3 rgb=choice<.23?vec3(.96,.04,.55):choice<.46?vec3(.1,.86,1.):choice<.72?vec3(.36,1.,.1):choice<.88?vec3(.98,.88,.12):vec3(.92);
   c=mix(c,rgb,column*(n<3.?.58:.94));
   if(n>=3.){float horizontal=line(q.y+17.+hash(seed)*26.,.18)*.60;c=mix(c,vec3(.13,.65,1.),horizontal);}
  }
  float core=9.+min(n,7.)*3.1+sin(a*7.+seed)*2.7+sin(a*13.+seed)*1.9;
  if(n>=2.){
   float edge=r-core;float hole=1.-smoothstep(-.7,1.2,edge);
   float halo=exp(-max(0.,edge)*.19)*smoothstep(-1.,3.,edge);
   if(n>=3.)c=mix(c,vec3(.22,.48,.06),halo*.72);
   c=mix(c,vec3(.006,.008,.014),hole*(n>=3.?.99:.84));
   c=mix(c,vec3(.68,.75,.77),line(edge,.15)*.48);
  }else{
   float frost=exp(-r*.13);
   c=mix(c,vec3(.88,.93,.96),frost*.48);
  }
  if(n>=4.){
   float inner=r-(core*.7+sin(a*11.+seed)*2.);
   c=mix(c,vec3(.004,.006,.009),(1.-smoothstep(-1.,1.,inner))*.87);
  }
 }
 if(elapsed>=0.&&elapsed<.57){
  vec2 q=p-last*size;float t=elapsed;
  for(int k=0;k<30;k++){
   float f=float(k),angle=hash(f+last.x*121.)*TAU;
   vec2 v=vec2(cos(angle),sin(angle))*(45.+hash(f+8.)*210.);
   vec2 d=q-v*t-vec2(0.,130.*t*t);
   float spin=angle+t*(5.+hash(f+3.)*13.);
   d=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*d;
   float shard=1.-smoothstep(.25,1.3+hash(f+2.)*2.,abs(d.x)+abs(d.y)*1.7);
   c=mix(c,vec3(.84,.94,1.),shard*(1.-t/.57));
  }
  c+=vec3(.48)*exp(-length(q)*.055)*max(0.,1.-t*15.);
 }
 color=vec4(clamp(c,0.,1.),1.);
}`;
export function renderer(canvas:HTMLCanvasElement){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false});if(!gl)throw Error('WebGL 2 required');
 function shader(type:number,src:string){const s=gl!.createShader(type)!;gl!.shaderSource(s,src);gl!.compileShader(s);if(!gl!.getShaderParameter(s,gl!.COMPILE_STATUS))throw Error(gl!.getShaderInfoLog(s)||'Shader failed');return s;}
 const program=gl.createProgram()!;gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Link failed');gl.useProgram(program);gl.bindVertexArray(gl.createVertexArray());
 const u=(name:string)=>gl.getUniformLocation(program,name);
 const tex=gl.createTexture()!;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.uniform1i(u('home'),0);let tw=0,th=0;
 const overlay=hammerOverlay(canvas);
 const fractures=fractureOverlay(canvas);
 const res=u('resolution'),imp=u('impacts[0]'),count=u('count'),last=u('last'),elapsed=u('elapsed');
 return (d:Damage,t:number)=>{const ratio=Math.min(devicePixelRatio||1,1.5),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);if(!w||!h)return;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}if(tw!==w||th!==h){gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,homeTexture(w,h));tw=w;th=h;}gl.viewport(0,0,w,h);gl.uniform2f(res,w,h);gl.uniform4fv(imp,d.data);gl.uniform1i(count,d.count);gl.uniform2f(last,...d.last);gl.uniform1f(elapsed,Math.max(0,t-d.time));gl.drawArrays(gl.TRIANGLES,0,3);fractures(d,w,h);overlay(d,t,w,h);};
}