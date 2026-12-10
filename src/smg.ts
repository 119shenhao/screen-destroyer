import {bakeArt,type ModelPose} from './engine-native/models.ts';
import type {EffectStamp} from './engine-native/effect-sprites.ts';
import {nativeScene} from './engine-native/scene.ts';
import {paintMuzzleFlash} from './muzzle-flash.ts';
import {paintBulletHole,type BulletHole} from './bullet-hole.ts';
import {renderRatio,renderSize} from './resolution.ts';
import {glassFleck,glassAlpha,paintGlassFleck} from './glass-spray.ts';
// Fictional arcade screen weapon. All positions refer to the virtual screen, not the real world.
const TAU=Math.PI*2;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const rand=(a:number,b:number)=>a+Math.random()*(b-a);
type Hole=BulletHole;
export const SHOT_INTERVAL=.075;
// A brief neutral-white flash on each shot, independent of the target material.
export function crosshairFlashAlpha(age:number){return age<0||age>=.058?0:age<.023?1:1-(age-.023)/.035;}
type Fleck={x:number;y:number;vx:number;vy:number;size:number;angle:number;spin:number;born:number;life:number;kind:'glass'|'case'|'smoke'};
export class ShotDamage{
 holes:Hole[]=[];shots=0;revision=0;stage=0;
 private id=1000000;
 impact(x:number,y:number,_w:number,_h:number,glass=true,depth?:number){
  x=clamp(x,0,1);y=clamp(y,0,1);
  // Each arcade hit leaves its own persistent mark, including overlapping marks.
  const hit={id:this.id++,x,y,seed:Math.random()};
  if(glass)this.holes.push(hit);this.shots++;this.revision++;this.stage=Math.max(this.stage,depth??Math.min(2,this.shots));return hit;
 }
 reset(){this.holes=[];this.shots=0;this.stage=0;this.revision++;this.id=1000000;}
}
function seeded(seed:number){let n=(seed*4294967295)>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
// Separate brittle glass transient, pre-mixed with the shot at load time.
// Multiple bright snaps and ringing fragments follow the initial discharge.
export function glassImpactSamples(rate:number,random:()=>number=Math.random){
 const out=new Float32Array(Math.ceil(rate*.22));
 const cracks=Array.from({length:7},(_,i)=>({at:.009+i*.009+random()*.009,f:1900+random()*2900,g:.24+random()*.28}));
 let low=0,prev=0;
 for(let j=0;j<out.length;j++){
  const t=j/rate,n=random()*2-1;low+=(n-low)*.22;
  const high=n-low,edge=n-prev;prev=n;let v=0;
  for(const p of cracks){const age=t-p.at;if(age<0)continue;
   const env=Math.min(1,age/.0012)*Math.exp(-age*82);
   v+=p.g*env*(high*.8+edge*.22+Math.sin(TAU*p.f*age)*.55+Math.sin(TAU*p.f*1.37*age)*.19);
  }
  out[j]=Math.tanh(v*1.25)*Math.min(1,(out.length-1-j)/(rate*.012));
 }
 return out;
}
export function shotSamples(rate:number,random:()=>number=Math.random,glass=true){
 // Original synthesized game audio: broad punch, short crack, rapidly damped body.
 // The reference's primary transient is low-mid dominant, with a separate brighter tail.
 const out=new Float32Array(Math.ceil(rate*.29));
 const tone=94+random()*24,bodyDecay=19+random()*4,ring=1800+random()*210;
 let low=0,mid=0,previous=0,slow=0;
 const lp=(hz:number)=>1-Math.exp(-TAU*hz/rate);
 const a=lp(170),b=lp(2100),c=lp(390);
 for(let j=0;j<out.length;j++){
  const t=j/rate,n=random()*2-1;low+=(n-low)*a;mid+=(n-mid)*b;slow+=(n-slow)*c;
  const edge=n-previous;previous=n;
  const attack=Math.min(1,t/.0015);
  const punch=(low*1.85+slow*.65+Math.sin(TAU*(tone*t-40*t*t))*.32)*Math.exp(-t*bodyDecay);
  const crack=((mid-low)*.87+edge*.21)*Math.exp(-t*48);
  const resonance=Math.sin(TAU*ring*t)*Math.exp(-t*35)*.14;
  const air=(mid-low)*Math.exp(-t*24)*.16;
  out[j]=Math.tanh((punch+crack+resonance+air)*1.3)*attack*Math.min(1,(out.length-1-j)/(rate*.022));
 }
 if(glass){
  const fragments=glassImpactSamples(rate,random);
  // Keep the discharge as the foreground sound; glass rings behind it.
  for(let j=0;j<out.length;j++){
   const v=j<fragments.length?fragments[j]:0;
   out[j]=Math.tanh(out[j]*1.08+v*.83);
  }
 }
 return out;
}
export function playShot(ctx:AudioContext,glass:boolean){
 const s=shotSamples(ctx.sampleRate,Math.random,glass),buffer=ctx.createBuffer(1,s.length,ctx.sampleRate);buffer.getChannelData(0).set(s);
 const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffer;gain.gain.value=.42;src.connect(gain).connect(ctx.destination);src.start();
}
// Screen-space pose for the fictional weapon graphic. Mirror its local vertical axis
// when pointing left so the grip and magazine always hang below the receiver.
export function smgPose(w:number,h:number,aimX:number,aimY:number,side:'left'|'right',age:number,entry=1){
 const s=Math.min(w/390,h/350),baseX=side==='left'?36*s:w-36*s;
 const baseY=h+(12+22*(1-clamp(entry,0,1)))*s;
 const dx=aimX*w-baseX,dy=aimY*h-baseY,a=Math.atan2(dy,dx);
 const recoil=Math.max(0,1-age/.10)*11*s;
 const x=baseX-Math.cos(a)*recoil,y=baseY-Math.sin(a)*recoil;
 return {s,a,x,y,mx:x+Math.cos(a)*154*s,my:y+Math.sin(a)*154*s,mirror:side==='right'?-1:1,side};
}
export function createSMG(game:HTMLElement,nav:HTMLElement){
 const state=new ShotDamage();
 const damage=document.createElement('canvas'),weapon=document.createElement('canvas');damage.id='shot-damage';weapon.id='smg-overlay';
 for(const layer of [damage,weapon]){layer.style.pointerEvents='none';layer.setAttribute('aria-hidden','true');}
 const faults=game.querySelector('#display-faults');if(faults)faults.before(damage);else game.append(damage);
 game.append(weapon);weapon.style.zIndex='1';
 const c=damage.getContext('2d'),g=weapon.getContext('2d');
 const button=nav.querySelector<HTMLButtonElement>('#smg')!;
 let active=false,last=-10,aimX=.5,aimY=.35,flashSeed=.5,particles:Fleck[]=[],revision=-1,painted=0,shotCount=0,impactX=.5,impactY=.35,impactFlash=false;
 let side:'left'|'right'='right',sideChanged=-10;
 function setActive(on:boolean){if(on&&!active){aimX=.5;aimY=.35;side='right';sideChanged=-10;last=-10;}active=on;button.setAttribute('aria-pressed',String(on));if(!on){last=-10;particles=particles.filter(p=>p.kind==='glass');}}
 function aim(x:number,y:number){
  aimX=x;aimY=y;
  const next=x>.5?'left':x<.5?'right':side;
  if(next!==side){side=next;sideChanged=performance.now()/1000;}
 }
 function pose(w:number,h:number,t:number){
  const u=clamp((t-sideChanged)/.13,0,1),entry=1-(1-u)**3;
  return smgPose(w,h,aimX,aimY,side,t-last,entry);
 }
 function fire(x:number,y:number,w:number,h:number,t:number,screenHit:boolean){
  aim(x,y);last=t;flashSeed=Math.random();shotCount++;impactX=x;impactY=y;impactFlash=screenHit;
  const P=pose(w,h,t),s=P.s;
  if(screenHit){
   const phase=rand(0,TAU);for(let n=0;n<8;n++)particles.push({x:x*w,y:y*h,born:t,kind:'glass',...glassFleck('smg',s,n,8,phase)});
  }
  particles.push({x:P.x+Math.cos(P.a)*72*s,y:P.y+Math.sin(P.a)*72*s,vx:(P.side==='left'?-1:1)*rand(75,145)*s,vy:rand(-150,-70)*s,size:5*s,angle:rand(0,TAU),spin:rand(9,18),born:t,life:.65,kind:'case'});
  particles.push({x:P.mx,y:P.my,vx:Math.cos(P.a)*25*s,vy:-35*s,size:8*s,angle:0,spin:0,born:t,life:.44,kind:'smoke'});
  if(particles.length>230)particles.splice(0,particles.length-230);
  weapon.dataset.shots=String(shotCount);
 }
 function paintHoles(w:number,h:number,clear:boolean){
  if(!c)return;
  const s=w/390,H=h/s;c.setTransform(s,0,0,s,0,0);
  if(clear||painted>state.holes.length){c.clearRect(0,0,390,H);painted=0;}
  for(let k=painted;k<state.holes.length;k++)paintBulletHole(c,state.holes[k],H);
  painted=state.holes.length;
  damage.dataset.holes=String(state.holes.length);damage.dataset.shots=String(state.shots);damage.dataset.stage=String(state.stage);
 }
 function paintCrosshair(ctx:CanvasRenderingContext2D,w:number,h:number,t:number){
  const age=t-last,show=active&&age>=0&&age<.16;
  weapon.dataset.crosshair=String(show);
  const flash=show?crosshairFlashAlpha(age):0;
  weapon.dataset.crosshairFlash=flash.toFixed(3);
  if(!show)return;
  const s=Math.min(w/390,h/350),x=aimX*w,y=aimY*h;
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.globalAlpha=age<.10?1:clamp((.16-age)/.06,0,1);
  if(impactFlash&&age<.042){
   const f=1-age/.042;ctx.save();ctx.translate((impactX-aimX)*w/s,(impactY-aimY)*h/s);ctx.globalAlpha*=f;
   const glow=ctx.createRadialGradient(0,0,0,0,0,16);glow.addColorStop(0,'#fffef2');glow.addColorStop(.34,'rgba(255,244,180,.98)');glow.addColorStop(.65,'rgba(255,157,47,.55)');glow.addColorStop(1,'rgba(255,160,40,0)');ctx.fillStyle=glow;ctx.fillRect(-16,-16,32,32);
   const rng=seeded(flashSeed);ctx.strokeStyle='#fff8cc';ctx.lineWidth=1;for(let n=0;n<7;n++){const a=rng()*TAU,l=9+rng()*8;ctx.beginPath();ctx.moveTo(Math.cos(a)*3,Math.sin(a)*3);ctx.lineTo(Math.cos(a)*l,Math.sin(a)*l);ctx.stroke();}ctx.restore();
  }
  // The white burst stays strictly inside the reticle; its red ring remains visible.
  if(flash>0){
   ctx.save();ctx.beginPath();ctx.arc(0,0,15.5,0,TAU);ctx.clip();
   ctx.globalAlpha*=flash;
   const white=ctx.createRadialGradient(0,0,0,0,0,15.5);
   white.addColorStop(0,'rgba(255,255,255,1)');
   white.addColorStop(.58,'rgba(255,255,255,.98)');
   white.addColorStop(.86,'rgba(255,255,255,.74)');
   white.addColorStop(1,'rgba(255,255,255,.08)');
   ctx.fillStyle=white;ctx.fillRect(-16,-16,32,32);ctx.restore();
  }
  ctx.lineCap='round';ctx.lineJoin='round';
  const path=()=>{ctx.beginPath();ctx.arc(0,0,18,0,TAU);for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){ctx.moveTo(Math.cos(a)*10.5,Math.sin(a)*10.5);ctx.lineTo(Math.cos(a)*26,Math.sin(a)*26);}};
  path();ctx.strokeStyle='#24131b';ctx.lineWidth=5.8;ctx.stroke();
  path();ctx.strokeStyle='#ff513d';ctx.lineWidth=3.2;ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,3.7,0,TAU);ctx.fillStyle='#25151b';ctx.fill();ctx.beginPath();ctx.arc(0,0,2.6,0,TAU);ctx.fillStyle='#ff513d';ctx.fill();ctx.restore();
 }
 const host=nativeScene(game.querySelector<HTMLCanvasElement>('#screen')!);
 function paintGunArt(ctx:CanvasRenderingContext2D){ctx.lineJoin='round';
  const metal=ctx.createLinearGradient(0,-23,0,22);metal.addColorStop(0,'#777e84');metal.addColorStop(.17,'#383e43');metal.addColorStop(.5,'#24282c');metal.addColorStop(.9,'#11171b');metal.addColorStop(1,'#4f575e');
  const poly=(pts:number[][],fill:string|CanvasGradient)=>{ctx.beginPath();pts.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='#101417';ctx.lineWidth=1.2;ctx.stroke();};
  // Original compact game silhouette with metal facets, no replica of a specific model.
  poly([[-18,-10],[21,-12],[39,-20],[111,-20],[132,-12],[133,12],[106,20],[42,19],[25,12],[-18,10]],metal);
  poly([[15,13],[45,12],[38,48],[21,55],[13,44]],'#252b30');
  poly([[55,16],[76,16],[80,58],[62,60],[56,43]],metal);
  poly([[119,-8],[149,-7],[154,-5],[154,5],[149,7],[119,8]],metal);
  poly([[43,-23],[54,-23],[55,-19],[43,-19]],'#191e22');poly([[114,-23],[124,-23],[124,-16],[114,-16]],'#24292e');
  ctx.fillStyle='#11171a';ctx.fillRect(54,-12,33,10);ctx.fillStyle='#777d80';ctx.fillRect(57,-11,21,3);
  for(let j=0;j<7;j++){ctx.fillStyle='#14191c';ctx.fillRect(92+j*4,-12,2,23);}
  ctx.strokeStyle='#9da4a8';ctx.lineWidth=.75;ctx.beginPath();ctx.moveTo(40,-18);ctx.lineTo(110,-18);ctx.lineTo(130,-10);ctx.stroke();
  ctx.strokeStyle='#5d666c';for(let j=0;j<5;j++){ctx.beginPath();ctx.moveTo(19,24+j*5);ctx.lineTo(37,23+j*5);ctx.stroke();}
 }
 function paintGun(ctx:CanvasRenderingContext2D,w:number,h:number,t:number){const P=pose(w,h,t),u=390/w;if(host.nativeObjects){const asset=host.modelAtlas.asset('smg',()=>bakeArt(184,92,24,27,paintGunArt));host.setModels('smg',[{asset,x:P.x*u,y:P.y*u,left:-24,top:-27,w:184,h:92,angle:P.a,sx:P.s*u,sy:P.s*P.mirror*u}]);}
  ctx.save();ctx.translate(P.x,P.y);ctx.rotate(P.a);ctx.scale(P.s,P.s*P.mirror);if(!host.nativeObjects)paintGunArt(ctx);ctx.save();ctx.translate(154,0);paintMuzzleFlash(ctx,t-last,flashSeed);ctx.restore();ctx.restore();
 }
 function draw(t:number){
  const w=game.clientWidth,h=game.clientHeight,ratio=renderRatio(w,h,'model');if(!w||!h)return;
  const pw=Math.round(w*ratio),ph=Math.round(h*ratio),detail=renderSize(w,h,'detail');
  const resized=damage.width!==detail.width||damage.height!==detail.height;
  if(resized){damage.width=detail.width;damage.height=detail.height;}
  if(resized||revision!==state.revision){paintHoles(detail.width,detail.height,resized||state.holes.length===0);revision=state.revision;}
  if(!g)return;
  if(weapon.width!==pw||weapon.height!==ph){weapon.width=pw;weapon.height=ph;}
  g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
  let farGlass=0;particles=particles.filter(p=>t-p.born<p.life);const gpu:EffectStamp[]=[],u=390/w;
  for(const p of particles){const age=Math.max(0,t-p.born);if(host.nativeObjects){const alpha=(1-age/p.life)*(p.kind==='smoke'?.22:1),dx=p.vx*age,dy=p.vy*age+220*age*age;if(p.kind==='glass'&&glassAlpha(age,p.life)>.4&&Math.hypot(dx,dy)>45*Math.min(w/390,h/350)&&p.x+dx>=0&&p.x+dx<=w&&p.y+dy>=0&&p.y+dy<=h)farGlass++;gpu.push({kind:p.kind==='glass'?'glass':p.kind==='case'?'case':'smg-smoke',x:p.x*u,y:p.y*u,w:p.size*u*(p.kind==='glass'?2.5:2),h:p.size*u*(p.kind==='glass'?2.5:p.kind==='case'?.7:2),alpha:p.kind==='glass'?glassAlpha(age,p.life):alpha,angle:p.angle,vx:p.vx*u,vy:p.vy*u,age,accel:p.kind==='smoke'?0:220*u,growth:p.kind==='smoke'?5:0,spin:p.spin});continue;}g.save();g.translate(p.x+p.vx*age,p.y+p.vy*age+(p.kind==='smoke'?0:220*age*age));g.rotate(p.angle+p.spin*age);g.globalAlpha=(1-age/p.life)*(p.kind==='smoke'?.22:1);
   if(p.kind==='smoke'){g.fillStyle='#c3ccd0';g.beginPath();g.arc(0,0,p.size*(1+age*5),0,TAU);g.fill();}
   else if(p.kind==='case'){g.fillStyle='#b79a54';g.fillRect(-p.size,-p.size*.35,p.size*2,p.size*.7);g.fillStyle='#e7d398';g.fillRect(-p.size,-p.size*.35,p.size*.35,p.size*.7);}
   else{g.globalAlpha=glassAlpha(age,p.life);const dx=p.vx*age,dy=p.vy*age+220*age*age;if(g.globalAlpha>.4&&Math.hypot(dx,dy)>45*Math.min(w/390,h/350)&&p.x+dx>=0&&p.x+dx<=w&&p.y+dy>=0&&p.y+dy<=h)farGlass++;paintGlassFleck(g,p.size);}
   g.restore();
  }
  host.setForeground('smg',gpu);host.clearModels('smg');if(active){paintGun(g,w,h,t);const P=pose(w,h,t);weapon.dataset.side=P.side;weapon.dataset.pose=JSON.stringify({x:P.x,y:P.y,mx:P.mx,my:P.my,angle:P.a,mirror:P.mirror,target:[aimX*w,aimY*h]});}
  paintCrosshair(g,w,h,t);
  weapon.dataset.farGlass=String(farGlass);weapon.dataset.active=String(active);weapon.dataset.particles=String(particles.length);weapon.dataset.firing=String(active&&t-last<.10);
 }
 function reset(){state.reset();painted=0;particles=[];last=-10;shotCount=0;weapon.dataset.shots='0';}
 weapon.dataset.shots='0';
 return {button,state,setActive,aim,fire,draw,reset,get active(){return active;},get animating(){return particles.length>0||(active&&performance.now()/1000-sideChanged<.13);},get last(){return last;}};
}
