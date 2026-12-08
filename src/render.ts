import type {Damage} from './damage';
import {homeTexture} from './home';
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
float hash(float x){return fract(sin(x*127.1)*43758.5453);}
float line(float d,float w){return 1.-smoothstep(w,w+1.1,abs(d));}
void main(){
 vec2 uv=vec2(gl_FragCoord.x,resolution.y-gl_FragCoord.y)/resolution;
 vec2 size=resolution/resolution.x*390.;
 vec2 p=uv*size;
 vec3 c=texture(home,uv).rgb;
 float cracks=0.;float shadow=0.;
 for(int i=0;i<16;i++){if(i>=count)break;vec4 hit=impacts[i];vec2 q=p-hit.xy*size;float r=length(q);float a=atan(q.y,q.x);float n=hit.z;float seed=hit.w;
 float radius=54.+min(n,5.)*22.;float fade=1.-smoothstep(radius*.72,radius,r);
 float ang=a+seed+sin(r*.09+seed)*.055+sin(r*.21+seed)*.018;
 float sectors=9.;
 float sector=floor((ang+60.)*sectors/6.283185);
 float angle=fract((ang+60.)*sectors/6.283185)-.5;
 angle+=(hash(sector+seed)-.5)*.48;
 float ray=abs(sin(angle*6.283185/sectors));
 float reach=radius*(.45+.65*hash(sector+seed*4.));
 float localFade=1.-smoothstep(reach*.76,reach,r);
 float spoke=line(ray*r,.17)*localFade;
 float rr=r+sin(a*7.+seed)*4.+sin(a*13.+seed)*2.;
 float band=floor(rr/17.);
 float rings=line(mod(rr+hash(band+seed)*5.,17.)-8.5,.13)*fade*(1.-smoothstep(15.,radius*.9,r))*smoothstep(-.15,.65,sin(a*5.+seed+band*2.));
 float tiny=line(abs(sin(ang*15.+sin(r*.16)))*r,.13)*(1.-smoothstep(5.,22.+n*3.,r));
 float edge=r-(12.+n*4.+sin(a*9.+seed)*4.+sin(a*17.)*2.);
 if(n>=2.){float hole=1.-smoothstep(-1.,1.5,edge);c=mix(c,c*.49+vec3(.12,.13,.15),hole*.85);cracks=max(cracks,line(edge,.85)*.9);}
 if(n>=3.){float lcd=r-(23.+n*7.+sin(a*5.+seed)*8.);float blot=1.-smoothstep(-2.,3.,lcd);c=mix(c,vec3(.014,.012,.023),blot*.98);
 float stripe=line(mod(q.x+seed*3.,9.)-4.5,.6)*(1.-smoothstep(26.,40.+n*10.,abs(q.x)))*(1.-smoothstep(20.,size.y*.48,abs(q.y)));vec3 rgb=.65+.35*cos(vec3(0.,2.,4.)+floor(q.x/9.)*2.3);c=mix(c,rgb,stripe*.65);}
 if(n>=4.){float exposed=r-(13.+n*3.+sin(a*8.+seed)*4.);float cut=1.-smoothstep(-1.,1.,exposed);
 vec2 grid=mod(q+50.,vec2(11.,13.));float trace=max(line(grid.x-4.,.45)*step(2.,grid.y),line(grid.y-8.,.5)*step(2.,grid.x));vec3 pcb=mix(vec3(.025,.18,.13),vec3(.56,.44,.20),trace);
 float chip=step(5.,grid.x)*step(6.,grid.y);pcb=mix(pcb,vec3(.045,.06,.065),chip*.75);c=mix(c,pcb,cut);cracks=max(cracks,line(exposed,.85));}
 cracks=max(cracks,max(max(spoke,rings*.8),tiny));shadow=max(shadow,line(ray*r-.7,.26)*localFade);
 }
 c=mix(c,c*.23,shadow*.57);c=mix(c,vec3(.91,.97,1.),cracks*.75);
 if(elapsed<.7){vec2 q=p-last*size;float t=elapsed;for(int k=0;k<18;k++){float f=float(k);float a=hash(f+last.x*121.)*6.283;vec2 v=vec2(cos(a),sin(a));vec2 d=q-v*(15.+hash(f+8.)*170.)*t-vec2(0.,85.*t*t);float shard=1.-smoothstep(1.,3.+hash(f+2.)*3.,abs(d.x)+abs(d.y)*1.4);c=mix(c,vec3(.82,.95,1.),shard*(1.-t/.7));}c+=vec3(.2)*exp(-length(q)*.07)*max(0.,1.-t*8.);}
 color=vec4(clamp(c,0.,1.),1.);
}`;
export function renderer(canvas:HTMLCanvasElement){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false});if(!gl)throw Error('WebGL 2 required');
 function shader(type:number,src:string){const s=gl!.createShader(type)!;gl!.shaderSource(s,src);gl!.compileShader(s);if(!gl!.getShaderParameter(s,gl!.COMPILE_STATUS))throw Error(gl!.getShaderInfoLog(s)||'Shader failed');return s;}
 const program=gl.createProgram()!;gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Link failed');gl.useProgram(program);gl.bindVertexArray(gl.createVertexArray());
 const u=(name:string)=>gl.getUniformLocation(program,name);
 const tex=gl.createTexture()!;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.uniform1i(u('home'),0);let tw=0,th=0;
 const res=u('resolution'),imp=u('impacts[0]'),count=u('count'),last=u('last'),elapsed=u('elapsed');
 return (d:Damage,t:number)=>{const ratio=Math.min(devicePixelRatio||1,1.5),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);if(!w||!h)return;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}if(tw!==w||th!==h){gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,homeTexture(w,h));tw=w;th=h;}gl.viewport(0,0,w,h);gl.uniform2f(res,w,h);gl.uniform4fv(imp,d.data);gl.uniform1i(count,d.count);gl.uniform2f(last,...d.last);gl.uniform1f(elapsed,Math.max(0,t-d.time));gl.drawArrays(gl.TRIANGLES,0,3);};
}