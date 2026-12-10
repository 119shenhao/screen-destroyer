import {NativeShapes,ink,type Ink,type Point} from './shapes.ts';
import {NativeLines} from './lines.ts';
import {muzzleFlashAlpha,shotgunFlashRays,SHOTGUN_FLASH_DURATION} from '../muzzle-flash.ts';
import type {NativeScene} from './scene.ts';
const TAU=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v));
export class WeaponFX{
 readonly shapes:NativeShapes;readonly lines:NativeLines;private host:NativeScene;
 constructor(host:NativeScene){this.host=host;this.shapes=new NativeShapes(host.gl);this.lines=new NativeLines(host.gl);}
 get H(){return this.host.canvas.height/this.host.canvas.width*390;}
 flush(){this.shapes.draw(390,this.H,this.host.emptyBoard);this.lines.draw(390,this.H,390/this.host.canvas.width);}
 ring(x:number,y:number,r:number,w:number,c:Ink,segments=64){const pts:Point[]=[];for(let i=0;i<=segments;i++){const a=i*TAU/segments;pts.push([x+Math.cos(a)*r,y+Math.sin(a)*r]);}this.lines.path(pts,w,c);}
 poly(pts:Point[],color:Ink){let x=0,y=0;for(const p of pts){x+=p[0];y+=p[1];}this.shapes.polygon(x/pts.length,y/pts.length,pts,color);}
 ellipse(x:number,y:number,rx:number,ry:number,a:number,c:Ink){const p:Point[]=[];for(let i=0;i<32;i++){const t=i*TAU/32,X=Math.cos(t)*rx,Y=Math.sin(t)*ry;p.push([x+Math.cos(a)*X-Math.sin(a)*Y,y+Math.sin(a)*X+Math.cos(a)*Y]);}this.shapes.polygon(x,y,p,c);}
}
const cache=new WeakMap<NativeScene,WeaponFX>();
export function weaponFX(host:NativeScene){let f=cache.get(host);if(!f){f=new WeaponFX(host);cache.set(host,f);}return f;}
export function muzzle(f:WeaponFX,x:number,y:number,a:number,s:number,mirror:number,age:number,seed:number,shotgun=false){
 const alpha=muzzleFlashAlpha(age,shotgun?SHOTGUN_FLASH_DURATION:.065);if(!alpha)return;const C=Math.cos(a),S=Math.sin(a),point=(X:number,Y:number):Point=>[x+C*X*s-S*Y*s*mirror,y+S*X*s+C*Y*s*mirror];
 if(shotgun){const L=.78+.22*Math.min(1,age/.018);
  for(const ray of shotgunFlashRays(seed)){const X=Math.cos(ray.angle)*ray.length*L,Y=Math.sin(ray.angle)*ray.length*L,p:Point[]=[point(0,0)];for(let i=1;i<=8;i++){const t=i/8,u=1-t;p.push(point(2*u*t*X*.38+t*t*X,2*u*t*(Y*.44-ray.width)+t*t*Y));}for(let i=1;i<=8;i++){const t=i/8,u=1-t;p.push(point(u*u*X+2*u*t*X*.44,u*u*Y+2*u*t*(Y*.55+ray.width)));}const center=point(X*.35,Y*.35);f.shapes.gradientPolygon(center[0],center[1],p,(px,py)=>{const t=clamp(((px-x)*C+(py-y)*S)/(Math.max(1,X*s)));return t<.23?ink(0xffe5a1,alpha):t<.62?ink(0xffab40,alpha*(1-.2*t)):ink(0xff4808,alpha*(1-t));});}
  const p=point(13,0);f.ellipse(p[0],p[1],13*s,3.2*s,a,ink(0xfff8d0,alpha*.93));
 }else{let n=(seed*4294967295)>>>0;const r=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};const p=point(8,0);f.shapes.radial(p[0],p[1],35*s,[[0,ink(0xffbd54,alpha*.62)],[.4,ink(0xffac3c,alpha*.32)],[1,ink(0xffac3c,0)]],24);const star:Point[]=[];for(let j=0;j<14;j++){const a=j*TAU/14,R=j%2?4+r()*7:12+r()*17;star.push(point(Math.cos(a)*R*1.35+8,Math.sin(a)*R*.7));}f.shapes.polygon(p[0],p[1],star,ink(0xffb33d,alpha));f.ellipse(p[0],p[1],13*s,5*s,a,ink(0xfff8cb,alpha));}f.flush();
}
