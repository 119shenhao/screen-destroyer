import type {Damage} from './damage';
import {homeTexture} from './home';
import {hammerOverlay} from './hammer';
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
float line(float d,float w){return 1.-smoothstep(w,w+.75,abs(d));}
float segment(vec2 p,vec2 a,vec2 b){vec2 v=b-a;return length(p-a-v*clamp(dot(p-a,v)/max(dot(v,v),.01),0.,1.));}
vec2 polar(float a,float r){return vec2(cos(a),sin(a))*r;}
void main(){
 vec2 uv=vec2(gl_FragCoord.x,resolution.y-gl_FragCoord.y)/resolution;
 vec2 size=resolution/resolution.x*390.;
 vec2 p=uv*size;
 vec3 c=texture(home,uv).rgb;
 float bright=0.,dark=0.;
 for(int i=0;i<16;i++){
  if(i>=count)break;
  vec4 hit=impacts[i];vec2 q=p-hit.xy*size;float r=length(q);float a=atan(q.y,q.x);float n=hit.z;float seed=hit.w;
  float radius=76.+min(n,6.)*20.;
  // Stable fault columns extend across the whole display, not just the glass.
  if(n>=2.){
   float span=13.+min(n,7.)*8.;
   float col=floor((q.x+span)/3.);
   float rnd=hash(col+seed*17.);
   float xline=mod(q.x+span,3.)-1.5+(rnd-.5)*1.4;
   float column=line(xline,.13+hash(col+seed)*.55)*step(abs(q.x),span)*step(.48,rnd);
   vec3 rgb=vec3(.08,.9,.45);
   float choice=hash(col*9.+seed);
   if(choice<.25)rgb=vec3(.98,.03,.65);else if(choice<.5)rgb=vec3(.12,.65,1.);else if(choice<.68)rgb=vec3(.98,.84,.12);else if(choice>.88)rgb=vec3(.94);
   c=mix(c,rgb,column*(n<3.?.56:.92));
   if(n>=3.){
    float horizontal=line(q.y+17.+hash(seed)*26.,.22)*.64;
    c=mix(c,vec3(.13,.65,1.),horizontal);
   }
  }
  if(r>radius*1.17)continue;
  // Glass uses broken straight segments and polygonal crosslinks rather than concentric smooth circles.
  float sector=floor((a+TAU)/TAU*18.);
  float cut=1000.;
  float fill=0.;
  for(int j=-1;j<=1;j++){
   float k=sector+float(j);
   float id=mod(k,18.);
   float theta=(k+.5+(hash(id+seed)-.5)*.68)*TAU/18.;
   float reach=radius*(.54+.59*hash(id*7.+seed));
   vec2 v0=polar(theta,3.);
   vec2 v1=polar(theta+(hash(id*3.+seed)-.5)*.18,reach*.25);
   vec2 v2=polar(theta+(hash(id*5.+seed)-.5)*.15,reach*.59);
   vec2 v3=polar(theta+(hash(id*11.+seed)-.5)*.12,reach);
   cut=min(cut,min(segment(q,v0,v1),min(segment(q,v1,v2),segment(q,v2,v3))));
   // Secondary cracks split from the main radial fractures.
   vec2 branch=v2+polar(theta+(hash(id*17.+seed)<.5?-1.:1.)*.54,reach*.35);
   cut=min(cut,segment(q,v2,branch));
   float nextId=mod(k+1.,18.);
   float nextTheta=(k+1.5+(hash(nextId+seed)-.5)*.68)*TAU/18.;
   float nextReach=radius*(.54+.59*hash(nextId*7.+seed));
   for(int ring=1;ring<=4;ring++){
    float f=float(ring);
    float frac=.07+f*.137;
    float ra=reach*(frac+(hash(id*13.+f*31.+seed)-.5)*.11);
    float rb=nextReach*(frac+(hash(nextId*13.+f*31.+seed)-.5)*.11);
    if(hash(id*23.+f*7.+seed)>.15){
     vec2 u=polar(theta,ra),v=polar(nextTheta,rb);
     vec2 mid=(u+v)*.5+polar(theta+.14,(hash(id+f+seed)-.5)*8.);
     cut=min(cut,min(segment(q,u,mid),segment(q,mid,v)));
    }
   }
  }
  float fade=1.-smoothstep(radius*.83,radius*1.12,r);
  float tiny=line(abs(sin(a*23.+seed+sin(r*.14)*.23))*r,.16)*(1.-smoothstep(9.,25.+n*2.,r));
  float chipRadius=8.+min(n,6.)*4.+sin(a*7.+seed)*2.8+sin(a*13.+seed)*1.6;
  if(n>=2.){
   float edge=r-chipRadius;
   float hole=1.-smoothstep(-.8,1.5,edge);
   float halo=exp(-max(0.,edge)*.15)*smoothstep(-2.,2.,edge);
   if(n>=3.){
    c=mix(c,vec3(.18,.48,.075),halo*.55);
    c=mix(c,vec3(.008,.009,.014),hole*.99);
    float fragment=hash(floor((a+TAU)*8.)+seed);
    c=mix(c,vec3(.11,.13,.14),hole*fragment*.27);
   }else{
    c=mix(c,vec3(.04,.045,.06),hole*.85);
   }
   bright=max(bright,line(edge,.23)*.74);
  }
  if(n>=4.){
   float inner=r-(chipRadius*.65+sin(a*11.+seed)*2.);
   c=mix(c,vec3(.008,.01,.016),(1.-smoothstep(-1.,1.,inner))*.85);
   float chips=line(mod(a*9.+seed,1.)-.5,.05)*(1.-smoothstep(4.,chipRadius,r));
   c=mix(c,vec3(.20,.22,.24),chips*.22);
  }
  fill=hash(floor((a+TAU)*12.)+floor(r/13.)*7.+seed);
  c=mix(c,c*(.78+fill*.34)+vec3(.018),fade*.22*(1.-smoothstep(10.,radius*.75,r)));
  bright=max(bright,max(line(cut,.13)*fade,tiny));
  dark=max(dark,line(cut-1.15,.23)*fade);
 }
 c=mix(c,c*.19,dark*.76);
 c=mix(c,vec3(.94,.97,1.),bright*.86);
 if(elapsed<.55){
  vec2 q=p-last*size;float t=elapsed;
  for(int k=0;k<22;k++){
   float f=float(k),angle=hash(f+last.x*121.)*TAU;
   vec2 v=polar(angle,42.+hash(f+8.)*200.);
   vec2 d=q-v*t-vec2(0.,110.*t*t);
   float shard=1.-smoothstep(.5,2.4+hash(f+2.)*2.,abs(d.x)+abs(d.y)*1.6);
   c=mix(c,vec3(.84,.95,1.),shard*(1.-t/.55));
  }
  c+=vec3(.43)*exp(-length(q)*.06)*max(0.,1.-t*12.);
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
 const res=u('resolution'),imp=u('impacts[0]'),count=u('count'),last=u('last'),elapsed=u('elapsed');
 return (d:Damage,t:number)=>{const ratio=Math.min(devicePixelRatio||1,1.5),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);if(!w||!h)return;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}if(tw!==w||th!==h){gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,homeTexture(w,h));tw=w;th=h;}gl.viewport(0,0,w,h);gl.uniform2f(res,w,h);gl.uniform4fv(imp,d.data);gl.uniform1i(count,d.count);gl.uniform2f(last,...d.last);gl.uniform1f(elapsed,Math.max(0,t-d.time));gl.drawArrays(gl.TRIANGLES,0,3);overlay(d,t,w,h);};
}