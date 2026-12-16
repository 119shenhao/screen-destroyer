import test from 'node:test';
import assert from 'node:assert/strict';
import {ShotDamage,shotSamples,glassImpactSamples,smgPose,SHOT_INTERVAL,crosshairFlashAlpha,smgTracerAlpha,SMG_TRACER_DURATION,smgTracerProfile,smgImpactPoint,SMG_RETICLE_RADIUS,smgCase,smgCaseStamp,SMG_CASE_FX} from '../src/smg.ts';
test('every screen shot keeps an independent mark, including repeated and overlapping positions',()=>{
 const d=new ShotDamage(),first=d.impact(.3,.4,390,844);
 assert.equal(d.holes.length,1);
 for(let j=0;j<3;j++)d.impact(.31,.4,390,844);
 assert.equal(d.holes.length,4);assert.deepEqual(d.holes[0],first);assert.equal(d.stage,2);
 d.impact(.8,.5,390,844);assert.equal(d.holes.length,5);assert.equal(d.shots,5);
 assert.equal(new Set(d.holes.map(h=>h.id)).size,5);
 d.reset();assert.equal(d.holes.length,0);assert.equal(d.shots,0);assert.equal(d.stage,0);
});
test('reference-matched arcade animation interval is stable',()=>assert.equal(SHOT_INTERVAL,.075));
test('shot audio is finite bounded and non-silent',()=>{
 const s=shotSamples(44100),other=shotSamples(44100);
 assert(s.every(n=>Number.isFinite(n)&&Math.abs(n)<=1));assert(s.some(n=>Math.abs(n)>.2));assert.notDeepEqual(s,other);
});

test('virtual gun appears opposite the target, with correctly mirrored downward grip',()=>{
 for(const [x,side,sign] of [[.22,'right',-1],[.78,'left',1]]){
  const p=smgPose(390,844,x,.35,side,1);
  assert.equal(p.mirror,sign);
  assert.equal(Math.sign(p.mx-p.x),sign);
  assert(p.my<p.y);
  assert(side==='left'?p.x<195:p.x>195);
  const dx=x*390-p.x,dy=.35*844-p.y;
  assert(Math.abs((p.mx-p.x)*dy-(p.my-p.y)*dx)<1e-7);
  assert(Math.cos(p.a)*p.mirror>0,'local grip must point down');
 }
});

test('glass impact adds a distinct delayed brittle sound to cached shot samples',()=>{
 const rate=24000,make=()=>{let n=123;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};};
 const glass=glassImpactSamples(rate,make()),plain=shotSamples(rate,make(),false),mixed=shotSamples(rate,make(),true);
 const rms=a=>Math.sqrt(a.reduce((n,v)=>n+v*v,0)/a.length);
 assert(glass.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
 assert.equal(rms(glass.slice(0,Math.floor(rate*.008))),0);
 assert(rms(glass.slice(Math.floor(rate*.025),Math.floor(rate*.075)))>.08);
 assert(rms(mixed.slice(Math.floor(rate*.035),Math.floor(rate*.08)).map((v,i)=>v-plain[Math.floor(rate*.035)+i]))>.045);
 assert(mixed.every(v=>Math.abs(v)<=1));
});

test('reference-inspired shot has a strong initial transient and decaying body',()=>{
 const rate=24000,s=shotSamples(rate,Math.random,false);
 const rms=(start,end)=>Math.sqrt(s.slice(start*rate,end*rate).reduce((n,v)=>n+v*v,0)/((end-start)*rate));
 assert(rms(0,.04)>.12);assert(rms(.14,.2)<rms(0,.04)*.35);
 assert(s.length===Math.ceil(rate*.29));
});

test('reticle flash is bright at discharge, fades quickly, and clears before next shot',()=>{
 assert.equal(crosshairFlashAlpha(-.01),0);assert.equal(crosshairFlashAlpha(0),1);
 assert.equal(crosshairFlashAlpha(.016),1);assert(crosshairFlashAlpha(.04)>.4&&crosshairFlashAlpha(.04)<.7);
 assert.equal(crosshairFlashAlpha(.058),0);assert.equal(crosshairFlashAlpha(SHOT_INTERVAL),0);
});

test('approved graphite SMG retains the muzzle anchor and uses neutral metal colors',async()=>{
 const {paintAlloySMG,SMG_ART_REV}=await import('../src/engine-native/weapon-art.ts');
 const colors=[],points=[];
 const ctx=new Proxy({},{
  get:(_,key)=>key==='createLinearGradient'?()=>({addColorStop:(_,c)=>colors.push(c)}):(...args)=>{if(key==='moveTo'||key==='lineTo')points.push(args);},
  set:(_,key,value)=>{if(typeof value==='string'&&value.startsWith('#'))colors.push(value);return true;}
 });
 paintAlloySMG(ctx);
 assert.equal(SMG_ART_REV,'smg-graphite-v2');
 assert(colors.length>20);assert(colors.every(c=>{const rgb=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));return Math.max(...rgb)-Math.min(...rgb)<=4;}));
 assert.equal(Math.max(...points.map(p=>p[0])),154);
 assert(points.some(p=>p[0]===56&&p[1]===35),'complete trigger guard');
});

 test('SMG long tracer is bright on discharge and vanishes before the next round',()=>{
  assert.equal(smgTracerAlpha(-.001),0);assert.equal(smgTracerAlpha(0),1);assert.equal(smgTracerAlpha(.016),1);
  assert(smgTracerAlpha(.04)>smgTracerAlpha(.055));assert(smgTracerAlpha(.055)>0);
  assert.equal(smgTracerAlpha(SMG_TRACER_DURATION),0);assert.equal(smgTracerAlpha(SHOT_INTERVAL),0);
 });

test('SMG tracer optical variation is stable per shot, bounded, and keeps exact endpoints',()=>{
 const first=smgTracerProfile(.21);
 assert.deepEqual(first,smgTracerProfile(.21));assert.notDeepEqual(first,smgTracerProfile(.81));
 for(let i=0;i<100;i++){
  const p=smgTracerProfile(i/100),q=p.segments;
  assert(q.length>=2&&q.length<=3);assert(p.width>=.87&&p.width<=1.13);
  assert(p.brightness>=.91&&p.brightness<=1);
  assert.equal(q[0].start,0);assert.equal(q[0].offsetStart,0);assert.equal(q.at(-1).end,1);assert.equal(q.at(-1).offsetEnd,0);
  const blank=q.slice(1).reduce((sum,v,j)=>sum+v.start-q[j].end,0);
  assert(blank>=.15-1e-9&&blank<=.22+1e-9);
  q.forEach((v,j)=>{
   assert(v.end-v.start>=.14,'avoid short isolated dashes');assert(Math.abs(v.offsetStart)<=.34&&Math.abs(v.offsetEnd)<=.34);
   assert(v.width>=.84&&v.width<=1.16);assert(v.brightness>=.84&&v.brightness<=1);
   if(j){assert(v.start>q[j-1].end,'every adjacent streak has a real gap');}
  });
 }
});

test('SMG tracer has unequal visible lengths and unequal transparent gaps',()=>{
 const q=smgTracerProfile(.21).segments;
 assert(new Set(q.map(v=>(v.end-v.start).toFixed(4))).size>1);
 const profiles=Array.from({length:100},(_,i)=>smgTracerProfile(i/100).segments);
 const three=profiles.find(v=>v.length===3);
 assert(three,'three-streak variant exists');
 assert(profiles.some(v=>v.length===2),'two-streak variant exists');
 assert(new Set(three.slice(1).map((v,i)=>(v.start-three[i].end).toFixed(4))).size>1);
});

test('SMG screen impacts stay within the scaled reticle and vary around the aim center',()=>{
 let seed=42;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(const [w,h] of [[390,844],[768,1024],[320,568]]){
  const s=Math.min(w/390,h/350),center=[.5,.4],radius=(SMG_RETICLE_RADIUS-2)*s;
  const points=Array.from({length:500},()=>smgImpactPoint(...center,w,h,random));
  const distances=points.map(([x,y])=>Math.hypot((x-center[0])*w,(y-center[1])*h));
  assert(distances.every(v=>v<=radius+1e-9));
  assert(distances.filter(v=>v<radius*.5).length>180);
  assert(new Set(points.map(p=>p.join(','))).size===500);
  assert(points.some(p=>p[0]<center[0])&&points.some(p=>p[0]>center[0])&&points.some(p=>p[1]<center[1])&&points.some(p=>p[1]>center[1]));
  for(const [cx,cy] of [[0,0],[1,1],[0,.5],[.5,1]])for(let i=0;i<100;i++){
   const [x,y]=smgImpactPoint(cx,cy,w,h,random);assert(x>=0&&x<=1&&y>=0&&y<=1);assert(Math.hypot((x-cx)*w,(y-cy)*h)<=radius+1e-9);
  }
 }
});

test('shotgun has its own audible cached discharge for both glass and exposed material',async()=>{
 const {shotgunCue,shotgunSamples}=await import('../src/shotgun-audio.ts');
 const make=()=>{let n=123;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};};
 const rate=24000,plain=shotgunSamples(rate,make(),false),mixed=shotgunSamples(rate,make(),true);
 const rms=a=>Math.sqrt(a.reduce((n,v)=>n+v*v,0)/a.length);
 assert.equal(shotgunCue(false),'shotgun-blast');assert.equal(shotgunCue(true),'shotgun-glass');
 for(const s of [plain,mixed]){assert.equal(s.length,8640);assert(s.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));assert(Math.abs(s[0])===0&&Math.abs(s.at(-1))===0);assert(rms(s.slice(0,960))>.15);assert(rms(s.slice(6000))<rms(s.slice(0,960))*.2);}
 assert.notDeepEqual(plain,shotSamples(rate,make(),false));assert.notDeepEqual(mixed,plain);
});

 test('arcade shell starts at the graphic receiver and crosses visible screen on both sides',()=>{
 for(const [w,h] of [[390,844],[320,568],[768,1024]])for(const [aim,side] of [[.2,'right'],[.8,'left']]){
  const p=smgPose(w,h,aim,.35,side,0),c=smgCase(p,w,h,10,()=>.5),H=h*390/w;
  const a=smgCaseStamp(c,10,H),b=smgCaseStamp(c,10.4,H);
  assert.equal(a.kind,'case');assert.equal(a.alpha,1);assert.equal(a.w,SMG_CASE_FX.length*c.scale);
  assert(Math.hypot(a.x-p.x*390/w,a.y-p.y*390/w)<80*c.scale);
  assert.equal(Math.sign(c.vx),side==='left'?1:-1);assert(c.vy<0);assert(Math.abs(c.spin)>10);
  const X=b.x+b.vx*b.age,Y=b.y+b.vy*b.age+b.accel*b.age*b.age;
  assert(X>0&&X<390&&Y>0&&Y<H);assert(Y<a.y);assert.equal(b.alpha,1);
  assert.equal(smgCaseStamp(c,12,H),undefined);assert.equal(smgCaseStamp(c,9,H),undefined);
 }
});

 test('SMG arcade ejection visibly snaps away on the first frames then slows vertically',()=>{
 for(const side of ['left','right']){
  const p=smgPose(390,844,side==='left'?.8:.2,.35,side,0),c=smgCase(p,390,844,0,()=>.5);
  const pos=t=>{const a=smgCaseStamp(c,t,844);assert(a);return [a.x+a.vx*a.age,a.y+a.vy*a.age+a.accel*a.age*a.age];};
  const a=pos(0),b=pos(.05),d=pos(.1),e=pos(.25),f=pos(.3);
  assert(Math.abs(b[0]-a[0])>22);assert(a[1]-b[1]>23);
  assert(Math.abs(b[0]-a[0])>Math.abs(d[0]-b[0]));assert(a[1]-b[1]>e[1]-f[1]);
  assert(Math.abs(c.spin)>=SMG_CASE_FX.spinMin);
 }
});

 test('arcade shell launch and initial snap rotate with both mirrored game poses',()=>{
 const diff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
 for(const side of ['left','right']){
  const aim=side==='left'?.85:.15;
  const poses=[.12,.42,.78].map(y=>smgPose(390,844,aim,y,side,0));
  const shells=poses.map(p=>smgCase(p,390,844,1,()=>.5));
  for(let i=1;i<shells.length;i++){
   const a=shells[0],b=shells[i],angle=diff(poses[i].a,poses[0].a);
   assert(Math.abs(angle)>.1);
   assert(Math.abs(diff(Math.atan2(b.vy,b.vx),Math.atan2(a.vy,a.vx))-angle)<1e-9);
   assert(Math.abs(diff(Math.atan2(b.kickY,b.kickX),Math.atan2(a.kickY,a.kickX))-angle)<1e-9);
   assert(Math.abs(Math.hypot(b.vx,b.vy)-Math.hypot(a.vx,a.vy))<1e-9);
   assert(Math.abs(diff(b.angle,a.angle)-angle)<1e-9);
  }
  const old=smgCaseStamp(shells[0],1.08,844);
  smgCase(poses[2],390,844,1.08,()=>.5);
  assert.deepEqual(smgCaseStamp(shells[0],1.08,844),old);
 }
});

import {CaseLandingQueue,smgCaseLandingDelay,SMG_CASE_AUDIO,SMG_CASE_FILES} from '../src/smg-case-audio.ts';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
test('case cue follows the falling shell bottom, independently of horizontal exit',()=>{
 for(const side of ['left','right'])for(const aimY of [.1,.35,.75,.95]){
  const p=smgPose(390,844,side==='left'?.8:.2,aimY,side,0);
  const shell=smgCase(p,390,844,10,()=>.5);
  const {gravity,length,kickTime}=SMG_CASE_FX;
  const delay=smgCaseLandingDelay(shell,gravity,length,kickTime);
  const y=t=>-shell.bottom+shell.kickY*(1-Math.exp(-t/kickTime))+shell.vy*t+gravity*shell.scale*t*t;
  assert(delay>=.45&&delay<3);
  assert(y(delay)>=length*shell.scale-1e-4);
  assert(shell.vy+2*gravity*shell.scale*delay>=0);
  if(delay>.4501)assert(y(delay-.0001)<length*shell.scale);
  assert.equal(delay,smgCaseLandingDelay({...shell,vx:9000},gravity,length,kickTime));
 }
});
test('each landing sounds once; reset and late frames discard pending cues',()=>{
 const q=new CaseLandingQueue();let n=0;const play=()=>n++;
 q.add(1.08);q.add(1);q.advance(.99,play);assert.equal(n,0);
 q.advance(1,play);q.advance(1.04,play);assert.equal(n,1);
 q.advance(1.09,play);assert.equal(n,2);assert.equal(q.pending,0);
 q.add(2);q.clear();q.advance(2,play);assert.equal(n,2);
 q.add(3);q.advance(3+SMG_CASE_AUDIO.maxLate+.01,play);assert.equal(n,2);assert.equal(q.pending,0);
});
test('the four independent SMG MP3 assets match the owner-approved conversions',()=>{
 const expected=["b9ab22131859ba77956bc5c454ad003595071947","0f5323911a83fe4da5b86c4b0eadaa752e2938e0","5ca4c6ac30c79ce82c9a4fe25584bd7421d1fdb5","375cf495d99e95a81fd8dc5ffeb9902d4370f875"];
 assert.equal(SMG_CASE_AUDIO.variants,4);assert.equal(SMG_CASE_FILES.length,4);
 assert.equal(new Set(SMG_CASE_FILES).size,4);assert(SMG_CASE_AUDIO.gainMax<.42);
 for(const [i,path] of SMG_CASE_FILES.entries()){
  assert(path.startsWith('audio/smg-case/')&&path.endsWith('.mp3'));
  const data=readFileSync(new URL('../public/'+path,import.meta.url));
  const sha=createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
  assert.equal(sha,expected[i]);assert(data.length>4096);
 }
});
