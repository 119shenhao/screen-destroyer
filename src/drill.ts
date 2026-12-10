import {bakeArt,type ModelPose} from './engine-native/models.ts';
import type {EffectStamp} from './engine-native/effect-sprites.ts';
import {nativeScene} from './engine-native/scene.ts';
import {renderRatio,renderSize} from './resolution.ts';
import {glassFleck,glassAlpha,paintGlassFleck} from './glass-spray.ts';
import {FireSimulation,type FireSource} from './fire-particles.ts';
import {collectFire} from './engine-native/combustion.ts';
import {drillGlassBurst,drillFireVolume} from './drill-audio.ts';
// Virtual screen drill, independent of hammer and SMG damage.
const TAU=Math.PI*2,clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export const DRILL_SMOKE_DEPTH=1.5,DRILL_FIRE_DEPTH=2.65;
export function drillHeat(depth:number){return depth>=DRILL_FIRE_DEPTH?'fire':depth>=DRILL_SMOKE_DEPTH?'smoke':'none';}
export function drillShake(t:number,spin:number,material:number){const k=clamp(spin,0,1)*(material===4?1.35:material===5?.65:1);return {x:(Math.sin(t*TAU*33)*1.8+Math.sin(t*TAU*19)*.8)*k,y:(Math.cos(t*TAU*37)*2.2+Math.sin(t*TAU*23)*.7)*k,scale:1+.019*k};}
export type Bore={x:number;y:number;depth:number;seed:number;level:number};
export function drillStage(depth:number){return depth>=1.5?4:depth>=.8?3:depth>=.3?2:depth>0?1:0;}
export class DrillDamage{
 holes:Bore[]=[];revision=0;stage=0;private dirty=new Set<Bore>();
 contact(x:number,y:number,w:number,h:number,dt:number,material=0){
  if(material>=4)return;
  x=clamp(x,0,1);y=clamp(y,0,1);if(dt<=0||!w||!h)return;
  const radius=10*w/390;
  let hole:Bore|undefined,best=radius;
  for(const a of this.holes){const dist=Math.hypot((a.x-x)*w,(a.y-y)*h);if(dist<best){best=dist;hole=a;}}
  if(!hole){if(this.holes.length>=1200)return;hole={x,y,depth:0,seed:Math.random(),level:0};this.holes.push(hole);}
  const before=hole.level;hole.depth=Math.max(hole.depth,material>=3?1.5:material>=2?.8:0);hole.depth=Math.min(3.1,hole.depth+Math.min(.12,dt));hole.level=Math.floor(hole.depth*20)+1;
  this.stage=Math.max(this.stage,drillStage(hole.depth));
  if(before!==hole.level){this.dirty.add(hole);this.revision++;}
  return hole;
 }
 takeDirty(){const a=[...this.dirty];this.dirty.clear();return a;}
 reset(){this.holes=[];this.dirty.clear();this.stage=0;this.revision++;}
}
function rng(seed:number){let n=(seed*4294967295)>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function paintBore(c:CanvasRenderingContext2D,b:Bore,H:number){
 const r=rng(b.seed),depth=b.depth,stage=drillStage(depth),radius=3+Math.min(1.7,depth)*7,x=b.x*390,y=b.y*H;
 c.save();c.translate(x,y);c.lineJoin='round';c.lineCap='round';
 const frost=c.createRadialGradient(0,0,0,0,0,radius*2.1);frost.addColorStop(0,'rgba(237,249,255,.72)');frost.addColorStop(1,'rgba(240,250,255,0)');c.fillStyle=frost;c.fillRect(-radius*2.1,-radius*2.1,radius*4.2,radius*4.2);
 const count=stage===1?6:stage===2?13:19;
 for(let j=0;j<count;j++){const a=j*TAU/count+r()*.38,len=(radius+8+r()*19)*Math.min(1,.5+depth),mid=a+(r()-.5)*.25;
  const path=()=>{c.beginPath();c.moveTo(Math.cos(a)*radius*.65,Math.sin(a)*radius*.65);c.lineTo(Math.cos(mid)*len*.55,Math.sin(mid)*len*.55);c.lineTo(Math.cos(a)*len,Math.sin(a)*len);};
  c.save();c.translate(.65,.78);path();c.strokeStyle='rgba(13,19,28,.35)';c.lineWidth=1.6;c.stroke();c.restore();path();c.strokeStyle='rgba(242,249,255,.87)';c.lineWidth=.55+r()*.4;c.stroke();
 }
 for(let j=0;j<22;j++){const a=r()*TAU,R=radius*(.55+r()*.95);c.fillStyle='rgba(241,252,255,.65)';c.fillRect(Math.cos(a)*R,Math.sin(a)*R,.5+r()*1.4,.6+r());}
 const shape=(factor:number)=>{const rr=rng(b.seed+0.123);c.beginPath();for(let j=0;j<22;j++){const a=j*TAU/22,R=radius*factor*(.86+rr()*.25),px=Math.cos(a)*R,py=Math.sin(a)*R;if(j)c.lineTo(px,py);else c.moveTo(px,py);}c.closePath();};
 if(stage>=3){
  shape(1.18);const rim=c.createLinearGradient(-radius,-radius,radius,radius);rim.addColorStop(0,'#6ae2ef');rim.addColorStop(.35,'#af67cf');rim.addColorStop(.7,'#e6ad6d');rim.addColorStop(1,'#537ff2');c.fillStyle=rim;c.fill();
  shape(1);c.fillStyle='#080b10';c.fill();c.strokeStyle='#33383e';c.lineWidth=1;c.stroke();
  if(stage===4){c.save();shape(.74);c.clip();c.fillStyle='#294b37';c.fillRect(-radius,-radius,2*radius,2*radius);
   c.strokeStyle='#b7a569';c.lineWidth=.8;for(let j=0;j<6;j++){const yy=(j-2.5)*radius*.28;c.beginPath();c.moveTo(-radius,yy);c.lineTo(-radius*.28,yy);c.lineTo(radius*.12,yy+radius*.25);c.lineTo(radius,yy+radius*.25);c.stroke();}
   c.fillStyle='#151c23';c.fillRect(-radius*.32,-radius*.34,radius*.66,radius*.68);c.strokeStyle='#939c95';c.lineWidth=.65;c.strokeRect(-radius*.32,-radius*.34,radius*.66,radius*.68);
   // The exposed board is progressively consumed, leaving a charred, dark center.
   const burn=clamp((depth-DRILL_SMOKE_DEPTH)/(DRILL_FIRE_DEPTH-DRILL_SMOKE_DEPTH),0,1);
   if(burn>0){shape(.72*burn);const char=c.createRadialGradient(0,0,0,0,0,radius*.72*burn);char.addColorStop(0,'#080a0c');char.addColorStop(.75,'#151515');char.addColorStop(1,'#63432b');c.fillStyle=char;c.fill();}
   c.restore();}
 }else{shape(.65);c.fillStyle=stage===1?'rgba(238,250,255,.52)':'rgba(184,207,220,.8)';c.fill();c.strokeStyle='#f3fbff';c.lineWidth=.75;c.stroke();}
 c.restore();
}
type HotSpot={b:Bore;smokeUntil:number;fireUntil:number;nextSmoke:number};
type Smoke={x:number;y:number;vx:number;vy:number;age:number;life:number;size:number;dark:boolean};
type Dust={x:number;y:number;vx:number;vy:number;age:number;life:number;size:number;color:string;spark:boolean;glass?:boolean;ox?:number;oy?:number;angle?:number;spin?:number};
export function createDrill(game:HTMLElement,nav:HTMLElement){
 const state=new DrillDamage(),damage=document.createElement('canvas'),tool=document.createElement('canvas');
 damage.id='drill-damage';tool.id='drill-overlay';for(const e of [damage,tool]){e.style.pointerEvents='none';e.setAttribute('aria-hidden','true');}
 const faults=game.querySelector('#display-faults');if(faults)faults.before(damage);else game.append(damage);game.append(tool);tool.style.zIndex='1';
 const c=damage.getContext('2d'),g=tool.getContext('2d'),button=nav.querySelector<HTMLButtonElement>('#drill')!;
 let active=false,held=false,x=.5,y=.35,side:'left'|'right'='right',lastX=.5,lastY=.35,previous=0,spin=0,phase=0,material=0,particles:Dust[]=[],revision=-1,drawnCount=0;
 let glassBurst=false,nextGlass=0,fireVolume=0;
 const hot=new Map<Bore,HotSpot>();let smoke:Smoke[]=[];const fire=new FireSimulation();
 // One reusable soft smoke sprite per shade, rather than per-particle blur.
 const smokeSprite=(dark:boolean)=>{const cv=document.createElement('canvas');cv.width=cv.height=64;const ctx=cv.getContext('2d');if(ctx){const z=ctx.createRadialGradient(32,32,3,32,32,32);z.addColorStop(0,dark?'rgba(44,45,49,.8)':'rgba(130,135,139,.70)');z.addColorStop(.48,dark?'rgba(65,66,70,.48)':'rgba(156,159,160,.40)');z.addColorStop(1,'rgba(100,105,110,0)');ctx.fillStyle=z;ctx.fillRect(0,0,64,64);}return cv;};
 const sprites=[smokeSprite(false),smokeSprite(true)];
 function heat(b:Bore,t:number){
  const kind=drillHeat(b.depth);if(kind==='none')return;
  let h=hot.get(b);if(!h){h={b,smokeUntil:0,fireUntil:0,nextSmoke:t};hot.set(b,h);}
  h.smokeUntil=t+(kind==='fire'?5.3:2.5);if(kind==='fire')h.fireUntil=t+3.6;
 }
 function aim(nx:number,ny:number){x=nx;y=ny;side=x>.5?'left':'right';}
 function setActive(on:boolean){active=on;button.setAttribute('aria-pressed',String(on));if(!on){held=false;spin=0;}else{side='right';x=.5;y=.35;}}
 function start(nx:number,ny:number,t:number){aim(nx,ny);held=true;lastX=x;lastY=y;previous=t;material=0;nextGlass=t;glassBurst=false;}
 function stop(){held=false;}
 function step(t:number,hitBug:(x:number,y:number)=>boolean,materialAt:(x:number,y:number)=>number=()=>0){
  glassBurst=false;
  const dt=previous?clamp(t-previous,0,.05):0;previous=t;
  spin=clamp(spin+dt*(held?6:-5),0,1);phase=(phase+dt*spin*TAU*28)%TAU;
  if(!held||!active)return;
  const w=game.clientWidth,h=game.clientHeight,dist=Math.hypot((x-lastX)*w,(y-lastY)*h),steps=Math.min(30,Math.max(1,Math.ceil(dist/(8*w/390))));
  if(!hitBug(x*w,y*h)){
   material=0;
   for(let j=1;j<=steps;j++){const f=j/steps,nx=lastX+(x-lastX)*f,ny=lastY+(y-lastY)*f,b=state.contact(nx,ny,w,h,dt/steps,materialAt(nx,ny));if(b){material=drillStage(b.depth);heat(b,t);}else if(j===steps)material=0;}
  }else material=5;
  lastX=x;lastY=y;
  const emitted=dt>0&&material>0?Math.min(5,Math.ceil(dt*110)):0;
  if(drillGlassBurst(material,emitted,t,nextGlass)){glassBurst=true;nextGlass=t+.065+Math.random()*.045;}
  const glass=material===1||material===2,spread=Math.random()*TAU,s=Math.min(w/390,h/350);
  for(let j=0;j<emitted;j++){
   if(glass){particles.push({x:x*w,y:y*h,ox:x*w,oy:y*h,age:0,color:'#eefaff',spark:false,glass:true,...glassFleck('drill',s,j,emitted,spread)});continue;}
   const a=Math.random()*TAU,v=24+Math.random()*115,spark=material===4&&Math.random()<.12;particles.push({x:x*w,y:y*h,vx:Math.cos(a)*v,vy:Math.sin(a)*v,age:0,life:.15+Math.random()*.35,size:spark?1.8:.7+Math.random()*2,color:spark?'#ffdf83':material===4?['#618b59','#adb4a7','#b7a26b'][j%3]:material===5?'#b99965':'#eefaff',spark});
  }
  if(particles.length>180)particles.splice(0,particles.length-180);
 }
 const host=nativeScene(game.querySelector<HTMLCanvasElement>('#screen')!);
 function draw(t:number){host.clearModels('drill');
  const w=game.clientWidth,h=game.clientHeight,ratio=renderRatio(w,h,'motion');if(!w||!h)return;
  const pw=Math.round(w*ratio),ph=Math.round(h*ratio),detail=renderSize(w,h,'model'),resized=damage.width!==detail.width||damage.height!==detail.height,scale=detail.width/390,H=detail.height/scale;
  if(resized){damage.width=detail.width;damage.height=detail.height;}
  if(c&&(resized||revision!==state.revision)){
   c.setTransform(scale,0,0,scale,0,0);const dirty=state.takeDirty();
   if(resized||state.holes.length<drawnCount||!state.holes.length){c.clearRect(0,0,390,H);for(const b of state.holes)paintBore(c,b,H);}
   else for(const b of dirty){const X=b.x*390,Y=b.y*H,R=55;c.save();c.beginPath();c.rect(X-R,Y-R,R*2,R*2);c.clip();c.clearRect(X-R,Y-R,R*2,R*2);for(const a of state.holes)if(Math.abs(a.x*390-X)<R+55&&Math.abs(a.y*H-Y)<R+55)paintBore(c,a,H);c.restore();}
   revision=state.revision;drawnCount=state.holes.length;
  }
  damage.dataset.holes=String(state.holes.length);damage.dataset.stage=String(state.stage);damage.dataset.depth=String(Math.max(0,...state.holes.map(b=>b.depth)));
  if(!g)return;if(tool.width!==pw||tool.height!==ph){tool.width=pw;tool.height=ph;}
  g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
  const fireDt=previousDraw?clamp(t-previousDraw,0,.12):0,dt=Math.min(.05,fireDt);previousDraw=t;
  let farGlass=0;particles=particles.filter(p=>p.age<p.life);const gpu:EffectStamp[]=[],u=390/w;for(const p of particles){p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=220*dt;
   if(host.nativeObjects){const alpha=p.glass?glassAlpha(p.age,p.life):Math.max(0,1-p.age/p.life);if(p.glass&&alpha>.4&&Math.hypot(p.x-p.ox!,p.y-p.oy!)>45*Math.min(w/390,h/350)&&p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h)farGlass++;const color=p.glass?0xffffff:parseInt(p.color.slice(1),16),tint:[number,number,number]=[(color>>16&255)/255,(color>>8&255)/255,(color&255)/255];gpu.push({kind:p.glass?'glass':'white',x:(p.x+(p.glass?0:p.size*(p.spark?1:.5)))*u,y:(p.y+(p.glass?0:p.size*.5))*u,w:p.size*u*(p.glass?2.5:p.spark?2:1),h:p.size*u*(p.glass?2.5:1),alpha,angle:p.glass?(p.angle??0)+(p.spin??0)*p.age:0,tint});continue;}
   if(p.glass){g.globalAlpha=glassAlpha(p.age,p.life);if(g.globalAlpha>.4&&Math.hypot(p.x-p.ox!,p.y-p.oy!)>45*Math.min(w/390,h/350)&&p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h)farGlass++;g.save();g.translate(p.x,p.y);g.rotate((p.angle??0)+(p.spin??0)*p.age);paintGlassFleck(g,p.size);g.restore();}
   else{g.globalAlpha=Math.max(0,1-p.age/p.life);g.fillStyle=p.color;g.fillRect(p.x,p.y,p.spark?p.size*2:p.size,p.size);}
  }g.globalAlpha=1;tool.dataset.farGlass=String(farGlass);
  // Smoke is anchored to the drilled hole, not to the moving drill.
  let fires=0,smokers=0;const sources:FireSource[]=[];const fxScale=Math.min(w/390,h/350);
  for(const [b,hp] of hot){
   if(t>=hp.smokeUntil&&t>=hp.fireUntil){hot.delete(b);continue;}
   const burning=t<hp.fireUntil,X=b.x*w,Y=b.y*h;
   if(t<hp.smokeUntil){smokers++;
    if(t>=hp.nextSmoke){hp.nextSmoke=t+(burning?.065:.095);smoke.push({x:X+(Math.random()-.5)*8*fxScale,y:Y-4*fxScale,vx:(Math.random()-.5)*17*fxScale,vy:-(24+Math.random()*23)*fxScale,age:0,life:1.2+Math.random()*.9,size:(10+Math.random()*12)*fxScale,dark:burning});}
   }
   if(burning){
    fires++;
    // Time-based emission and irregular turbulence; each particle cools as it rises.
    sources.push({id:b,x:X,y:Y-2*fxScale,scale:fxScale,rate:160,fade:clamp((hp.fireUntil-t)/.7,0,1)});
   }
  }
  if(smoke.length>100)smoke.splice(0,smoke.length-100);
  smoke=smoke.filter(p=>p.age<p.life);for(const p of smoke){p.age+=dt;p.x+=p.vx*dt+Math.sin(p.age*4+p.size)*dt*5*fxScale;p.y+=p.vy*dt;const age=clamp(p.age/p.life,0,1),size=p.size*(1+age*2.6);const alpha=Math.min(1,age*9)*(1-age)*(p.dark?.60:.54);if(host.nativeObjects)gpu.push({kind:p.dark?'drill-dark':'drill-smoke',x:p.x*u,y:p.y*u,w:size*u,h:size*u,alpha,angle:0});else{g.globalAlpha=alpha;g.drawImage(sprites[p.dark?1:0],p.x-size*.5,p.y-size*.5,size,size);}}g.globalAlpha=1;
  host.setForeground('drill',gpu);fire.step(sources,fireDt);collectFire(game,'drill',fire.particles);
  fireVolume=drillFireVolume(fires,fire.particles.length);
  tool.dataset.fireParticles=String(fire.particles.length);
  tool.dataset.smoke=String(smokers);tool.dataset.flames=String(fires);tool.dataset.smokeParticles=String(smoke.length);
  if(active){
   const s=Math.min(w/390,h/350),bx=side==='right'?w-42*s:42*s,by=h-14*s;
   const tx=held?x*w:w*.52,ty=held?y*h:h*.74,a=Math.atan2(ty-by,tx-bx);
   // Local +x points from tip back to the motor; the grip is mirrored downward.
   const angle=a+Math.PI,mirror=side==='right'?1:-1;
   const tipX=held?tx:bx+Math.cos(a)*145*s,tipY=held?ty:by+Math.sin(a)*145*s;
   g.save();g.translate(tipX,tipY);g.rotate(angle);g.scale(s,s*mirror);
   const tools=(g:CanvasRenderingContext2D)=>{
   const grad=(x1:number,y1:number,x2:number,y2:number,colors:string[])=>{const z=g.createLinearGradient(x1,y1,x2,y2);colors.forEach((v,j)=>z.addColorStop(j/(colors.length-1),v));return z;};
   const poly=(pts:number[][],fill:string|CanvasGradient)=>{g.beginPath();pts.forEach(([px,py],j)=>j?g.lineTo(px,py):g.moveTo(px,py));g.closePath();g.fillStyle=fill;g.fill();g.strokeStyle='#252b30';g.lineWidth=1;g.stroke();};
return {grad,poly};};
   const bitArt=(g:CanvasRenderingContext2D)=>{const {grad,poly}=tools(g);   poly([[0,0],[5,-3],[44,-3],[44,3],[5,3]],grad(0,-3,0,3,['#53616b','#f3f8fc','#71818b']));
};
   const bodyArt=(g:CanvasRenderingContext2D)=>{const {grad,poly}=tools(g);   poly([[43,-8],[59,-10],[65,-7],[65,7],[59,10],[43,8]],grad(43,-10,43,10,['#3b444c','#a8b2b8','#303b42']));
   poly([[64,-13],[86,-17],[127,-16],[138,-8],[138,11],[127,17],[77,15],[64,9]],grad(64,-17,64,17,['#ffe389','#d3a62e','#86621b']));
   poly([[108,11],[125,11],[134,47],[114,49],[102,32]],grad(108,12,134,45,['#353d43','#11181f','#4a535b']));
   poly([[108,44],[139,44],[144,57],[105,57]],grad(105,44,144,57,['#cfab39','#72571c','#30383e']));
   g.fillStyle='#26313a';for(let j=0;j<5;j++)g.fillRect(113+j*4,-9,2,14);g.fillStyle='#56616a';g.fillRect(72,-7,8,14);};
   const jx=held?Math.sin(t*TAU*43)*.8*spin:0,jy=held?Math.cos(t*TAU*37)*.9*spin:0;
   if(host.nativeObjects){const u=390/w,C=Math.cos(angle),S=Math.sin(angle),bit=host.modelAtlas.asset('drill-bit',()=>bakeArt(48,12,2,6,bitArt)),body=host.modelAtlas.asset('drill-motor',()=>bakeArt(110,82,-40,21,bodyArt));host.setModels('drill',[{asset:bit,x:tipX*u,y:tipY*u,left:-2,top:-6,w:48,h:12,angle,sx:s*u,sy:s*mirror*u},{asset:body,x:(tipX+C*jx*s-S*jy*s*mirror)*u,y:(tipY+S*jx*s+C*jy*s*mirror)*u,left:40,top:-21,w:110,h:82,angle,sx:s*u,sy:s*mirror*u}]);}else bitArt(g);
   g.save();g.beginPath();g.rect(4,-3,40,6);g.clip();g.strokeStyle='#34404a';g.lineWidth=2;for(let j=-1;j<10;j++){const z=j*6+(phase/TAU)*6;g.beginPath();g.moveTo(z,-4);g.lineTo(z+5,4);g.stroke();}g.restore();
   if(!host.nativeObjects){g.save();g.translate(jx,jy);bodyArt(g);g.restore();}g.restore();
  }
  tool.dataset.active=String(active);tool.dataset.running=String(held);tool.dataset.spin=spin.toFixed(3);tool.dataset.material=String(material);tool.dataset.side=side;
 }
 let previousDraw=0;
 function reset(){state.reset();held=false;spin=0;material=0;particles=[];smoke=[];fire.reset();hot.clear();previous=0;glassBurst=false;nextGlass=0;fireVolume=0;}
 function burnSources(t:number){const w=game.clientWidth,h=game.clientHeight,s=Math.min(w/390,h/350),out:{x:number;y:number;radius:number;strength:number}[]=[];for(const [b,hp] of hot)if(hp.fireUntil>t)out.push({x:b.x*w,y:b.y*h,radius:19*s,strength:clamp((hp.fireUntil-t)/.7,0,1)});return out;}
 return {state,button,setActive,start,stop,aim,step,draw,reset,burnSources,get active(){return active;},get held(){return held;},get material(){return material;},get glassBurst(){return glassBurst;},get fireVolume(){return fireVolume;},get spin(){return spin;},get animating(){return held||spin>.001||particles.length>0||hot.size>0||smoke.length>0||fire.particles.length>0;}};
}
