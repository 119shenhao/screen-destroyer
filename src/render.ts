import {renderRatio,renderSize} from './resolution.ts';
import {getLocale} from './i18n';
import type {Damage} from './damage';
import {homeTexture} from './home';
import {hammerOverlay} from './hammer';
import {fractureOverlay} from './fracture';
import {shardOverlay} from './shards';
import {boardOverlay} from './board';
import {faultOverlay} from './faults';
import {blotGLSL} from './blot';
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
${blotGLSL}
void main(){
 vec2 uv=vec2(gl_FragCoord.x,resolution.y-gl_FragCoord.y)/resolution;
 vec2 size=resolution/resolution.x*390.;
 vec2 p=uv*size;
 vec3 c=texture(home,uv).rgb;
 for(int i=0;i<16;i++){
  if(i>=count)break;
  vec4 hit=impacts[i];vec2 q=p-hit.xy*size;float r=length(q);float a=atan(q.y,q.x);float n=hit.z;float seed=hit.w;
  if(n>=3.){
   // OLED/LCD dead pixels form an irregular spreading ink blot, with a colored bruised rim.
   float edge=blotEdge(q,n,seed);
   // A thin vivid spectral fringe hugs the jagged edge; soft radial streaks fade into the sampled desktop.
   float distance=max(0.,edge);
   float fringe=smoothstep(-.8,1.7,edge)*exp(-distance*.095);
   if(fringe>.008){
    vec2 dir=q/max(r,.1);
    float spokes=.5+.5*sin(a*35.+seed+sin(a*13.)*2.);
    float warp=(4.+4.*spokes)*fringe;
    vec2 sampleUV=uv+dir*warp/size;
    vec3 local=texture(home,sampleUV).rgb;
    vec3 separated=vec3(texture(home,sampleUV+dir*4.5*fringe/size).r,local.g,texture(home,sampleUV-dir*4.5*fringe/size).b);
    float lum=dot(separated,vec3(.299,.587,.114));
    vec3 source=clamp(vec3(lum)+(separated-vec3(lum))*1.55,0.,1.);
    // Adjacent angular sectors have distinctly different hues: cyan, violet, magenta, gold and green.
    float hue=fract(a/TAU+seed*.19+.10*sin(a*3.+seed)+.016*distance);
    vec3 spectral=clamp(abs(mod(hue*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);
    vec3 tint=mix(spectral,source,.30);
    float glow=fringe*(.78+.22*spokes);
    vec3 edgeColor=mix(tint*.82,tint,.32+.38*spokes);
    c=mix(c,edgeColor,glow*.96);
   }
   float blot=1.-smoothstep(-.9,1.4,edge);
   c=mix(c,vec3(.006,.007,.012),blot);
  }else{
   float frost=exp(-r*(n==1.?.13:.085));
   c=mix(c,vec3(.88,.93,.96),frost*(n==1.?.48:.68));
  }
 }
 // Reapply the union of dead-pixel silhouettes after all color effects.
 float dead=0.;
 for(int i=0;i<16;i++){
  if(i>=count)break;vec4 hit=impacts[i];
  if(hit.z>=3.)dead=max(dead,1.-smoothstep(-.9,1.4,blotEdge(p-hit.xy*size,hit.z,hit.w)));
 }
 c=mix(c,vec3(.006,.007,.012),dead);
 if(elapsed>=0.&&elapsed<.57){
  vec2 q=p-last*size;float t=elapsed;
  c+=vec3(.48)*exp(-length(q)*.055)*max(0.,1.-t*15.)*(1.-dead);
 }
 color=vec4(clamp(c,0.,1.),1.);
}`;
export function renderer(canvas:HTMLCanvasElement,photo:()=>HTMLCanvasElement|undefined=()=>undefined){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true});if(!gl)throw Error('WebGL 2 required');
 function shader(type:number,src:string){const s=gl!.createShader(type)!;gl!.shaderSource(s,src);gl!.compileShader(s);if(!gl!.getShaderParameter(s,gl!.COMPILE_STATUS))throw Error(gl!.getShaderInfoLog(s)||'Shader failed');return s;}
 const program=gl.createProgram()!;gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Link failed');gl.useProgram(program);gl.bindVertexArray(gl.createVertexArray());
 const u=(name:string)=>gl.getUniformLocation(program,name);
 const tex=gl.createTexture()!;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.uniform1i(u('home'),0);let tw=0,th=0,lastPhoto:HTMLCanvasElement|undefined;let lastLocale='';
 const overlay=hammerOverlay(canvas);
 const fractures=fractureOverlay(canvas);
 const board=boardOverlay(canvas,canvas.parentElement!.querySelector<HTMLCanvasElement>('#fracture-overlay')!);
 const faults=faultOverlay(canvas);
 const shards=shardOverlay(canvas);
 const res=u('resolution'),imp=u('impacts[0]'),count=u('count'),last=u('last'),elapsed=u('elapsed');
 // Retain the sharp LCD image between actual damage changes and short flashes.
 let lcdRevision=-1,lcdFlash=false,lcdDraws=0;
 return (d:Damage,t:number)=>{
  const cssW=canvas.clientWidth,cssH=canvas.clientHeight;if(!cssW||!cssH)return;
  const {width:w,height:h,ratio}=renderSize(cssW,cssH,'detail');
  const resized=canvas.width!==w||canvas.height!==h;
  if(resized){canvas.width=w;canvas.height=h;}
  const currentPhoto=photo();
  const textureChanged=tw!==w||th!==h||lastPhoto!==currentPhoto||lastLocale!==getLocale();
  if(textureChanged){
   gl.bindTexture(gl.TEXTURE_2D,tex);
   const texture=homeTexture(w,h);
   if(currentPhoto){
    const c=texture.getContext('2d')!,scale=Math.max(w/currentPhoto.width,h/currentPhoto.height),sw=currentPhoto.width*scale,sh=currentPhoto.height*scale;
    c.clearRect(0,0,w,h);c.fillStyle='#101923';c.fillRect(0,0,w,h);c.imageSmoothingQuality='high';c.drawImage(currentPhoto,(w-sw)/2,(h-sh)/2,sw,sh);
   }
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texture);
   tw=w;th=h;lastPhoto=currentPhoto;lastLocale=getLocale();
   canvas.dataset.textureWidth=String(w);canvas.dataset.textureHeight=String(h);
  }
  const age=Math.max(0,t-d.time),flash=d.hits>0&&age<1/15;
  if(resized||textureChanged||lcdRevision!==d.revision||flash||lcdFlash){
   gl.viewport(0,0,w,h);gl.uniform2f(res,w,h);gl.uniform4fv(imp,d.data);gl.uniform1i(count,d.count);gl.uniform2f(last,...d.last);gl.uniform1f(elapsed,age);gl.drawArrays(gl.TRIANGLES,0,3);
   lcdRevision=d.revision;lcdFlash=flash;canvas.dataset.lcdDraws=String(++lcdDraws);
  }
  canvas.dataset.renderRatio=ratio.toFixed(3);
  fractures(d,w,h);board(d,w,h);faults(d,w,h);
  const model=renderSize(cssW,cssH,'model'),particles=renderSize(cssW,cssH,'motion');
  overlay(d,t,model.width,model.height);shards(d,t,particles.width,particles.height);
 };
}
