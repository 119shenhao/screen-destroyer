import {GPUVector} from './gpu-vector.ts';
import {renderRatio} from './resolution.ts';
const TAU=Math.PI*2;
export const FUSE=1.2;
type Charge={x:number;y:number;born:number;seed:number};
type Blast=Charge&{at:number};
export class BombState{
 charges:Charge[]=[];blasts:Blast[]=[];count=0;
 place(x:number,y:number,t:number){if(this.charges.length>=24)return false;this.charges.push({x,y,born:t,seed:Math.random()*1000});return true;}
 step(t:number,explode:(x:number,y:number)=>void){
  if(!this.animating)return;
  let n=0;for(const b of this.blasts)if(t-b.at<.85)this.blasts[n++]=b;this.blasts.length=n;
  const due:Charge[]=[];n=0;for(const b of this.charges){if(t-b.born>=FUSE-1e-9)due.push(b);else this.charges[n++]=b;}this.charges.length=n;
  for(const b of due){this.count++;this.blasts.push({...b,at:t});explode(b.x,b.y);}
 }
 reset(){this.charges=[];this.blasts=[];this.count=0;}
 get animating(){return this.charges.length>0||this.blasts.length>0;}
 shake(t:number){return this.blasts.reduce((v,b)=>Math.max(v,Math.pow(Math.max(0,1-(t-b.at)/.36),2)),0);}
}
// Native GPU batch for the experimental bomb layer. Each instance is a
// shaded quad; the CPU only supplies positions, colors and animation parameters.
type RGBA=[number,number,number,number];
const rgba=(r:number,g:number,b:number,a=1):RGBA=>[r/255,g/255,b/255,a];
function bombGPU(layer:HTMLCanvasElement,gl:WebGL2RenderingContext){
 const vs=`#version 300 es
 layout(location=0) in vec4 box;
 layout(location=1) in vec4 colorA;
 layout(location=2) in vec4 colorB;
 layout(location=3) in vec4 params;
 uniform vec2 size;
 out vec2 uv;out vec4 ca;out vec4 cb;out vec4 p;
 void main(){
  vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1))*2.-1.;
  float c=cos(params.y),s=sin(params.y);
  vec2 xy=q*box.zw;
  xy=vec2(c*xy.x-s*xy.y,s*xy.x+c*xy.y)+box.xy;
  gl_Position=vec4(xy.x/size.x*2.-1.,1.-xy.y/size.y*2.,0.,1.);
  uv=q;ca=colorA;cb=colorB;p=params;
 }`;
 const fs=`#version 300 es
 precision highp float;
 in vec2 uv;in vec4 ca;in vec4 cb;in vec4 p;out vec4 outColor;
 void main(){
  float d=length(uv),aa=max(fwidth(d),.002);
  vec4 col=ca;
  if(p.x<.5){col=mix(ca,cb,clamp(d,0.,1.));col.a*=1.-smoothstep(1.-aa,1.,d);}
  else if(p.x<1.5){float t=clamp(length(uv+vec2(.38,.47))*.8,0.,1.);
   col=mix(ca,cb,smoothstep(0.,.95,t));col.a*=1.-smoothstep(1.-aa,1.,d);}
  else if(p.x<2.5){float ring=abs(d-p.z);col.a*=1.-smoothstep(p.w,p.w+aa,ring);}
  else if(p.x<3.5){float edge=max(abs(uv.x),abs(uv.y));col.a*=1.-smoothstep(.94,1.,edge);}
  else if(p.x<4.5){col.a*=pow(max(0.,1.-d),2.);}
  else{col=mix(ca,cb,smoothstep(0.,.32,d));col.a*=1.-smoothstep(.3,1.,d);}
  outColor=col;
 }`;
 function compile(type:number,source:string){const sh=gl!.createShader(type)!;gl!.shaderSource(sh,source);gl!.compileShader(sh);if(!gl!.getShaderParameter(sh,gl!.COMPILE_STATUS))throw Error(gl!.getShaderInfoLog(sh)||'Bomb shader compile failed');return sh;}
 const program=gl.createProgram()!,v=compile(gl.VERTEX_SHADER,vs),f=compile(gl.FRAGMENT_SHADER,fs);
 gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Bomb shader link failed');
 gl.deleteShader(v);gl.deleteShader(f);
 const vao=gl.createVertexArray()!,buffer=gl.createBuffer()!,size=gl.getUniformLocation(program,'size');
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,64,i*16);gl.vertexAttribDivisor(i,1);}
 let data=new Float32Array(16384),n=0,capacity=0;
 function quad(x:number,y:number,hx:number,hy:number,a:RGBA,b:RGBA,kind=0,angle=0,z=0,w=0){
  if(n+16>data.length){const next=new Float32Array(data.length*2);next.set(data);data=next;}
  data[n]=x;data[n+1]=y;data[n+2]=hx;data[n+3]=hy;for(let i=0;i<4;i++){data[n+4+i]=a[i];data[n+8+i]=b[i];}data[n+12]=kind;data[n+13]=angle;data[n+14]=z;data[n+15]=w;n+=16;
 }
 function line(x:number,y:number,X:number,Y:number,width:number,color:RGBA){
  quad((x+X)/2,(y+Y)/2,Math.hypot(X-x,Y-y)/2+width/2,width/2,color,color,3,Math.atan2(Y-y,X-x));
 }
 function orb(x:number,y:number,age:number,seed:number){
  const s=.72+.28*Math.min(1,age/.10),red=age>.8&&Math.floor(age*25)%2===0;
  quad(x,y+3*s,26*s,26*s,rgba(0,0,0,.65),rgba(0,0,0,0),4);
  quad(x,y,21*s,21*s,red?rgba(252,150,124):rgba(146,155,160),red?rgba(71,11,7):rgba(9,12,17),1);
  const metal=rgba(98,106,112);quad(x,y-21.5*s,5*s,3.5*s,metal,metal,3);
  let px=x,py=y-25*s;for(let i=1;i<=8;i++){const t=i/8,u=1-t,X=x+(2*u*t+13*t*t)*s,Y=y+(-25*u*u-78*u*t-34*t*t)*s;line(px,py,X,Y,3*s,rgba(184,155,105));px=X;py=Y;}
  quad(x+13*s,y-34*s,9*s,9*s,rgba(255,247,191),rgba(255,133,0,0),0);
  for(let i=0;i<9;i++){const p=(age*5+i*.137)%1,a=seed+i*2.4,dx=Math.cos(a),dy=Math.sin(a),sx=x+(13+dx*p*19)*s,sy=y+(-34+dy*p*19+6*p*p)*s;line(sx,sy,sx+dx*3*s,sy+dy*3*s,1.2*s,i%2?rgba(255,196,82,1-p):rgba(255,245,213,1-p));}
 }
 function blast(x:number,y:number,a:number,seed:number,hh:number){
  if(a<.13){const f=1-a/.13,R=45+a*600;const flash=rgba(255,246,207,f*.16);quad(195,hh/2,195,hh/2,flash,flash,3);quad(x,y,R,R,rgba(255,255,245,f),rgba(255,209,102,f*.85),5);}
  for(let i=0;i<3;i++){const p=(a-i*.035)/.34;if(p<0||p>1)continue;const rad=8+145*p,half=(2.7*(1-p)+.5)/2,R=rad+half+2;quad(x,y,R,R,rgba(255,235,186,(1-p)*.55),rgba(0,0,0,0),2,0,rad/R,half/R);}
  for(let i=0;i<22;i++){const q=seed+i*2.399,dist=(35+i%7*10)*(1-Math.exp(-a*7)),px=x+Math.cos(q)*dist,py=y+Math.sin(q)*dist-a*22,rad=5+a*20+i%4*2,alpha=Math.sin(Math.PI*Math.min(1,a/.85))*.18;quad(px,py,rad,rad,rgba(45,42,39,alpha),rgba(45,42,39,0),0);}
 }
 return {begin(){n=0;},orb,blast,finish(W:number,H:number,hh:number){
  gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(program);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  if(data.byteLength>capacity){capacity=data.byteLength;gl.bufferData(gl.ARRAY_BUFFER,capacity,gl.DYNAMIC_DRAW);}
  gl.uniform2f(size,390,hh);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  if(n){gl.bufferSubData(gl.ARRAY_BUFFER,0,data.subarray(0,n));gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n/16);}
  layer.dataset.gpuInstances=String(n/16);
 }};
}
export function createBomb(game:HTMLElement,nav:HTMLElement){
 const button=nav.querySelector<HTMLButtonElement>('#bomb')!,state=new BombState();
 const layer=document.createElement('canvas');layer.id='bomb-overlay';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';game.append(layer);
 const pass=new GPUVector(game,layer,100,100),gpu=bombGPU(layer,pass.gl);layer.dataset.renderer='webgl2';let active=false,dirty=true;
 function draw(t:number){
  const w=game.clientWidth,h=game.clientHeight,r=renderRatio(w,h,'motion');const W=Math.round(w*r),H=Math.round(h*r);
  if(!W||!H)return;
  if(!dirty&&!state.animating&&layer.width===W&&layer.height===H)return;
  if(layer.width!==W||layer.height!==H){layer.width=W;layer.height=H;}
  const s=W/390,hh=H/s;
  gpu.begin();
  if(active&&state.charges.length===0)gpu.orb(350,hh-69,0,1);
  for(const b of state.charges)gpu.orb(b.x*390,b.y*hh,Math.max(0,t-b.born),b.seed);
  for(const b of state.blasts)gpu.blast(b.x*390,b.y*hh,Math.max(0,t-b.at),b.seed,hh);
  pass.bindRetained();gpu.finish(W,H,hh);pass.finish();pass.setContentVisible(active||state.animating);
  layer.dataset.pending=String(state.charges.length);layer.dataset.explosions=String(state.count);layer.dataset.blasts=String(state.blasts.length);dirty=false;
 }
 return {button,state,get active(){return active;},get animating(){return state.animating;},setActive(v:boolean){active=v;dirty=true;button.setAttribute('aria-pressed',String(v));},place(x:number,y:number,t:number){dirty=true;return state.place(x,y,t);},step(t:number,explode:(x:number,y:number)=>void){if(state.animating)dirty=true;state.step(t,explode);},shake:(t:number)=>state.shake(t),draw,reset(){state.reset();dirty=true;}};
}
export function bombSamples(rate:number,random:()=>number=Math.random){
 const out=new Float32Array(Math.floor(rate*.72));let low=0,mid=0;
 for(let i=0;i<out.length;i++){const t=i/rate,n=random()*2-1;low+=(n-low)*.028;mid+=(n-mid)*.23;const thump=Math.sin(TAU*(95*t-45*t*t))*Math.exp(-t*12)*.8;const body=low*Math.exp(-t*7)*1.8;const crack=(n-mid)*Math.exp(-t*95)*.48;const glass=(mid-low)*Math.exp(-t*19)*.35;out[i]=Math.tanh(thump+body+crack+glass)*Math.min(1,t/.0015,(out.length-1-i)/(rate*.03));}
 out[0]=0;out[out.length-1]=0;return out;
}
