import type {Bug} from './bugs.ts';
import {traits} from './creatures.ts';

export const height=(b:Bug)=>(b.air?.z??0)+(b.hover??0);
export const reachable=(a:Bug,b:Bug)=>Math.abs(height(a)-height(b))<=Math.max(7,a.size*.26);
export function wingHealth(b:Bug){
 const n=traits(b).wings??0;
 if(!n)return 1;
 let total=0;
 for(let i=9;i<9+n;i++)total+=Math.max(0,1-(b.damage?.[i]??0)/.82);
 return total/n;
}
export function stingHealth(b:Bug){
 const d=traits(b);
 return d.sting?Math.max(0,1-(b.damage?.[d.zones.length-1]??0)/.82)*(1-(b.damage?.[2]??0)):1;
}
export function fly(b:Bug,dt:number){
 const d=traits(b),health=wingHealth(b),z=b.hover??0;
 if(b.air||b.emergence||b.dead){b.hover=0;return;}
 if(health<=.5||b.electric?.stun||(b.cold??0)>.7||b.injury?.headless){
  if(z>0){
   b.air={z:z/.78,vz:0,vx:20*Math.cos(b.angle),vy:20*Math.sin(b.angle),spin:1,roll:0,bounces:1};
   b.hover=0;
  }
  return;
 }
 const t=b.flightTime=(b.flightTime??b.phase)+dt;
 const prey=b.mind?.state==='pursue'?b.mind.target:undefined;
 const ceiling=(d.ceiling??0)*health;
 const goal=b.escape||b.held?0:prey?Math.min(ceiling,height(prey)):
  ceiling*Math.max(0,.55+.6*Math.sin(t*1.8));
 const delta=goal-z;
 b.hover=z+Math.sign(delta)*Math.min(Math.abs(delta),dt*(prey||b.escape?112:51)*health);
 if(!b.escape&&!prey&&!b.held){
  b.angle+=dt*(Math.sin(t*7)*(d.id==='mosquito'?6:2)+(1-health)*4);
  if(Math.sin(t*3)>.95)b.pause=.09;
 }
}
