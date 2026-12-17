import {LiquidMotion,W,H,MAX,TRAIL} from './acid-motion.mjs';
import {drawNativeLiquid,liquidStamps} from '../engine-native/liquid.ts';
import {ViscousLiquidRenderer} from '../engine-native/viscous-liquid.ts';
import {EffectSprites} from '../engine-native/effect-sprites.ts';
const canvas=document.querySelector('#liquid-lab'),out=document.querySelector('#stats'),gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:false});
if(!gl)throw Error('WebGL2 unavailable');
const compile=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
const program=(v,f)=>{const p=gl.createProgram(),vs=compile(gl.VERTEX_SHADER,v),fs=compile(gl.FRAGMENT_SHADER,f);gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;};
const quad= `#version 300 es
out vec2 uv;void main(){vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));uv=q;gl_Position=vec4(q*2.-1.,0.,1.);}`;
const bg=`vec3 background(vec2 p){vec3 c=mix(vec3(.075,.115,.15),vec3(.17,.24,.27),p.y);vec2 g=abs(fract(p*vec2(9.,20.))-.5);float line=smoothstep(.47,.5,max(g.x,g.y));return c+line*.013+ .025*sin(p.x*8.+p.y*2.);}`;
const composite=program(quad,`#version 300 es
precision highp float;in vec2 uv;out vec4 frag;
${bg}
void main(){frag=vec4(background(uv),1.);}`);
const vao=gl.createVertexArray(),data=new Float32Array(MAX*(TRAIL+1)*5),viscous=new ViscousLiquidRenderer(gl);
const dummy=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,dummy);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
const host={gl,emptyBoard:dummy},sprites=new EffectSprites(gl);
const sim=new LiquidMotion(30);
let mode='new',paused=false,refill=true,manual=false,prev=0,frames=0,active=0,down=false,peak=0,bench=null,queue=[],disjoint=false,gpuSupported=false;
const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');gpuSupported=!!ext;
function collect(){if(!ext)return;if(gl.getParameter(ext.GPU_DISJOINT_EXT)){disjoint=true;for(const x of queue)gl.deleteQuery(x);queue=[];return;}while(queue.length&&gl.getQueryParameter(queue[0],gl.QUERY_RESULT_AVAILABLE)){const q=queue.shift(),ns=gl.getQueryParameter(q,gl.QUERY_RESULT);gl.deleteQuery(q);if(bench)bench.gpu.push(ns/1e6);}}
function screen(){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);gl.disable(gl.BLEND);gl.useProgram(composite);gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);}
function draw(){if(mode==='new'){
 let n=0;const put=(x,y,rX,rY,m)=>{data[n++]=x;data[n++]=y;data[n++]=rX;data[n++]=rY;data[n++]=m;};
 for(const d of sim.drops){const stretch=Math.min(2.3,1+d.vy/125);put(d.x,d.y,d.r*1.65/Math.sqrt(stretch),d.r*1.65*Math.sqrt(stretch),.88);for(let i=0;i<d.count;i++){const k=(d.cursor-1-i+TRAIL)%TRAIL,p=i/(TRAIL+1),r=d.r*(1-p)*.85;put(d.trail[k*2],d.trail[k*2+1],r*1.3,r*1.8,.48*(1-p));}}
 active=n/5;screen();viscous.draw(data,active,W,H,canvas.width,canvas.height);
 }else{screen();const contacts=sim.drops.map(d=>({x:d.x,y:d.y,ox:d.ox,oy:d.oy,age:d.age,fade:1,seed:d.seed,splash:d.age<.42,runoff:true})),stamps=[];active=contacts.length;drawNativeLiquid(host,contacts,sim.time,canvas.width,H);liquidStamps(contacts,stamps);sprites.draw(stamps,W,H);}
}
function tick(t){const dt=prev?Math.min(.05,(t-prev)/1000):1/60,delta=prev?t-prev:0;prev=t;
 collect();const q=bench&&ext&&!disjoint&&queue.length<8?gl.createQuery():null;
 const a=performance.now();if(!paused)sim.step(bench?1/60:dt,refill);const b=performance.now();if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);draw();if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);queue.push(q);}const c=performance.now();peak=Math.max(peak,active);frames++;
 if(bench&&delta){if(bench.warm>0)bench.warm--;else{bench.raf.push(delta);bench.motion.push(b-a);bench.submit.push(c-b);bench.peakInstances=Math.max(bench.peakInstances,active);if(bench.raf.length>=bench.n){const r=bench;bench=null;collect();r.resolve({raf:r.raf,motion:r.motion,submit:r.submit,gpu:disjoint?[]:r.gpu.slice(-r.n),gpuSupported,gpuDisjoint:disjoint,peakInstances:r.peakInstances,drops:sim.drops.length,merges:sim.merges,emitted:sim.emitted,heap:performance.memory?.usedJSHeapSize??null,glError:gl.getError(),lost:gl.isContextLost(),densityBytes:mode==='new'?viscous.stats.fieldBytes:0,instanceBytes:data.byteLength,renderer:gl.getParameter(gl.RENDERER)});}}}
 if(!manual&&frames%15===0)out.textContent=sim.drops.length+' drops · '+active+' instances · '+Math.round(1000/Math.max(1,delta))+' FPS';
 requestAnimationFrame(tick);
}
function setup(m,n,seed=42){mode=m;sim.reset(n,seed);peak=0;paused=false;refill=true;prev=0;}
document.querySelector('#mode').onchange=e=>setup(e.target.value,sim.target);
document.querySelector('#count').onchange=e=>setup(mode,Number(e.target.value));
document.querySelector('#reset').onclick=()=>setup(mode,sim.target);
document.querySelector('#pause').onclick=e=>{paused=!paused;e.target.textContent=paused?'继续':'暂停';};
function touch(e){const r=canvas.getBoundingClientRect();sim.emit((e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height,4);}
canvas.onpointerdown=e=>{down=true;canvas.setPointerCapture(e.pointerId);touch(e);};canvas.onpointermove=e=>{if(down)touch(e);};canvas.onpointerup=canvas.onpointercancel=()=>down=false;
window.acidLab={setup,freeze(){paused=true;},unfreeze(){paused=false;},snapshot(){return {mode,drops:sim.drops.length,merges:sim.merges,active,glError:gl.getError(),lost:gl.isContextLost(),gpuSupported};},run(m,n,seed=42,count=120){if(bench)throw Error('busy');manual=true;for(const q of queue)gl.deleteQuery(q);queue=[];disjoint=false;setup(m,n,seed);return new Promise(resolve=>{bench={resolve,n:count,warm:30,raf:[],motion:[],submit:[],gpu:[],peakInstances:0};});},video(seconds=4){if(typeof MediaRecorder==='undefined'||!canvas.captureStream)return Promise.resolve(null);return new Promise((resolve,reject)=>{const stream=canvas.captureStream(30),r=new MediaRecorder(stream),parts=[];r.ondataavailable=e=>parts.push(e.data);r.onerror=e=>reject(e.error);r.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());const blob=new Blob(parts,{type:r.mimeType}),reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);};r.start();setTimeout(()=>r.stop(),seconds*1000);});}};
requestAnimationFrame(tick);
