import type {Damage} from './damage';
import {homeTexture} from './home';
import {hammerOverlay} from './hammer';
import {fractureOverlay} from './fracture';
import {shardOverlay} from './shards';
import {boardOverlay} from './board';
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
  if(n>=3.){
   float span=12.+min(n,7.)*7.;
   float col=floor((q.x+span)/2.8);
   float rnd=hash(col+seed*17.);
   float column=line(mod(q.x+span,2.8)-1.4+(rnd-.5)*1.4,.14+hash(col+seed)*.42)*step(abs(q.x),span)*step(.47,rnd);
   float choice=hash(col*9.+seed);
   vec3 rgb=choice<.23?vec3(.96,.04,.55):choice<.46?vec3(.1,.86,1.):choice<.72?vec3(.36,1.,.1):choice<.88?vec3(.98,.88,.12):vec3(.92);
   c=mix(c,rgb,column*(n<3.?.58:.94));
   if(n>=3.){float horizontal=line(q.y+17.+hash(seed)*26.,.18)*.60;c=mix(c,vec3(.13,.65,1.),horizontal);}
  }
  if(n>=3.){
   // OLED/LCD dead pixels form an irregular spreading ink blot, with a colored bruised rim.
   float spread=21.+(n-3.)*2.8;
   float shape=spread*(1.+.22*sin(a*3.+seed)+.14*sin(a*7.+seed*2.)+.08*sin(a*13.+seed));
   float edge=length(q*vec2(1.,1.08))-shape;
   // Sample the original desktop near each damaged pixel, not a fixed purple/green paint.
   // Pressure stretches the surrounding image and separates its RGB channels near the broken rim.
   float halo=exp(-max(0.,edge)*.092)*smoothstep(-1.,2.,edge);
   if(halo>.008){
    vec2 dir=q/max(r,.1);
    float ripple=1.5+2.8*sin(a*5.+seed)+1.5*sin(a*11.+seed);
    vec2 warped=uv+dir*(9.+ripple)*halo/size;
    vec3 original=texture(home,warped).rgb;
    float split=5.8*halo;
    vec3 separated=vec3(texture(home,warped+dir*split/size).r,original.g,texture(home,warped-dir*split/size).b);
    float lum=dot(separated,vec3(.299,.587,.114));
    vec3 saturated=clamp(vec3(lum)+(separated-vec3(lum))*1.75,0.,1.);
    // Colored leakage is related to the local source color, with a complementary fringe.
    vec3 sourceHue=clamp(saturated*.72+(1.-saturated.brg)*.40,0.,1.);
    float band=.5+.5*sin(a*3.+seed+edge*.14);
    vec3 leakage=mix(saturated,sourceHue,band*.55);
    vec3 damaged=mix(leakage,clamp(leakage*1.25+.065,0.,1.),.45);
    c=mix(c,damaged,halo*.87);
   }
   float blot=1.-smoothstep(-.9,1.4,edge);
   c=mix(c,vec3(.006,.007,.012),blot);
  }else{
   float frost=exp(-r*(n==1.?.13:.085));
   c=mix(c,vec3(.88,.93,.96),frost*(n==1.?.48:.68));
  }
 }
 if(elapsed>=0.&&elapsed<.57){
  vec2 q=p-last*size;float t=elapsed;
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
 const board=boardOverlay(canvas,canvas.parentElement!.querySelector<HTMLCanvasElement>('#fracture-overlay')!);
 const shards=shardOverlay(canvas);
 const res=u('resolution'),imp=u('impacts[0]'),count=u('count'),last=u('last'),elapsed=u('elapsed');
 return (d:Damage,t:number)=>{const ratio=Math.min(devicePixelRatio||1,1.5),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);if(!w||!h)return;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}if(tw!==w||th!==h){gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,homeTexture(w,h));tw=w;th=h;}gl.viewport(0,0,w,h);gl.uniform2f(res,w,h);gl.uniform4fv(imp,d.data);gl.uniform1i(count,d.count);gl.uniform2f(last,...d.last);gl.uniform1f(elapsed,Math.max(0,t-d.time));gl.drawArrays(gl.TRIANGLES,0,3);fractures(d,w,h);board(d,w,h);overlay(d,t,w,h);shards(d,t,w,h);};
}