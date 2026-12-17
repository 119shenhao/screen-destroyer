import {LiquidMotion,W,H,MAX,TRAIL} from './acid-motion.mjs';
import {drawNativeLiquid,liquidStamps} from '../engine-native/liquid.ts';
import {EffectSprites} from '../engine-native/effect-sprites.ts';
const canvas=document.querySelector('#liquid-lab'),out=document.querySelector('#stats'),gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:false});
if(!gl)throw Error('WebGL2 unavailable');
const compile=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
const program=(v,f)=>{const p=gl.createProgram(),vs=compile(gl.VERTEX_SHADER,v),fs=compile(gl.FRAGMENT_SHADER,f);gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;};
const quad= `#version 300 es
out vec2 uv;void main(){vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));uv=q;gl_Position=vec4(q*2.-1.,0.,1.);}`;
const density=program(`#version 300 es
layout(location=0)in vec4 shape;layout(location=1)in float weight;out vec2 local;out float mass;
void main(){vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1))*2.-1.;local=q;mass=weight;vec2 p=shape.xy+q*shape.zw;gl_Position=vec4(p.x/195.-1.,1.-p.y/422.,0.,1.);}`,
`#version 300 es
precision highp float;in vec2 local;in float mass;out vec4 frag;
void main(){float r=dot(local,local),d=max(0.,1.-r);frag=vec4(d*d*mass,0.,0.,0.);}`);
const bg=`vec3 background(vec2 p){vec3 c=mix(vec3(.075,.115,.15),vec3(.17,.24,.27),p.y);vec2 g=abs(fract(p*vec2(9.,20.))-.5);float line=smoothstep(.47,.5,max(g.x,g.y));return c+line*.013+ .025*sin(p.x*8.+p.y*2.);}`;
const composite=program(quad,`#version 300 es
precision highp float;in vec2 uv;uniform sampler2D field;uniform int useField;out vec4 frag;
${bg}
void main(){vec3 base=background(uv);if(useField==0){frag=vec4(base,1.);return;}vec2 px=vec2(1./390.,1./844.);float d=texture(field,uv).r;
float alpha=smoothstep(.15,.235,d);if(alpha<.002){frag=vec4(base,1.);return;}
vec2 grad=vec2(texture(field,uv+vec2(px.x,0.)).r-texture(field,uv-vec2(px.x,0.)).r,texture(field,uv+vec2(0.,px.y)).r-texture(field,uv-vec2(0.,px.y)).r);
vec3 normal=normalize(vec3(-grad*9.,1.));float light=max(0.,dot(normal,normalize(vec3(-.6,.7,.8))));float shine=pow(max(0.,dot(normal,normalize(vec3(-.38,.55,1.)))),24.);float thick=smoothstep(.24,.85,d);
vec3 acid=mix(vec3(.46,.62,.105),vec3(.14,.26,.035),thick);acid*=.56+.62*light;acid+=vec3(.68,.83,.43)*shine*.62;float rim=(1.-smoothstep(.235,.35,d))*alpha;acid=mix(acid,vec3(.67,.81,.35),rim*.42);vec3 refract=background(clamp(uv+grad*.028,0.,1.));frag=vec4(mix(base,mix(refract,acid,.74+thick*.17),alpha),1.);}`);
const vao=gl.createVertexArray(),inst=gl.createVertexArray(),buf=gl.createBuffer(),tex=gl.createTexture(),fbo=gl.createFramebuffer();
gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);for(const [p,v]of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);
gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('density FBO incomplete');gl.bindFramebuffer(gl.FRAMEBUFFER,null);
gl.bindVertexArray(inst);gl.bindBuffer(gl.ARRAY_BUFFER,buf);const data=new Float32Array(MAX*(TRAIL+1)*5);gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,20,0);gl.vertexAttribDivisor(0,1);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.FLOAT,false,20,16);gl.vertexAttribDivisor(1,1);
const use=gl.getUniformLocation(composite,'useField'),field=gl.getUniformLocation(composite,'field');
const dummy=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,dummy);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
const host={gl,emptyBoard:dummy},sprites=new EffectSprites(gl);
const sim=new LiquidMotion(30);
let mode='new',paused=false,refill=true,manual=false,prev=0,frames=0,active=0,down=false,peak=0,bench=null,queue=[],disjoint=false,gpuSupported=false;
const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');gpuSupported=!!ext;
function collect(){if(!ext)return;if(gl.getParameter(ext.GPU_DISJOINT_EXT)){disjoint=true;for(const x of queue)gl.deleteQuery(x);queue=[];return;}while(queue.length&&gl.getQueryParameter(queue[0],gl.QUERY_RESULT_AVAILABLE)){const q=queue.shift(),ns=gl.getQueryParameter(q,gl.QUERY_RESULT);gl.deleteQuery(q);if(bench)bench.gpu.push(ns/1e6);}}
function screen(useField){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);gl.disable(gl.BLEND);gl.useProgram(composite);gl.bindVertexArray(vao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(field,0);gl.uniform1i(use,useField);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);}
function draw(){if(mode==='new'){
 let n=0;const put=(x,y,rX,rY,m)=>{data[n++]=x;data[n++]=y;data[n++]=rX;data[n++]=rY;data[n++]=m;};
 for(const d of sim.drops){const stretch=Math.min(2.3,1+d.vy/125);put(d.x,d.y,d.r*1.65/Math.sqrt(stretch),d.r*1.65*Math.sqrt(stretch),.88);for(let i=0;i<d.count;i++){const k=(d.cursor-1-i+TRAIL)%TRAIL,p=i/(TRAIL+1),r=d.r*(1-p)*.85;put(d.trail[k*2],d.trail[k*2+1],r*1.3,r*1.8,.48*(1-p));}}
 active=n/5;gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,W,H);gl.disable(gl.BLEND);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE);gl.useProgram(density);gl.bindVertexArray(inst);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,n);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,active);screen(1);
 }else{screen(0);const contacts=sim.drops.map(d=>({x:d.x,y:d.y,ox:d.ox,oy:d.oy,age:d.age,fade:1,seed:d.seed,splash:d.age<.42,runoff:true})),stamps=[];active=contacts.length;drawNativeLiquid(host,contacts,sim.time,canvas.width,H);liquidStamps(contacts,stamps);sprites.draw(stamps,W,H);}
}
function tick(t){const dt=prev?Math.min(.05,(t-prev)/1000):1/60,delta=prev?t-prev:0;prev=t;
 collect();const q=bench&&ext&&!disjoint&&queue.length<8?gl.createQuery():null;
 const a=performance.now();if(!paused)sim.step(bench?1/60:dt,refill);const b=performance.now();if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);draw();if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);queue.push(q);}const c=performance.now();peak=Math.max(peak,active);frames++;
 if(bench&&delta){if(bench.warm>0)bench.warm--;else{bench.raf.push(delta);bench.motion.push(b-a);bench.submit.push(c-b);bench.peakInstances=Math.max(bench.peakInstances,active);if(bench.raf.length>=bench.n){const r=bench;bench=null;collect();r.resolve({raf:r.raf,motion:r.motion,submit:r.submit,gpu:disjoint?[]:r.gpu.slice(-r.n),gpuSupported,gpuDisjoint:disjoint,peakInstances:r.peakInstances,drops:sim.drops.length,merges:sim.merges,emitted:sim.emitted,heap:performance.memory?.usedJSHeapSize??null,glError:gl.getError(),lost:gl.isContextLost(),densityBytes:W*H*4,instanceBytes:data.byteLength,renderer:gl.getParameter(gl.RENDERER)});}}}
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
