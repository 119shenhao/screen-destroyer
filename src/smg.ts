import {gameTime} from './game-clock.ts';
import {CaseLandingQueue,smgCaseLandingDelay} from './smg-case-audio.ts';
import {weaponFX,muzzle} from './engine-native/weapon-fx.ts';
import {ink,type Point} from './engine-native/shapes.ts';
import {BulletMarks} from './engine-native/bullet-marks.ts';
import {bakeArt,type ModelPose} from './engine-native/models.ts';
import {paintAlloySMG,SMG_ART_REV} from './engine-native/weapon-art.ts';
import type {EffectStamp} from './engine-native/effect-sprites.ts';
import {nativeScene} from './engine-native/scene.ts';
import {muzzleFlashAlpha} from './muzzle-flash.ts';
import {paintBulletHole,type BulletHole} from './bullet-hole.ts';
import {renderRatio,renderSize} from './resolution.ts';
import {glassFleck,glassAlpha,paintGlassFleck} from './glass-spray.ts';
// Fictional arcade screen weapon. All positions refer to the virtual screen, not the real world.
const TAU=Math.PI*2;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const rand=(a:number,b:number)=>a+Math.random()*(b-a);
type Hole=BulletHole;
export const SHOT_INTERVAL=.075;
export const SMG_RETICLE_RADIUS=18;
// Fictional screen coordinates: sample once per shot, center-biased within the visible ring.
export function smgImpactPoint(x:number,y:number,w:number,h:number,random:()=>number=Math.random):Point{
 const radius=(SMG_RETICLE_RADIUS-2)*Math.min(w/390,h/350),angle=random()*TAU,distance=radius*random();
 return [clamp(x+Math.cos(angle)*distance/Math.max(1,w),0,1),clamp(y+Math.sin(angle)*distance/Math.max(1,h),0,1)];
}
export const SMG_TRACER_DURATION=.065;
export function smgTracerAlpha(age:number){return age<0||age>=SMG_TRACER_DURATION?0:age<.016?1:((SMG_TRACER_DURATION-age)/(SMG_TRACER_DURATION-.016))**.75;}
// A brief neutral-white flash on each shot, independent of the target material.
export function crosshairFlashAlpha(age:number){return age<0||age>=.058?0:age<.023?1:1-(age-.023)/.035;}
type Fleck={x:number;y:number;vx:number;vy:number;size:number;angle:number;spin:number;born:number;life:number;kind:'glass'|'smoke'};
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
 // Stable per shot: irregular visible streaks separated by real transparent gaps.
 export function smgTracerProfile(seed:number){
  const r=seeded(seed),count=2+Math.floor(r()*2),width=.87+r()*.26,brightness=.91+r()*.09;
  const blank=.15+r()*.07;
  const streakWeights=Array.from({length:count},()=>.8+r()*.9);
  const gapWeights=Array.from({length:count-1},()=>.65+r()*.9);
  const total=(v:number[])=>v.reduce((a,b)=>a+b,0);
  const streakTotal=total(streakWeights),gapTotal=total(gapWeights);
  let cursor=0;
  const segments=streakWeights.map((weight,i)=>{
   const start=cursor,end=i===count-1?1:start+(1-blank)*weight/streakTotal;
   cursor=end+(i<count-1?blank*gapWeights[i]/gapTotal:0);
   return {start,end,offsetStart:i===0?0:(r()-.5)*.68,offsetEnd:i===count-1?0:(r()-.5)*.68,
    width:.84+r()*.32,brightness:.84+r()*.16,soft:i>0&&i<count-1&&r()<.22};
  });
  return {width,brightness,segments};
 }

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
// Visual-only arcade shell particles. Coordinates use the existing 390-wide scene.
export const SMG_CASE_FX={length:14,height:5.5,gravity:380,life:1.8,portX:67,portY:-3,kickX:25,kickY:14,kickTime:.055,referenceTilt:.4,vxMin:150,vxRange:65,vyMin:320,vyRange:80,spinMin:19,spinRange:11} as const;
export type SMGCase={x:number;bottom:number;vx:number;vy:number;kickX:number;kickY:number;angle:number;spin:number;born:number;scale:number};
export function smgCase(p:ReturnType<typeof smgPose>,w:number,h:number,t:number,random:()=>number=Math.random):SMGCase{
 const u=390/w,s=p.s*u,c=Math.cos(p.a),sn=Math.sin(p.a),k=SMG_CASE_FX;
 const x=(p.x+c*k.portX*p.s-sn*k.portY*p.s*p.mirror)*u;
 const y=(p.y+sn*k.portX*p.s+c*k.portY*p.s*p.mirror)*u;
 // Rotate the approved arcade visual motion with the graphic's current pose.
 // Both launch components are sampled once; later aiming cannot steer an existing shell.
 const sign=p.side==='left'?1:-1,delta=p.a-(-Math.PI/2+sign*k.referenceTilt);
 const ca=Math.cos(delta),sa=Math.sin(delta);
 const bx=sign*(k.vxMin+k.vxRange*random())*s,by=-(k.vyMin+k.vyRange*random())*s;
 const kx=sign*k.kickX*s,ky=-k.kickY*s;
 return {x,bottom:h*u-y,vx:ca*bx-sa*by,vy:sa*bx+ca*by,kickX:ca*kx-sa*ky,kickY:sa*kx+ca*ky,
  angle:p.a+(random()-.5)*.8,spin:sign*(k.spinMin+k.spinRange*random()),born:t,scale:s};
}
export function smgCaseStamp(p:SMGCase,t:number,H:number):EffectStamp|undefined{
 const k=SMG_CASE_FX,age=t-p.born,s=p.scale,y=H-p.bottom,accel=k.gravity*s;
 if(age<0||age>=k.life)return;
 // Arcade-only launch snap: rapid initial displacement followed by a smooth ballistic arc.
 const kick=1-Math.exp(-age/k.kickTime),x=p.x+p.kickX*kick,Y0=y+p.kickY*kick;
 const X=x+p.vx*age,Y=Y0+p.vy*age+accel*age*age;
 if((age>.45&&Y>H+k.length*s&&p.vy+2*accel*age>0)||X< -k.length*s||X>390+k.length*s)return;
 return {kind:'case',x,y:Y0,w:k.length*s,h:k.height*s,alpha:1,angle:p.angle,vx:p.vx,vy:p.vy,age,accel,spin:p.spin};
}
export function createSMG(game:HTMLElement,nav:HTMLElement,onCaseLanding:()=>void=()=>{}){
 const state=new ShotDamage();
 const damage=document.createElement('canvas'),weapon=document.createElement('canvas');damage.id='shot-damage';weapon.id='smg-overlay';
 for(const layer of [damage,weapon]){layer.style.pointerEvents='none';layer.setAttribute('aria-hidden','true');}
 const faults=game.querySelector('#display-faults');if(faults)faults.before(damage);else game.append(damage);
 game.append(weapon);weapon.style.zIndex='1';
 damage.width=damage.height=weapon.width=weapon.height=1;
 const button=nav.querySelector<HTMLButtonElement>('#smg')!;
 let active=false,last=-10,aimX=.5,aimY=.35,flashSeed=.5,particles:Fleck[]=[],revision=-1,painted=0,shotCount=0,impactX=.5,impactY=.35,impactFlash=false;
 let side:'left'|'right'='right',sideChanged=-10;
 let tracerOrigin:Point=[0,0],cases:SMGCase[]=[];
 const landings=new CaseLandingQueue();
 function setActive(on:boolean){if(on&&!active){aimX=.5;aimY=.35;side='right';sideChanged=-10;last=-10;}active=on;button.setAttribute('aria-pressed',String(on));if(!on){last=-10;particles=particles.filter(p=>p.kind==='glass');}}
 function aim(x:number,y:number){
  aimX=x;aimY=y;
  const next=x>.5?'left':x<.5?'right':side;
  if(next!==side){side=next;sideChanged=gameTime();}
 }
 function pose(w:number,h:number,t:number){
  const u=clamp((t-sideChanged)/.13,0,1),entry=1-(1-u)**3;
  return smgPose(w,h,aimX,aimY,side,t-last,entry);
 }
 function fire(x:number,y:number,w:number,h:number,t:number,screenHit:boolean){
  last=t;flashSeed=Math.random();shotCount++;impactX=x;impactY=y;impactFlash=screenHit;
  weapon.dataset.impact=JSON.stringify([x,y]);
  const P=pose(w,h,t),s=P.s;
  tracerOrigin=[P.mx/w,P.my/h];
  if(screenHit){
   const phase=rand(0,TAU);for(let n=0;n<8;n++)particles.push({x:x*w,y:y*h,born:t,kind:'glass',...glassFleck('smg',s,n,8,phase)});
  }
  const shell=smgCase(P,w,h,t);cases.push(shell);
  landings.add(t+smgCaseLandingDelay(shell,SMG_CASE_FX.gravity,SMG_CASE_FX.length,SMG_CASE_FX.kickTime));
  weapon.dataset.caseEmitted=String(shotCount);
  particles.push({x:P.mx,y:P.my,vx:Math.cos(P.a)*25*s,vy:-35*s,size:8*s,angle:0,spin:0,born:t,life:.44,kind:'smoke'});
  if(particles.length>230)particles.splice(0,particles.length-230);
  weapon.dataset.shots=String(shotCount);
 }
 let nativeMarks:BulletMarks|undefined,markW=0,markH=0;
 function paintHoles(w:number,h:number,_clear:boolean){nativeMarks??=new BulletMarks(host);nativeMarks.update(damage.id,state.holes,h/w*390);damage.dataset.holes=String(state.holes.length);damage.dataset.shots=String(state.shots);damage.dataset.stage=String(state.stage);damage.dataset.renderer='native-bullet-marks';}
 function paintCrosshair(w:number,h:number,t:number){const age=t-last,show=active&&age>=0&&age<.16,flash=show?crosshairFlashAlpha(age):0;weapon.dataset.crosshair=String(show);weapon.dataset.crosshairFlash=flash.toFixed(3);if(!show)return;
  const f=weaponFX(host),s=Math.min(w/390,h/350)*390/w,x=aimX*390,y=aimY*h/w*390,alpha=age<.10?1:clamp((.16-age)/.06,0,1);
  if(impactFlash&&age<.042){const a=alpha*(1-age/.042),X=impactX*390,Y=impactY*h/w*390;f.shapes.radial(X,Y,16*s,[[0,ink(0xfffef2,a)],[.34,ink(0xfff4b4,a*.98)],[.65,ink(0xff9d2f,a*.55)],[1,ink(0xffa028,0)]]);const r=seeded(flashSeed);for(let i=0;i<7;i++){const a=r()*TAU,l=9+r()*8;f.lines.path([[X+Math.cos(a)*3*s,Y+Math.sin(a)*3*s],[X+Math.cos(a)*l*s,Y+Math.sin(a)*l*s]],s,ink(0xfff8cc,alpha*(1-age/.042)));}f.flush();}
  if(flash>0){f.shapes.radial(impactX*390,impactY*h/w*390,15.5*s,[[0,ink(0xffffff,alpha*flash)],[.58,ink(0xffffff,alpha*flash*.98)],[.86,ink(0xffffff,alpha*flash*.74)],[1,ink(0xffffff,alpha*flash*.08)]]);f.flush();}
  for(const [width,color] of [[5.8,0x24131b],[3.2,0xff513d]]){f.ring(x,y,SMG_RETICLE_RADIUS*s,width*s,ink(color,alpha));for(let i=0;i<4;i++){const a=i*TAU/4;f.lines.path([[x+Math.cos(a)*10.5*s,y+Math.sin(a)*10.5*s],[x+Math.cos(a)*26*s,y+Math.sin(a)*26*s]],width*s,ink(color,alpha));}}f.flush();f.shapes.circle(x,y,3.7*s,ink(0x25151b,alpha));f.shapes.circle(x,y,2.6*s,ink(0xff513d,alpha));f.flush();
 }
 function paintTracer(w:number,h:number,t:number){
  const alpha=smgTracerAlpha(t-last);if(!alpha)return;
  const f=weaponFX(host),u=390/w,s=Math.min(w/390,h/350)*u;
  const start:Point=[tracerOrigin[0]*390,tracerOrigin[1]*h*u],end:Point=[impactX*390,impactY*h*u];
  const dx=end[0]-start[0],dy=end[1]-start[1],length=Math.hypot(dx,dy);if(length<.01)return;
  const profile=smgTracerProfile(flashSeed),a=alpha*profile.brightness,thickness=profile.width*s;
  const point=(p:number,offset:number):Point=>[start[0]+dx*p-dy/length*offset*s,start[1]+dy*p+dx/length*offset*s];
  // No continuous underlay: all three optical passes honor identical gaps.
  // Keep rounded GPU line caps from filling the gaps on very short paths.
  const minGap=Math.min(...profile.segments.slice(1).map((q,i)=>q.start-profile.segments[i].end))*length;
  const visibleThickness=Math.min(thickness,minGap/7);
  for(const q of profile.segments){
   const path:Point[]=[point(q.start,q.offsetStart),point(q.end,q.offsetEnd)];
   f.lines.path(path,4*visibleThickness*q.width,ink(0xffb34a,a*.17));
  }
  for(const q of profile.segments){
   const path:Point[]=[point(q.start,q.offsetStart),point(q.end,q.offsetEnd)];
   f.lines.path(path,2*visibleThickness*q.width,ink(0xffd580,a*.72*q.brightness));
  }
  for(const q of profile.segments){
   const path:Point[]=[point(q.start,q.offsetStart),point(q.end,q.offsetEnd)];
   f.lines.path(path,.9*visibleThickness*q.width,ink(0xfffbe7,a*q.brightness*(q.soft?.54:1)));
  }
  f.flush();
 }
 const host=nativeScene(game.querySelector<HTMLCanvasElement>('#screen')!);
 function paintGun(w:number,h:number,t:number){const P=pose(w,h,t),u=390/w,asset=host.modelAtlas.asset(SMG_ART_REV,()=>bakeArt(184,92,24,27,paintAlloySMG));host.setModels('smg',[{asset,x:P.x*u,y:P.y*u,left:-24,top:-27,w:184,h:92,angle:P.a,sx:P.s*u,sy:P.s*P.mirror*u}]);}
 function draw(t:number){
  const w=game.clientWidth,h=game.clientHeight,ratio=renderRatio(w,h,'model');if(!w||!h)return;
  const pw=Math.round(w*ratio),ph=Math.round(h*ratio),detail=renderSize(w,h,'detail');
  const resized=markW!==detail.width||markH!==detail.height;markW=detail.width;markH=detail.height;damage.width=damage.height=1;
  if(resized||revision!==state.revision){paintHoles(detail.width,detail.height,resized||state.holes.length===0);revision=state.revision;}
  weapon.width=weapon.height=1;host.setOverlay('smg',undefined);
  let farGlass=0;particles=particles.filter(p=>t-p.born<p.life);const gpu:EffectStamp[]=[],u=390/w;
  for(const p of particles){const age=Math.max(0,t-p.born);const alpha=(1-age/p.life)*(p.kind==='smoke'?.22:1),dx=p.vx*age,dy=p.vy*age+220*age*age;if(p.kind==='glass'&&glassAlpha(age,p.life)>.4&&Math.hypot(dx,dy)>45*Math.min(w/390,h/350)&&p.x+dx>=0&&p.x+dx<=w&&p.y+dy>=0&&p.y+dy<=h)farGlass++;gpu.push({kind:p.kind==='glass'?'glass':'smg-smoke',x:p.x*u,y:p.y*u,w:p.size*u*(p.kind==='glass'?2.5:2),h:p.size*u*(p.kind==='glass'?2.5:2),alpha:p.kind==='glass'?glassAlpha(age,p.life):alpha,angle:p.angle,vx:p.vx*u,vy:p.vy*u,age,accel:p.kind==='smoke'?0:220*u,growth:p.kind==='smoke'?5:0,spin:p.spin});}

  landings.advance(t,onCaseLanding);
  const H=h*u;let visibleCases=0;
  cases=cases.filter(p=>{const stamp=smgCaseStamp(p,t,H);if(!stamp)return false;
   gpu.push(stamp);const age=stamp.age??0,X=stamp.x+p.vx*age,Y=stamp.y+p.vy*age+(stamp.accel??0)*age*age;
   if(X>=0&&X<=390&&Y>=0&&Y<=H)visibleCases++;return true;});
  weapon.dataset.cases=String(cases.length);weapon.dataset.caseVisible=String(visibleCases);
  host.setForeground('smg',gpu);host.clearModels('smg');if(active){paintGun(w,h,t);const P=pose(w,h,t);weapon.dataset.art=SMG_ART_REV;weapon.dataset.side=P.side;weapon.dataset.pose=JSON.stringify({x:P.x,y:P.y,mx:P.mx,my:P.my,angle:P.a,mirror:P.mirror,target:[aimX*w,aimY*h]});}
  if(active){const P=pose(w,h,t),u=390/w;host.setOverlay('smg',()=>{paintTracer(w,h,t);muzzle(weaponFX(host),P.mx*u,P.my*u,P.a,P.s*u,P.mirror,t-last,flashSeed);paintCrosshair(w,h,t);});}else{weapon.dataset.crosshair='false';weapon.dataset.crosshairFlash='0.000';}
  weapon.dataset.tracerAlpha=String(active?smgTracerAlpha(t-last):0);
  weapon.dataset.farGlass=String(farGlass);weapon.dataset.active=String(active);weapon.dataset.particles=String(particles.length);weapon.dataset.firing=String(active&&t-last<.10);weapon.dataset.muzzleFlash=String(active?muzzleFlashAlpha(t-last,.065):0);
 }
 function reset(){state.reset();painted=0;particles=[];cases=[];landings.clear();last=-10;shotCount=0;weapon.dataset.shots='0';weapon.dataset.caseEmitted=weapon.dataset.cases=weapon.dataset.caseVisible='0';delete weapon.dataset.impact;}
 weapon.dataset.shots='0';weapon.dataset.caseEmitted=weapon.dataset.cases=weapon.dataset.caseVisible='0';
 return {button,state,setActive,aim,fire,draw,reset,get active(){return active;},get animating(){return landings.pending>0||cases.length>0||particles.length>0||(active&&(gameTime()-sideChanged<.13||gameTime()-last<.16));},get last(){return last;}};
}
