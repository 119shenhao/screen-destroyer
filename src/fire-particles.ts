// Particle-driven scalar combustion field: no flame-shaped sprites or solid vector silhouettes.
// Stable world-space tiles combine adjacent plumes before coloring.
const TAU=Math.PI*2,clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const smooth=(n:number)=>{n=clamp(n,0,1);return n*n*(3-2*n);};
const TILE=64,PAD=1,W=TILE+PAD*2,H=W;
export const FIRE_RATE_BUDGET=1100;
export type FireParticle={x:number;y:number;vx:number;vy:number;age:number;life:number;size:number;seed:number;angle:number;ember:boolean;ox:number;oy:number;scale:number};
export function fireParticle(x:number,y:number,scale:number,random:()=>number=Math.random):FireParticle{
 const ember=random()<.045;
 return {x:x+(random()-.5)*13*scale,y:y+(random()-.5)*4*scale,vx:(random()-.5)*18*scale,vy:-(ember?75+random()*92:30+random()*55)*scale,age:0,life:ember?.35+random()*.55:.43+random()*.38,size:(ember?.5+random()*.7:4.2+random()*4.6)*scale,seed:random(),angle:(random()-.5)*.65,ember,ox:x,oy:y,scale};
}
export function advanceFire(p:FireParticle,dt:number){
 p.age+=dt;const u=clamp(p.age/p.life,0,1);
 p.vx+=(Math.sin(p.age*19+p.seed*TAU)*31*p.scale-p.vx*1.4)*dt;
 p.vy-=p.scale*dt*(p.ember?8:28);
 p.x+=p.vx*dt;p.y+=p.vy*dt;p.angle+=Math.sin(p.age*17+p.seed*TAU)*dt*.65;
 return u<1;
}
export function fireEnvelope(age:number){const u=clamp(age,0,1);return smooth(u/.065)*(1-smooth((u-.28)/.72));}
function noise(x:number,y:number,seed:number){
 const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(x-ix),fy=smooth(y-iy);
 const hash=(a:number,b:number)=>{const v=Math.sin(a*127.1+b*311.7+seed*73.83)*43758.5453;return v-Math.floor(v);};
 return (hash(ix,iy)*(1-fx)+hash(ix+1,iy)*fx)*(1-fy)+(hash(ix,iy+1)*(1-fx)+hash(ix+1,iy+1)*fx)*fy;
}
const N=128;
function noiseMap(){const a=new Float32Array(N*N);for(let y=0;y<N;y++)for(let x=0;x<N;x++)a[y*N+x]=noise(x*.105,y*.105,3)*.57+noise(x*.28,y*.28,8)*.28+noise(x*.65,y*.65,17)*.15;return a;}
const texture=noiseMap();
function sample(x:number,y:number){const xx=Math.floor(x),yy=Math.floor(y),fx=x-xx,fy=y-yy;const at=(a:number,b:number)=>texture[(b&127)*N+(a&127)];return (at(xx,yy)*(1-fx)+at(xx+1,yy)*fx)*(1-fy)+(at(xx,yy+1)*(1-fx)+at(xx+1,yy+1)*fx)*fy;}
const ramp=[[105,13,3],[206,43,5],[255,100,12],[255,174,52],[255,226,141],[255,248,216]];
export function fireColor(heat:number){const p=clamp(heat,0,1)*(ramp.length-1),a=Math.floor(p),b=Math.min(a+1,ramp.length-1),u=p-a;return ramp[a].map((n,j)=>Math.round(n+(ramp[b][j]-n)*u));}
// Source identity is independent of the tool tip and particle position.
export type FireSource={id:string|object;x:number;y:number;scale:number;rate:number;fade:number};
type Emission={rate:number;credit:number};
export class FireSimulation{
 particles:FireParticle[]=[];
 private emissions=new Map<FireSource['id'],Emission>();private nextEmissions=new Map<FireSource['id'],Emission>();
 private random:()=>number;
 constructor(random:()=>number=Math.random){this.random=random;}
 step(sources:FireSource[],dt:number){
  dt=clamp(dt,0,.12);
  let live=0;for(const p of this.particles)if(advanceFire(p,dt))this.particles[live++]=p;this.particles.length=live;
  const demand=sources.reduce((sum,s)=>sum+clamp(s.rate,0,200),0),factor=Math.min(1,FIRE_RATE_BUDGET/Math.max(1,demand));
  const next=this.nextEmissions;next.clear();
  for(const s of sources){
   if(s.scale<=0||s.fade<=0)continue;
   const target=clamp(s.rate,0,200)*factor;
   const e=this.emissions.get(s.id)??{rate:target,credit:this.random()};
   // No source-count threshold: ease existing emitters into their new budgets.
   e.rate+=(target-e.rate)*(1-Math.exp(-dt/.22));
   e.credit+=e.rate*clamp(s.fade,0,1)*dt;
   const count=Math.floor(e.credit);e.credit-=count;next.set(s.id,e);
   for(let j=0;j<count;j++){
    const p=fireParticle(s.x,s.y,s.scale,this.random);
    advanceFire(p,dt*(j+.5)/count);this.particles.push(p);
   }
  }
  this.nextEmissions=this.emissions;this.emissions=next;
 }
 reset(){this.particles.length=0;this.emissions.clear();this.nextEmissions.clear();}
}
type Blob={x:number;y:number;radius:number;ry:number;opacity:number;temp:number;originY:number};
type Tile={x:number;y:number;blobs:Blob[]};
// Bin by actual support, not emitter: neighboring flames add density in the same field.
function fireTiles(particles:FireParticle[],scale:number){
 const tiles=new Map<string,Tile>();
 for(const p of particles){
  if(p.ember)continue;
  const u=p.age/p.life,radius=p.size/scale*(.75+u*.65)*(1-.46*smooth((u-.62)/.38)),ry=radius*(1.55+u*.45);
  const b={x:p.x/scale,y:p.y/scale,radius,ry,opacity:fireEnvelope(u),temp:1-u*.82,originY:p.oy/scale};
  if(b.opacity<=0)continue;
  for(let ty=Math.floor((b.y-ry-PAD)/TILE);ty<=Math.floor((b.y+ry+PAD)/TILE);ty++){
   for(let tx=Math.floor((b.x-radius-PAD)/TILE);tx<=Math.floor((b.x+radius+PAD)/TILE);tx++){
    const key=tx+','+ty;let tile=tiles.get(key);if(!tile){tile={x:tx*TILE,y:ty*TILE,blobs:[]};tiles.set(key,tile);}tile.blobs.push(b);
   }
  }
 }
 return tiles;
}
export class FireField extends FireSimulation{
 private raster:HTMLCanvasElement;
 private ctx:CanvasRenderingContext2D|null;
 private image?:ImageData;
 private frame?:ImageData;
 private density=new Float32Array(W*H);
 private heat=new Float32Array(W*H);
 private origin=new Float32Array(W*H);
 private clock=0;
 constructor(){super();this.raster=document.createElement('canvas');this.raster.width=W;this.raster.height=H;this.ctx=this.raster.getContext('2d');this.image=this.ctx?.createImageData(W,H);}
 draw(c:CanvasRenderingContext2D,dt:number,sources:FireSource[],scale:number){
  this.clock+=clamp(dt,0,.12);this.step(sources,dt);
  if(!this.particles.length||scale<=0)return;
  c.save();c.imageSmoothingEnabled=true;
  if(this.ctx&&this.image){
   const pixels=this.image.data,time=this.clock,tiles=[...fireTiles(this.particles,scale).values()];
   // Assemble one complete raster in CPU memory before submitting it to Canvas.
   // Avoid repeatedly mutating a shared canvas between drawImage calls, which can
   // expose incorrectly reused tile contents on mobile deferred compositors.
   let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
   for(const tile of tiles){left=Math.min(left,tile.x);top=Math.min(top,tile.y);right=Math.max(right,tile.x+TILE);bottom=Math.max(bottom,tile.y+TILE);}
   if(tiles.length){
    const width=right-left,height=bottom-top;
    if(!this.frame||this.frame.width!==width||this.frame.height!==height){
     this.raster.width=width;this.raster.height=height;
     this.frame=this.ctx.createImageData(width,height);
    }
    const frame=this.frame.data;frame.fill(0);
    for(const tile of tiles){
    const ox=tile.x-PAD,oy=tile.y-PAD;
    this.density.fill(0);this.heat.fill(0);this.origin.fill(0);
    for(const b of tile.blobs){
     const x=b.x-ox,y=b.y-oy;
     for(let yy=Math.max(0,Math.floor(y-b.ry));yy<=Math.min(H-1,Math.ceil(y+b.ry));yy++){
      const dy=(yy-y)/b.ry;
      for(let xx=Math.max(0,Math.floor(x-b.radius));xx<=Math.min(W-1,Math.ceil(x+b.radius));xx++){
       const dx=(xx-x)/b.radius,z=1-dx*dx-dy*dy;if(z<=0)continue;
       const k=yy*W+xx,m=z*z*b.opacity*.91;this.density[k]+=m;this.heat[k]+=m*b.temp;this.origin[k]+=m*b.originY;
      }
     }
    }
    for(let yy=0;yy<H;yy++){
     const wy=oy+yy,swirl=Math.sin(wy*.17+time*6)*5;
     for(let xx=0;xx<W;xx++){
      const k=yy*W+xx,j=k*4,m=this.density[k];
      if(m<.012){pixels[j+3]=0;continue;}
      const wx=ox+xx;
      // World-space turbulence stays continuous across tile boundaries and source changes.
      const n=sample(wx*.92+swirl,wy*1.1+time*47),fine=sample(wx*1.8,wy*1.9+time*76);
      const height=clamp((this.origin[k]/m-wy)/68,0,1);
      const threshold=.12+height*.07+(n-.48)*.44+(fine-.5)*.14;
      const field=Math.max(0,m-threshold),opacity=smooth(field/.62)*(.93-height*.31);
      if(opacity<.004){pixels[j+3]=0;continue;}
      const temp=clamp(this.heat[k]/Math.max(.001,m)*.83+Math.min(.16,field*.06)+(n-.5)*.23-height*.10,0,1);
      const p=temp*(ramp.length-1),a=Math.floor(p),b=Math.min(a+1,ramp.length-1),u=p-a;
      pixels[j]=ramp[a][0]+(ramp[b][0]-ramp[a][0])*u;
      pixels[j+1]=ramp[a][1]+(ramp[b][1]-ramp[a][1])*u;
      pixels[j+2]=ramp[a][2]+(ramp[b][2]-ramp[a][2])*u;
      pixels[j+3]=Math.round(opacity*255);
     }
    }
    // Copy the core to its world-space position, then sample all seams from one image.
    for(let row=0;row<TILE;row++){
     const start=((row+PAD)*W+PAD)*4,end=start+TILE*4;
     const dest=((tile.y-top+row)*width+tile.x-left)*4;
     frame.set(pixels.subarray(start,end),dest);
    }
    }
    this.ctx.putImageData(this.frame,0,0);
    c.drawImage(this.raster,left*scale,top*scale,width*scale,height*scale);
   }
  }
  for(const p of this.particles){if(!p.ember)continue;const u=p.age/p.life;c.globalAlpha=fireEnvelope(u)*.82;c.strokeStyle=u<.4?'#ffdb91':'#b74d15';c.lineWidth=p.size;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x-p.vx*.015,p.y-p.vy*.015);c.stroke();}
  c.restore();
 }
 reset(){super.reset();this.clock=0;this.frame=undefined;}
}

/** Native WebGL2 scalar field: additive density/temperature accumulation followed
 * by a world-space combustion shader. Shares the original particle simulation. */
// Return disjoint horizontal runs; fall back to a single box if the GPU would
// spend more on draw calls than on the unused pixels. No sampling changes.
export function fireShadeRects(mask:Uint8Array,cols:number,rows:number,tile:number,w:number,h:number,bounds:[number,number,number,number]){
 const runs:[number,number,number,number][]=[];let area=0;
 for(let y=0;y<rows;y++){for(let x=0;x<cols;){if(!mask[y*cols+x]){x++;continue;}const start=x;while(x<cols&&mask[y*cols+x])x++;
  const l=Math.max(bounds[0],start*tile),r=Math.min(bounds[2],x*tile),b=Math.max(bounds[1],y*tile),t=Math.min(bounds[3],(y+1)*tile,h);
  if(r<=l||t<=b)continue;area+=(r-l)*(t-b);
  const prev=runs.find(q=>q[0]===l&&q[2]===r&&q[3]===b);if(prev)prev[3]=t;else runs.push([l,b,r,t]);
 }}
 const boxArea=(bounds[2]-bounds[0])*(bounds[3]-bounds[1]);
 return runs.length>0&&runs.length<=12&&area<boxArea*.68?runs:[bounds];
}
type FireScratch={texture:WebGLTexture;fbo:WebGLFramebuffer;half:boolean};
// Fields are composited synchronously before the next tool uses the scratch.
const scratchByContext=new WeakMap<WebGL2RenderingContext,Map<string,FireScratch>>();
export class GPUFireField extends FireSimulation{
 private gl:WebGL2RenderingContext;
 private field:WebGLProgram;private shade:WebGLProgram;
 private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;
 private target!:WebGLTexture;private noiseTex:WebGLTexture;private fbo!:WebGLFramebuffer;
 private width=0;private height=0;private clock=0;private half:boolean;
 private data=new Float32Array(8192);private n=0;private capacity=this.data.byteLength;private shadeMask=new Uint8Array(0);
 private fieldUniforms!: {size:WebGLUniformLocation|null;encode:WebGLUniformLocation|null;ember:WebGLUniformLocation|null};
 private shadeUniforms!: {field:WebGLUniformLocation|null;noiseTex:WebGLUniformLocation|null;size:WebGLUniformLocation|null;clock:WebGLUniformLocation|null;encode:WebGLUniformLocation|null};
 private layer:HTMLCanvasElement;
 private sharedContext=false;
 constructor(layer:HTMLCanvasElement,context?:WebGL2RenderingContext){
  super();this.layer=layer;this.sharedContext=!!context;
  const gl=context??layer.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,preserveDrawingBuffer:true});
  if(!gl)throw Error('WebGL2 required for combustion field');
  this.gl=gl;this.half=!!gl.getExtension('EXT_color_buffer_float');
  const build=(vert:string,frag:string)=>{
   const compile=(type:number,source:string)=>{const s=gl.createShader(type)!;gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'Fire shader compilation failed');return s;};
   const p=gl.createProgram()!,v=compile(gl.VERTEX_SHADER,vert),f=compile(gl.FRAGMENT_SHADER,frag);
   gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Fire shader linking failed');gl.deleteShader(v);gl.deleteShader(f);return p;
  };
  this.field=build(`#version 300 es
  layout(location=0) in vec4 box;
  layout(location=1) in vec4 info;
  uniform vec2 size;
  out vec2 uv;out vec4 v;out float wy;
  void main(){vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1))*2.-1.;
    float c=cos(info.w),s=sin(info.w);vec2 pos=q*box.zw;
    pos=vec2(c*pos.x-s*pos.y,s*pos.x+c*pos.y)+box.xy;
    uv=q;v=info;wy=pos.y;gl_Position=vec4(pos.x/size.x*2.-1.,1.-pos.y/size.y*2.,0.,1.);}
  `,`#version 300 es
  precision highp float;
  in vec2 uv;in vec4 v;in float wy;uniform float encode;uniform int ember;out vec4 color;
  void main(){
    if(ember==1){float a=v.x*(1.-smoothstep(.70,1.,abs(uv.y)))*(1.-smoothstep(.75,1.,abs(uv.x)));vec3 c=mix(vec3(1.,.859,.569),vec3(.718,.302,.082),step(.4,v.y));color=vec4(c*a,a);return;}
    float z=max(0.,1.-dot(uv,uv)),m=z*z*v.x*.91*encode;
    color=vec4(m,m*v.y,m*clamp((v.z-wy+96.)/192.,0.,1.),0.);
  }`);
  this.shade=build(`#version 300 es
  out vec2 uv;
  void main(){vec2 q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=q;gl_Position=vec4(q*2.-1.,0.,1.);}
  `,`#version 300 es
  precision highp float;
  in vec2 uv;uniform sampler2D field;uniform sampler2D noiseTex;uniform vec2 size;uniform float clock;uniform float encode;out vec4 color;
  float ns(vec2 p){return texture(noiseTex,(p+.5)/128.).r;}
  vec3 ramp(float t){vec3 a[6]=vec3[6](vec3(105,13,3),vec3(206,43,5),vec3(255,100,12),vec3(255,174,52),vec3(255,226,141),vec3(255,248,216));float p=clamp(t,0.,1.)*5.;int i=int(floor(p));return mix(a[i],a[min(i+1,5)],fract(p))/255.;}
  void main(){
    vec3 f=texture(field,uv).rgb/encode;float m=f.r;if(m<.012){color=vec4(0);return;}
    vec2 world=vec2(uv.x,1.-uv.y)*size;
    float height=clamp((f.b/m*192.-96.)/68.,0.,1.);
    float swirl=sin(world.y*.17+clock*6.)*5.;
    float n=ns(vec2(world.x*.92+swirl,world.y*1.1+clock*47.)),fine=ns(vec2(world.x*1.8,world.y*1.9+clock*76.));
    float threshold=.12+height*.07+(n-.48)*.44+(fine-.5)*.14;
    float density=max(0.,m-threshold),a=smoothstep(0.,.62,density)*(.93-height*.31);
    float temp=clamp(f.g/max(.001,m)*.83+min(.16,density*.06)+(n-.5)*.23-height*.10,0.,1.);
    color=vec4(ramp(temp)*a,a);
  }`);
  this.fieldUniforms={size:gl.getUniformLocation(this.field,'size'),encode:gl.getUniformLocation(this.field,'encode'),ember:gl.getUniformLocation(this.field,'ember')};
  this.shadeUniforms={field:gl.getUniformLocation(this.shade,'field'),noiseTex:gl.getUniformLocation(this.shade,'noiseTex'),size:gl.getUniformLocation(this.shade,'size'),clock:gl.getUniformLocation(this.shade,'clock'),encode:gl.getUniformLocation(this.shade,'encode')};
  this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;
  gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);
  for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(i,1);}
  this.noiseTex=gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D,this.noiseTex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,N,N,0,gl.RED,gl.UNSIGNED_BYTE,Uint8Array.from(texture,n=>Math.round(n*255)));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
  layer.dataset.renderer='webgl2';
 }
 // Preallocate the common density target during startup, not the first flame.
 prewarm(w:number,h:number,scale:number){if(w>0&&h>0&&scale>0)this.resize(Math.max(1,Math.round(w/scale)),Math.max(1,Math.round(h/scale)));}
 private resize(w:number,h:number){
  const gl=this.gl,key=w+':'+h;let pool=scratchByContext.get(gl);if(!pool){pool=new Map();scratchByContext.set(gl,pool);}
  let scratch=pool.get(key);
  if(!scratch){
   const texture=gl.createTexture()!,fbo=gl.createFramebuffer()!;
   let half=!!gl.getExtension('EXT_color_buffer_float');
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
   const allocate=()=>gl.texImage2D(gl.TEXTURE_2D,0,half?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,half?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
   allocate();if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE&&half){half=false;allocate();}
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Fire framebuffer unavailable');
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);scratch={texture,fbo,half};
   // Two sizes cover portrait/landscape and the differing tool scales; old
   // surfaces are not retained indefinitely across orientation changes.
   if(pool.size>=2){const oldest=pool.keys().next().value!;const old=pool.get(oldest)!;gl.deleteFramebuffer(old.fbo);gl.deleteTexture(old.texture);pool.delete(oldest);}
  }else pool.delete(key);
  pool.set(key,scratch);this.width=w;this.height=h;this.target=scratch.texture;this.fbo=scratch.fbo;this.half=scratch.half;
  const format=this.half?'rgba16f':'rgba8';if(this.layer.dataset.fieldFormat!==format)this.layer.dataset.fieldFormat=format;
 }
 private push(x:number,y:number,rx:number,ry:number,a:number,b:number,c:number,d:number){
  if(this.n+8>this.data.length){const next=new Float32Array(this.data.length*2);next.set(this.data);this.data=next;}
  const i=this.n,v=this.data;v[i]=x;v[i+1]=y;v[i+2]=rx;v[i+3]=ry;v[i+4]=a;v[i+5]=b;v[i+6]=c;v[i+7]=d;this.n+=8;
 }
 private batch(sizeX:number,sizeY:number,encode:number,ember:boolean){
  const gl=this.gl;gl.useProgram(this.field);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  const u=this.fieldUniforms;gl.uniform2f(u.size,sizeX,sizeY);
  gl.uniform1f(u.encode,encode);gl.uniform1i(u.ember,Number(ember));
  if(this.n){if(this.capacity<this.n*4){this.capacity=this.data.byteLength;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,0,this.data,0,this.n);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.n/8);}
 }
 drawGPU(dt:number,sources:FireSource[],scale:number,w:number,h:number,output?:{framebuffer:WebGLFramebuffer;width:number;height:number}){
  this.clock+=clamp(dt,0,.12);this.step(sources,dt);
  if(scale<=0||w<=0||h<=0)return;
  const gl=this.gl,sx=w/scale,sy=h/scale;
  gl.disable(gl.SCISSOR_TEST);gl.disable(gl.STENCIL_TEST);gl.colorMask(true,true,true,true);
  // No combustion: clear the shared model/smoke output, not a full-screen fire shader pass.
  if(!this.particles.length){if(!output){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.layer.width,this.layer.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}this.layer.dataset.gpuBlobs='0';this.layer.dataset.gpuEmbers='0';return;}
  this.resize(Math.max(1,Math.round(sx)),Math.max(1,Math.round(sy)));
  const densityEncode=this.half?1:.25;
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);gl.viewport(0,0,this.width,this.height);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
  this.n=0;let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  const ow=output?.width??this.layer.width,oh=output?.height??this.layer.height,tile=128,cols=Math.ceil(ow/tile),rows=Math.ceil(oh/tile);
  if(this.shadeMask.length<cols*rows)this.shadeMask=new Uint8Array(cols*rows);this.shadeMask.fill(0,0,cols*rows);
  for(const p of this.particles){if(p.ember)continue;const u=p.age/p.life,rad=p.size/scale*(.75+u*.65)*(1-.46*smooth((u-.62)/.38)),x=p.x/scale,y=p.y/scale,ry=rad*(1.55+u*.45);
   const opacity=fireEnvelope(u);if(opacity<=0)continue;
   const l=Math.max(0,Math.floor(((x-rad)/sx-3/this.width)*ow)),r=Math.min(ow,Math.ceil(((x+rad)/sx+3/this.width)*ow));
   const b=Math.max(0,Math.floor((1-(y+ry)/sy-3/this.height)*oh)),t=Math.min(oh,Math.ceil((1-(y-ry)/sy+3/this.height)*oh));
   if(r<=l||t<=b)continue;
   this.push(x,y,rad,ry,opacity,1-u*.82,p.oy/scale,0);left=Math.min(left,x-rad);right=Math.max(right,x+rad);top=Math.min(top,y-ry);bottom=Math.max(bottom,y+ry);
   const x0=Math.floor(l/tile),x1=Math.floor((r-1)/tile);
   for(let j=Math.floor(b/tile);j<=Math.floor((t-1)/tile);j++)this.shadeMask.fill(1,j*cols+x0,j*cols+x1+1);
  }
  const blobs=this.n/8;this.batch(sx,sy,densityEncode,false);
  gl.bindFramebuffer(gl.FRAMEBUFFER,output?.framebuffer??null);gl.viewport(0,0,output?.width??this.layer.width,output?.height??this.layer.height);if(output){gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);}else{gl.clear(gl.COLOR_BUFFER_BIT);gl.disable(gl.BLEND);}
  if(blobs){
   // Expand by several field texels to include the complete bilinear sampling fringe.
   const x0=Math.max(0,Math.floor((left/sx-3/this.width)*ow)),x1=Math.min(ow,Math.ceil((right/sx+3/this.width)*ow));
   const y0=Math.max(0,Math.floor((1-bottom/sy-3/this.height)*oh)),y1=Math.min(oh,Math.ceil((1-top/sy+3/this.height)*oh));
   if(x1>x0&&y1>y0){gl.enable(gl.SCISSOR_TEST);gl.scissor(x0,y0,x1-x0,y1-y0);const u=this.shadeUniforms;
    gl.useProgram(this.shade);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.target);gl.uniform1i(u.field,0);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.noiseTex);gl.uniform1i(u.noiseTex,1);
    gl.uniform2f(u.size,sx,sy);gl.uniform1f(u.clock,this.clock);gl.uniform1f(u.encode,densityEncode);
    gl.bindVertexArray(this.vao);const rects=fireShadeRects(this.shadeMask,cols,rows,tile,ow,oh,[x0,y0,x1,y1]);for(const [l,b,r,t] of rects){gl.scissor(l,b,r-l,t-b);gl.drawArrays(gl.TRIANGLES,0,3);}gl.disable(gl.SCISSOR_TEST);}
  }
  this.n=0;
  for(const p of this.particles){if(!p.ember)continue;const dx=p.vx*.015/scale,dy=p.vy*.015/scale;this.push(p.x/scale-dx/2,p.y/scale-dy/2,Math.max(.5,p.size/scale/2),Math.max(.5,Math.hypot(dx,dy)/2),fireEnvelope(p.age/p.life)*.82,p.age/p.life,0,Math.atan2(-dx,dy));}
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);this.batch(sx,sy,1,true);gl.disable(gl.BLEND);
  this.layer.dataset.gpuBlobs=String(blobs);this.layer.dataset.gpuEmbers=String(this.n/8);
 }
 reset(){super.reset();this.clock=0;const gl=this.gl;if(!this.sharedContext){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}this.layer.dataset.gpuBlobs='0';this.layer.dataset.gpuEmbers='0';}
}
