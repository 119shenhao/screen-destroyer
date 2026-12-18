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
import {lcdMaterialGLSL} from './engine-native/lcd-material.ts';
import {nativeScene} from './engine-native/scene.ts';
import {markTiles} from './engine-native/geometry-chunks.ts';
import {damageRegions} from './engine-native/dirty-regions.ts';
const vertex=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
const fragment=`#version 300 es
precision highp float;
uniform vec2 resolution;
uniform vec4 impacts[16];
uniform int count;
uniform bool overlay;
uniform vec2 last;
uniform float elapsed;
uniform sampler2D home;
out vec4 color;
const float TAU=6.2831853;
float hash(float x){return fract(sin(x*127.1)*43758.5453);}
float line(float d,float w){return 1.-smoothstep(w,w+.65,abs(d));}
${blotGLSL}
${lcdMaterialGLSL}
void main(){
 vec2 uv=vec2(gl_FragCoord.x,resolution.y-gl_FragCoord.y)/resolution;
 vec2 size=resolution/resolution.x*390.;
 vec2 p=uv*size;
 vec3 c=overlay?vec3(0.):texture(home,uv).rgb;float coverage=overlay?0.:1.;float dead=0.;
 for(int i=0;i<16;i++){
  if(i>=count)break;
  vec4 hit=impacts[i];vec2 q=p-hit.xy*size;float r=length(q);float n=hit.z;float seed=hit.w;
  if(n>=3.){
   // The largest blot radius is 35 * 1.44. Beyond another 51 units
   // even the fringe falls below its existing .008 cutoff. Preserve
   // uniform batch order but skip atan and all harmonics outside it.
   if(r>102.)continue;
   // OLED/LCD dead pixels form an irregular spreading ink blot, with a colored bruised rim.
   float edge=blotEdge(q,n,seed);
   // A thin vivid spectral fringe hugs the jagged edge; soft radial streaks fade into the sampled desktop.
   float distance=max(0.,edge);
   float fringe=smoothstep(-.8,1.7,edge)*exp(-distance*.095);
   if(fringe>.008){
    float a=atan(q.y,q.x);vec2 dir=q/max(r,.1);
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
    float a0=glow*.96;c=mix(c,edgeColor,a0);coverage=mix(coverage,1.,a0);
   }
   float blot=1.-smoothstep(-.9,1.4,edge);dead=max(dead,blot);
   // A fully dead pixel is overwritten below. Later impacts in this
   // batch cannot affect its final RGB, coverage or flash.
   if(dead>=1.)break;

  }else{
   float frost=exp(-r*(n==1.?.13:.085));
   float a0=frost*(n==1.?.48:.68);c=mix(c,vec3(.88,.93,.96),a0);coverage=mix(coverage,1.,a0);
  }
 }
 // Reapply the union of dead-pixel silhouettes after all color effects.
 if(dead>0.){c=mix(c,damagedLCD(p,vec3(.09,.085,.12)),dead);coverage=mix(coverage,1.,dead);}
 if(!overlay&&elapsed>=0.&&elapsed<.57){
  vec2 q=p-last*size;float t=elapsed;
  c+=vec3(.48)*exp(-length(q)*.055)*max(0.,1.-t*15.)*(1.-dead);
 }
 color=vec4(clamp(c,0.,1.),coverage);
}`;
export function renderer(canvas:HTMLCanvasElement,photo:()=>HTMLCanvasElement|undefined=()=>undefined,showIcons:()=>boolean=()=>true){
 const host=nativeScene(canvas),gl=host.gl;
 function shader(type:number,src:string){const s=gl!.createShader(type)!;gl!.shaderSource(s,src);gl!.compileShader(s);if(!gl!.getShaderParameter(s,gl!.COMPILE_STATUS))throw Error(gl!.getShaderInfoLog(s)||'Shader failed');return s;}
 const program=gl.createProgram()!;gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Link failed');gl.useProgram(program);const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 const u=(name:string)=>gl.getUniformLocation(program,name);
 const tex=gl.createTexture()!;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.uniform1i(u('home'),0);let tw=0,th=0,lastPhoto:HTMLCanvasElement|undefined;let lastLocale='',lastIcons=true;
 const overlay=hammerOverlay(canvas);
 const fractures=fractureOverlay(canvas);
 const board=boardOverlay(canvas,canvas.parentElement!.querySelector<HTMLCanvasElement>('#fracture-overlay')!);
 const faults=faultOverlay(canvas);
 const shards=shardOverlay(canvas);
 const res=u('resolution'),imp=u('impacts[0]'),count=u('count'),last=u('last'),elapsed=u('elapsed'),overlayMode=u('overlay'),batch=new Float32Array(16*4);
 // Retain the sharp LCD image between actual damage changes and short flashes.
 const deferredLCD=new Set<string>();
 let lcdReset=-1,lcdFlash=false,lcdDraws=0,flashAt:[number,number]=[0,0];
 return (d:Damage,t:number)=>{
  const cssW=canvas.clientWidth,cssH=canvas.clientHeight;if(!cssW||!cssH)return;
  const {width:w,height:h,ratio}=renderSize(cssW,cssH,'detail');
  const resized=host.resize(w,h);
  const currentPhoto=photo(),icons=showIcons();
  const textureChanged=tw!==w||th!==h||lastPhoto!==currentPhoto||lastLocale!==getLocale()||lastIcons!==icons;
  if(textureChanged){
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
   const texture=homeTexture(w,h,cssW,cssH,icons,currentPhoto);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texture);
   tw=w;th=h;lastPhoto=currentPhoto;lastLocale=getLocale();lastIcons=icons;
   canvas.dataset.textureWidth=String(w);canvas.dataset.textureHeight=String(h);
  }
  const age=Math.max(0,t-d.time),flash=d.hits>0&&age<1/15;
  const H=h/w*390,full=resized||textureChanged||lcdReset!==d.resetRevision,tiles=new Set<string>(),support=144;
  const dirtyAt=(x:number,y:number,r:number)=>markTiles(tiles,{x:x*390-r,y:y*H-r,w:2*r,h:2*r});
  for(const p of d.lcdDirty)dirtyAt(p.x,p.y,support);
  if(flash)dirtyAt(d.last[0],d.last[1],100);
  if(lcdFlash)dirtyAt(flashAt[0],flashAt[1],100);
  // Do not shade LCD impacts hidden by a proven opaque opening. Keep
  // pending work until the underlying pixels can be seen again. Leave a
  // texel on each side for linear filtering at the neighboring boundary.
  if(full)deferredLCD.clear();
  else{
   for(const key of deferredLCD)tiles.add(key);
   for(const key of tiles){
    const [i,j]=key.split(':').map(Number),x=i*64,y=j*64;
    if(x<0||y<0||x>=390||y>=H){tiles.delete(key);deferredLCD.delete(key);continue;}
    if(host.openPixels(Math.floor(x*w/390),Math.floor(y*h/H),
     Math.min(w,Math.floor((x+64)*w/390+.000001)),Math.min(h,Math.floor((y+64)*h/H+.000001)),1)){
     deferredLCD.add(key);tiles.delete(key);
    }else deferredLCD.delete(key);
   }
  }
  if(canvas.dataset.deferredLcd!==String(deferredLCD.size))canvas.dataset.deferredLcd=String(deferredLCD.size);
  if(full||tiles.size){
   host.beginLCD(full?undefined:tiles);gl.useProgram(program);gl.bindVertexArray(vao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform2f(res,w,h);gl.uniform2f(last,...d.last);
   const regions=full?[{x:0,y:0,w:390,h:H}]:damageRegions(tiles,64,390,H);
   gl.enable(gl.SCISSOR_TEST);
   // Divide even a full refresh into small bounded batches. The old 16
   // uniforms are now only a GPU batch size, not a limit on saved damage.
   const tile=d.count?64:Math.max(390,H);
   for(const region of regions)for(let yy=region.y;yy<region.y+region.h;yy+=tile)for(let xx=region.x;xx<region.x+region.w;xx+=tile){
    const rw=Math.min(tile,region.x+region.w-xx),rh=Math.min(tile,region.y+region.h-yy),left=Math.floor(xx*w/390),right=Math.floor((xx+rw)*w/390+.000001),top=Math.floor(yy*h/H),bottom=Math.floor((yy+rh)*h/H+.000001);
    if(right<=left||bottom<=top)continue;gl.scissor(left,h-bottom,right-left,bottom-top);
    const sites=d.inRegion(xx-support,yy-support,rw+2*support,rh+2*support,H);
    for(let offset=0;offset<Math.max(1,sites.length);offset+=16){
     // Keep each 16-site group intact: moving an impact to a different
     // overlay changes LCD blending. Skip only proven shader no-ops.
     const over=offset>0;
     let n=0;
     for(let j=offset;j<Math.min(offset+16,sites.length);j++){
      const p=sites[j];
      if(p.strength>=3){
       const x=p.x*390,y=p.y*H,dx=Math.max(0,xx-x,x-xx-rw),dy=Math.max(0,yy-y,y-yy-rh);
       const limit=102+2*390/w;
       if(dx*dx+dy*dy>limit*limit)continue;
      }
      const k=n++*4;
      batch[k]=p.x;batch[k+1]=p.y;batch[k+2]=p.strength;batch[k+3]=p.seed;
     }
     if(over&&!n)continue;
     gl.uniform4fv(imp,batch);gl.uniform1i(count,n);gl.uniform1i(overlayMode,Number(over));gl.uniform1f(elapsed,flash&&!over?age:-10);
     if(over){gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);}else gl.disable(gl.BLEND);
     gl.drawArrays(gl.TRIANGLES,0,3);
    }
   }
   gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);host.endLCD();lcdReset=d.resetRevision;canvas.dataset.lcdDraws=String(++lcdDraws);
  }
  d.lcdDirty.clear();lcdFlash=flash;flashAt=[...d.last];
  canvas.dataset.renderRatio=ratio.toFixed(3);
  fractures(d,w,h);board(d,w,h);faults(d,w,h);
  const model=renderSize(cssW,cssH,'model'),particles=renderSize(cssW,cssH,'motion');
  overlay(d,t,model.width,model.height);shards(d,t,particles.width,particles.height);
 };
}
