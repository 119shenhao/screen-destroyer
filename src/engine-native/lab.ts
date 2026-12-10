import {makeScar,makeDrop,acidLevel,acidJetProfile,acidSplashPose,acidRunoffFade,ACID_POOL_LIFE,ACID_SPLASH_COUNT,ACID_DROPLETS} from '../acid-effects.ts';
import {frostTexture,frostLevel,FROST_RADIUS,FROST_VARIANTS} from '../freeze-effects.ts';
import {ExtraState,DAMAGE_TILE} from '../extra-weapons.ts';
import {NativeRenderer,unionDamage,type Sprite,type UV} from './renderer.ts';
const W=390,H=844,canvas=document.querySelector<HTMLCanvasElement>('#native')!,status=document.querySelector<HTMLElement>('#stats')!;
const renderer=new NativeRenderer(canvas,W,H),state=new ExtraState();
const assets=new Map<string,HTMLCanvasElement>(),uvs=new Map<string,UV>();
function add(key:string,img:HTMLCanvasElement){assets.set(key,img);uvs.set(key,renderer.atlas.add(key,img));}
for(let v=0;v<6;v++)for(let l=1;l<=8;l++)add('acid:'+v+':'+l,makeScar(v,l));
for(let v=0;v<FROST_VARIANTS;v++)for(const crystal of [false,true])add('frost:'+v+':'+Number(crystal),frostTexture(v,crystal));
add('drop',makeDrop());
type Stamp=Sprite&{key:string};
function stamp(key:string,x:number,y:number,w:number,h:number,alpha=1,angle=0):Stamp{return {key,x,y,w,h,alpha,angle,uv:uvs.get(key)!};}
function surface():Stamp[]{
 const cells=[...state.cells.values()].sort((a,b)=>a.y-b.y||a.x-b.x),out:Stamp[]=[];
 for(const c of cells){const l=acidLevel(c.acid);if(l){const r=13+l*.75;out.push(stamp('acid:'+Math.floor(c.seed*7)%6+':'+l,c.x,c.y,2*r,2*r));}}
 for(const c of cells){const l=frostLevel(c.ice);if(l)out.push(stamp('frost:'+Math.floor(c.seed*7)%FROST_VARIANTS+':0',c.x,c.y,FROST_RADIUS*2,FROST_RADIUS*2,.79*Math.pow(l/8,1.65)));}
 for(const c of cells){const l=frostLevel(c.ice);if(l>=3)out.push(stamp('frost:'+Math.floor(c.seed*7)%FROST_VARIANTS+':1',c.x,c.y,FROST_RADIUS*2,FROST_RADIUS*2,.85*Math.pow((l-2)/6,1.35)));}
 return out;
}
function liquid(now:number):Stamp[]{
 const out:Stamp[]=[];
 // Live prototype: reuse real runoff positions and splash trajectories. The
 // complete production liquid ribbon, weapon model and damage cores are not ported.
 if(state.held&&state.mode==='acid'){
  const a=state.aim,b={x:a.x>195?66:324,y:H-87},dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);
  for(let i=0;i<ACID_DROPLETS;i++){const u=(i/ACID_DROPLETS+now*.8)%1,p=acidJetProfile(u,now),r=2+2*u;
   const y=p.offset;out.push(stamp('drop',b.x+Math.cos(angle)*u*d-Math.sin(angle)*y,b.y+Math.sin(angle)*u*d+Math.cos(angle)*y,2*r,4*r,.52+.42*u,angle-Math.PI/2));}
 }
 for(const p of state.pools){const age=Math.max(0,now-(p.born??p.expires-ACID_POOL_LIFE)),seed=p.seed??0;
  out.push(stamp('drop',p.x,p.y,11,18,acidRunoffFade(p.life)));
  if(age<.42)for(let i=0;i<ACID_SPLASH_COUNT;i++){const q=acidSplashPose(i,age,seed);if(q.alpha>0)out.push(stamp('drop',p.x+q.x,p.y+q.y,q.size*1.3,q.size*2,q.alpha,Math.atan2(q.vy,q.vx)-Math.PI/2));}
 }
 return out;
}
let mode:'acid'|'freeze'='acid',last=0,revision=-1,active=true,raf=0;
function frame(ms:number){if(!active)return;const now=ms/1000,dt=last?Math.min(.05,now-last):0;last=now;
 state.step(now,dt,W,H,()=>{});renderer.beginFrame();
 if(state.full||revision!==state.revision){const dirty=state.takeDirty(),full=state.full;state.full=false;revision=state.revision;const region=unionDamage(dirty,DAMAGE_TILE,W,H);if(full||region)renderer.updateDamage(surface(),full?undefined:region);}
 renderer.present(liquid(now),now);status.textContent='Native prototype | atlas '+renderer.atlas.count+' | cells '+state.cells.size+' | draws '+renderer.stats.draws+' | upload '+renderer.stats.uploads+' bytes';raf=requestAnimationFrame(frame);
}
function point(e:PointerEvent){const b=canvas.getBoundingClientRect();return {x:(e.clientX-b.left)*W/b.width,y:(e.clientY-b.top)*H/b.height};}
canvas.addEventListener('pointerdown',e=>{const p=point(e);canvas.setPointerCapture(e.pointerId);state.start(mode,p.x,p.y,performance.now()/1000,W,H,()=>{});});
canvas.addEventListener('pointermove',e=>{if(state.held){const p=point(e);state.move(p.x,p.y);}});
for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)canvas.addEventListener(name,()=>state.stop());
document.querySelector('#acid')!.addEventListener('click',()=>{state.stop();mode='acid';});
document.querySelector('#freeze')!.addEventListener('click',()=>{state.stop();mode='freeze';});
document.querySelector('#reset')!.addEventListener('click',()=>state.reset());
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();active=false;cancelAnimationFrame(raf);status.textContent='Context lost: reload the lab';});
raf=requestAnimationFrame(frame);
// Identical-input benchmark (not a complete-game benchmark). No readback in
// the measured loop; sample rAF cadence and CPU submission independently.
async function benchmark(kind:'canvas'|'native',count:number,frames:number){
 active=false;cancelAnimationFrame(raf);state.stop();const scene:Stamp[]=[];
 for(let i=0;i<count;i++){const x=16+(i*73)%358,y=18+(i*131)%808;scene.push(stamp(i%2?'acid:'+(i%6)+':'+(1+i%8):'frost:'+(i%8)+':'+(i%3?0:1),x,y,34,34,.75));}
 const cv=document.querySelector<HTMLCanvasElement>('#baseline')!,c=cv.getContext('2d')!;cv.hidden=kind!=='canvas';canvas.hidden=kind==='canvas';
 const draw=()=>{if(kind==='native'){renderer.beginFrame();renderer.updateDamage(scene);renderer.present([],0);}else{c.clearRect(0,0,W,H);for(const p of scene){c.globalAlpha=p.alpha;c.drawImage(assets.get(p.key)!,p.x-p.w/2,p.y-p.h/2,p.w,p.h);}c.globalAlpha=1;}};
 const wait=()=>new Promise<number>(r=>requestAnimationFrame(r));
 for(let i=0;i<10;i++){await wait();draw();}
 let prev=await wait();const elapsed:number[]=[],cpu:number[]=[];
 for(let i=0;i<frames;i++){const now=await wait();elapsed.push(now-prev);prev=now;const t=performance.now();draw();cpu.push(performance.now()-t);}
 const p95=(a:number[])=>{const s=[...a].sort((a,b)=>a-b);return s[Math.floor((s.length-1)*.95)]??0;};
 return {kind,count,frames,frameP95:p95(elapsed),cpuP95:p95(cpu),draws:kind==='native'?renderer.stats.draws:count,uploads:kind==='native'?renderer.stats.uploads:null};
}
function verify(){active=false;cancelAnimationFrame(raf);renderer.beginFrame();
 const sprite=stamp('acid:1:8',100,100,40,40);renderer.updateDamage([sprite]);renderer.present([],0);
 const gl=renderer.gl,p=new Uint8Array(4);gl.readPixels(100,H-1-100,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);const before=[...p];
 renderer.updateDamage([sprite],{x:200,y:200,w:20,h:20});renderer.present([],0);gl.readPixels(100,H-1-100,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);const after=[...p];
 renderer.updateDamage([]);renderer.present([],0);gl.readPixels(100,H-1-100,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);
 return {before,after,cleared:[...p],error:gl.getError(),atlas:renderer.atlas.count};
}
Object.assign(window,{nativeEngineLab:{benchmark,verify}});
