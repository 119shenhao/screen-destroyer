import {materialProfiler as mp} from '../material-profiler.ts';
// Native local liquid geometry. All original acid ages, splashes, film shapes,
// runoff curves, bubble count and opacity are retained. No full-screen texture.
import {acidOutline,acidSplashPose,ACID_SPLASH_COUNT,ACID_SETTLE_TIME} from '../acid-effects.ts';
import {NativeShapes,ink,type Point,type Ink} from './shapes.ts';
import {NativeLines} from './lines.ts';
import type {EffectStamp} from './effect-sprites.ts';
import type {NativeScene} from './scene.ts';
const clamp=(v:number)=>Math.max(0,Math.min(1,v)),TAU=Math.PI*2;
export type LiquidContact={x:number;y:number;ox:number;oy:number;age:number;fade:number;seed:number;runoff:boolean;splash:boolean};
const renderers=new WeakMap<NativeScene,NativeLiquid>();
class NativeLiquid{
 private shapes:NativeShapes;private lines:NativeLines;private host:NativeScene;
 constructor(host:NativeScene){this.host=host;this.shapes=new NativeShapes(host.gl);this.lines=new NativeLines(host.gl);}
 draw(contacts:readonly LiquidContact[],t:number,w:number,h:number){
  const g=this.shapes,l=this.lines,polygon=(x:number,y:number,r:number,seed:number,stretch:number,fill:Ink,border:Ink,width:number)=>{const pts=acidOutline(x,y,r,Math.floor(seed),stretch);g.polygon(x,y,pts,fill);l.path([...pts,pts[0]],width,border);};
  for(const p of contacts){const {x,y,ox,oy,age,fade,seed}=p;
   if(p.splash&&age<.20){const u=clamp(age/.17),a=(1-u*.75)*.85;polygon(ox,oy,4+20*Math.pow(u,.60),seed,.90,ink(0x8fbb37,a*.43),ink(0xe6f4ac,a*.90),1.2);}
   if(!p.runoff||fade<=0)continue;const film=clamp(1-Math.max(0,age-.3)/1.05);
   if(film>0){const a=fade*film*.86;polygon(ox,oy,12+5*clamp(age/.16),seed,.91,ink(0x7ea32a,a*.74),ink(0xe2ef9d,a*.76),.9);}
   if(age>=ACID_SETTLE_TIME){const len=Math.min(28,Math.max(0,y-oy)),top=y-len,side=Math.sin(seed)*2,curve=(offset:number,Y:number)=>{const points:Point[]=[];for(let j=0;j<=10;j++){const u=j/10,v=1-u;points.push([v*v*(x+side+offset)+2*v*u*(x-side+offset)+u*u*(x+offset),v*v*(top+Y)+2*v*u*(top+len*.55)+u*u*y]);}return points;};const pts=curve(0,0);l.path(pts,5.5,ink(0x3e5a16,fade*.67));l.path(pts,3.4,ink(0xa1c747,fade*.76));l.path(curve(-.8,1),.75,ink(0xedf5b2,fade*.75));}
   if(age<.8){const a=fade*.36*(1-age/.8);polygon(ox,oy,13,seed,.85,ink(0x70991c,a*.72),ink(0xdbee8a,a*.9),.9);
    for(let i=0;i<6;i++){const u=(t*(1.2+i*.11)+i*.618+seed*.017)%1,b=seed+i*2.39996,r=.7+u*2.1,d=3+i*1.4,px=ox+Math.cos(b)*d,py=oy+Math.sin(b)*d-u*2,alpha=a*(1-u*.65);g.circle(px,py,r,ink(0x22390d,alpha*.65),16);const rim:Point[]=[];for(let j=0;j<=8;j++){const q=Math.PI*(1+.8*j/8);rim.push([px+Math.cos(q)*r,py+Math.sin(q)*r]);}l.path(rim,.7,ink(0xedf6c1,alpha));}
   }
  }
  g.draw(390,h,this.host.emptyBoard);l.draw(390,h,390/w);
 }
}
export function liquidStamps(contacts:readonly LiquidContact[],out:EffectStamp[]){for(const p of contacts){if(p.splash)for(let i=0;i<ACID_SPLASH_COUNT;i++){const q=acidSplashPose(i,p.age,p.seed);if(q.alpha>0)out.push({kind:'drop',x:p.ox+q.x,y:p.oy+q.y,w:q.size*1.3,h:q.size*2,alpha:q.alpha,angle:Math.atan2(q.vy,q.vx)-Math.PI/2});}
 if(p.runoff&&p.age>=ACID_SETTLE_TIME&&p.fade>0)out.push({kind:'drop',x:p.x,y:p.y+.75,w:8.8,h:13.5,alpha:p.fade,angle:0});}}
export function drawNativeLiquid(host:NativeScene,contacts:readonly LiquidContact[],t:number,w:number,h:number){if(!contacts.length)return;let r=renderers.get(host);if(!r){r=new NativeLiquid(host);renderers.set(host,r);}if(mp.enabled)mp.run('acid-liquid',()=>r!.draw(contacts,t,w,h),()=> 'contacts '+contacts.length,true);else r.draw(contacts,t,w,h);}
