import {type ArtContext} from './gpu-vector.ts';
// Small surface discharges in insect-local coordinates. Independent of the gun beam.
export type ElectricState={dose:number;stun:number;after:number;duration:number;seed:number;clock:number};
export const ELECTRIC_CONTACT_GRACE=.15;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
export function electricMobility(e?:ElectricState){if(!e)return 1;if(e.stun>0)return 0;if(e.after<=0)return 1;return .24+.76*Math.pow(1-clamp(e.after/Math.max(.001,e.duration)),1.3);}
export function electricPower(e?:ElectricState){if(!e)return 0;if(e.stun>0)return 1;return .78*Math.pow(clamp(e.after/Math.max(.001,e.duration)),.72);}
export function chargeElectric(e:ElectricState|undefined,strength:number,mass:number,random:()=>number){
 const state=e??{dose:0,stun:0,after:0,duration:0,seed:0,clock:0};
 if(state.stun<=0){state.duration=1+clamp(random());state.seed=Math.floor(clamp(random())*2147483646)+1;state.clock=0;}
 state.stun=ELECTRIC_CONTACT_GRACE;state.after=state.duration;state.dose+=.105*strength*mass;return state;
}
export function releaseElectric(e?:ElectricState){if(e)e.stun=0;}
export function advanceElectric(e:ElectricState,dt:number){
 const contact=Math.min(e.stun,dt);e.stun=Math.max(0,e.stun-contact);
 e.after=Math.max(0,e.after-(dt-contact));e.clock+=dt;e.dose=Math.max(0,e.dose-dt*.08);
}
type Point={x:number;y:number};
function rng(seed:number){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
const anchors:Point[]=[{x:-14,y:-3},{x:-9,y:5},{x:-1,y:-6},{x:7,y:5},{x:14,y:-2},{x:0,y:1},{x:-12,y:-10},{x:5,y:10},{x:10,y:-10}];
export function bodyArcPaths(seed:number,clock:number,headless=false,lostLegs:readonly number[]=[]){
 const r=rng(seed^Math.imul(Math.floor(clock*24)+1,15485863)),ends=anchors.filter((_,i)=>!(headless&&i===4)&&!(i===6&&lostLegs.includes(5))&&!(i===7&&lostLegs.includes(6))&&!(i===8&&lostLegs.includes(3)));
 const arcs:Point[][]=[];
 for(let j=0;j<3;j++){
  const a=ends[Math.floor(r()*ends.length)],b=ends[Math.floor(r()*ends.length)];if(a===b)continue;
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),n=Math.max(3,Math.min(7,Math.ceil(d/4))),points:Point[]=[a];
  for(let i=1;i<n;i++){const u=i/n,offset=(r()-.5)*7;points.push({x:a.x+dx*u-dy/d*offset,y:a.y+dy*u+dx/d*offset});}points.push(b);arcs.push(points);
  if(j===0){const root=points[Math.floor(points.length/2)],end={x:root.x+(r()-.5)*8,y:root.y+(r()<.5?-1:1)*(4+r()*5)};arcs.push([root,{x:(root.x+end.x)/2+(r()-.5)*3,y:(root.y+end.y)/2},end]);}
 }
 return arcs;
}
export function paintBodyElectric(c:ArtContext,e:ElectricState,headless:boolean,lostLegs:readonly number[]){
 const power=electricPower(e);if(power<=0)return;
 const arcs=bodyArcPaths(e.seed,e.clock,headless,lostLegs),flicker=.72+.28*Math.abs(Math.sin(e.clock*73+e.seed));
 c.save();c.lineCap='round';c.lineJoin='round';
 for(const [width,color,alpha] of [[3.1,'#315dff',.27],[1.55,'#55bfff',.85],[.62,'#f0fcff',1]] as const){
  c.globalAlpha=power*flicker*alpha;c.strokeStyle=color;c.lineWidth=width;c.beginPath();
  for(const arc of arcs){c.moveTo(arc[0].x,arc[0].y);for(let i=1;i<arc.length;i++)c.lineTo(arc[i].x,arc[i].y);}c.stroke();
 }
 c.restore();
}
