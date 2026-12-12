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
 if(shotgun){
  // Broad, short-lived arcade gas burst with a dense core and irregular soft lobes.
  const rays=shotgunFlashRays(seed),expand=.82+.18*Math.min(1,age/.025),hot=alpha;
  const haloCenter=point(13*1.5,0),halo=Array.from({length:32},(_,i)=>{const t=i*TAU/32;return point((17+29*Math.cos(t))*1.5,25*Math.sin(t)*1.25);});
  f.shapes.radialPolygon(haloCenter[0],haloCenter[1],halo,[[0,ink(0xffc45a,hot*.46)],[.4,ink(0xff9b2d,hot*.28)],[.76,ink(0xff6719,hot*.10)],[1,ink(0xff6719,0)]]);
  for(const [i,ray] of rays.entries()){
   const L=ray.length*1.12*expand,theta=ray.angle*1.23,Y=Math.sin(theta)*L*1.25,X=Math.cos(theta)*L*1.5,W=(ray.width+4)*1.2*1.25;
   const c=point(X*.37,Y*.36),pts:Point[]=[point(0,0),point(X*.16,Y*.14-W*.65),point(X*.34,Y*.34-W),point(X*.66,Y*.76-W*.76),point(X,Y),point(X*.73,Y*.86+W*.44),point(X*.38,Y*.38+W),point(X*.12,Y*.10+W*.45)];
   f.shapes.radialPolygon(c[0],c[1],pts,[[0,ink(0xffffd8,hot*.86)],[.36,ink(0xffcf67,hot*.78)],[.72,ink(0xff7923,hot*.43)],[1,ink(0xff4808,0)]]);
   if(i%2===0){const q=point(X*.92,Y*.92),z=point(X+6,Y+Math.sin(theta)*5);f.lines.path([q,z],.75*s,ink(0xffdb8a,hot*.7));}
  }
  const core=point(9*1.5,0),corePts=Array.from({length:28},(_,i)=>{const t=i*TAU/28;return point((13+19*Math.cos(t))*1.5,8*Math.sin(t)*1.25);});
  f.shapes.radialPolygon(core[0],core[1],corePts,[[0,ink(0xffffff,hot)],[.38,ink(0xffffe9,hot)],[.68,ink(0xffcf68,hot*.9)],[1,ink(0xff9a2a,0)]]);
 }else{
let n=(seed*4294967295)>>>0;const r=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
const hot=alpha,center=point(12,0);
const halo=Array.from({length:28},(_,i)=>{const t=i*TAU/28;return point(12+39*Math.cos(t),17*Math.sin(t));});
f.shapes.radialPolygon(center[0],center[1],halo,[[0,ink(0xffbc55,hot*.38)],[.28,ink(0xff9630,hot*.22)],[.65,ink(0xff6c15,hot*.10)],[1,ink(0xff6c15,0)]]);
// A ragged, forward-only gas plume with transparent edges, not a star.
for(let i=0;i<7;i++){
 const ang=(i-3)*.14+(r()-.5)*.14,L=(22+r()*24)*(1-Math.abs(i-3)*.07),W=3+r()*5;
 const cx=L*.32,cy=Math.sin(ang)*cx,tipX=L,tipY=Math.sin(ang)*L;
 const boundary:Point[]=[point(-1,-1),point(L*.17,cy-W*.85),point(L*.35,cy-W),point(L*.7,tipY-W*.28),point(tipX,tipY),point(L*.65,tipY+W*.22),point(L*.37,cy+W*.8),point(L*.12,cy+W*.45),point(-1,1)];
 const q=point(cx,cy);
 f.shapes.radialPolygon(q[0],q[1],boundary,[[0,ink(0xfff8cd,hot*.84)],[.42,ink(0xffcd64,hot*.70)],[.72,ink(0xff7b21,hot*.42)],[1,ink(0xff4c08,0)]]);
}
const core=point(7,0),corePts=Array.from({length:24},(_,i)=>{const t=i*TAU/24;return point(8+18*Math.cos(t),4.8*Math.sin(t));});
f.shapes.radialPolygon(core[0],core[1],corePts,[[0,ink(0xffffff,hot)],[.32,ink(0xfffff3,hot*.98)],[.62,ink(0xffe399,hot*.85)],[1,ink(0xff9b32,0)]]);
for(let i=0;i<7;i++){const d=27+r()*22,ang=(r()-.5)*.85,l=2+r()*5;const a=point(Math.cos(ang)*d,Math.sin(ang)*d),b=point(Math.cos(ang)*(d+l),Math.sin(ang)*(d+l));f.lines.path([a,b],.65*s,ink(0xffd080,hot*(.28+r()*.48)));}
}f.flush();
}
