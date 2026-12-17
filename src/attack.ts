import type { MaterialRequest } from './material-dose.ts';
import type { Bug, BurnContact, BugScene } from './bugs.ts';
import type { DeathCause } from './bug-death.ts';
import { gameTime } from './game-clock.ts';
import {materialProfiler as mp} from './material-profiler.ts';

export const responses = {
  hammer:['blunt'],smg:['pierce'],shotgun:['pierce'],drill:['drilling'],saw:['cut'],
  laser:['ablation'],flamethrower:['heat'],freeze:['cold'],acid:['corrosion'],
  bomb:['blast','blunt'],tesla:['shock'],fire:['heat'],creature:['bite'],
} as const;
export type Source=keyof typeof responses;
type Point={x:number;y:number};
export type Attack =
 | (Point & {source:'hammer'|'smg'|'shotgun'|'drill'|'saw'|'tesla'|'bomb'})
 | (Point & {source:'laser'|'flamethrower'|'freeze'|'acid';radius:number;amount:number})
 | {source:'fire';sources:readonly BurnContact[];amount:number}
 | {source:'creature';attacker:Bug;target:Bug;amount:number;reach:number;toxin:number;competition?:boolean};
export type Origin={generation:number;id:number;time:number;source:Source};
export type Fatality={target?:number;cause:DeathCause;origin?:Origin};
export type Result=Origin & {affected:number;blocked:boolean;deaths:Fatality[];components:readonly string[]};

export class DamageEngine {
 onMaterial?:(a:MaterialRequest)=>void;
 private serial=0;
 private scene:BugScene;
 private generation:()=>number;
 private time:()=>number;
 constructor(scene:BugScene,generation=()=>1,time=gameTime){
  this.scene=scene;this.generation=generation;this.time=time;
 }
 resolve(a:MaterialRequest):Origin & {applied:number};
 resolve(a:Attack,scale?:number,random?:()=>number):Result;
 resolve(a:Attack|MaterialRequest,scale=1,random=Math.random){
  if('material' in a){
   const {x,y,tool,surface,amount,limit,minimum}=a;
   const applied=a.material.absorb(x,y,tool,surface,amount,limit,minimum);
   if(surface<5&&(amount>0||minimum>0))this.onMaterial?.(a);
   return {generation:this.generation(),id:++this.serial,time:this.time(),source:a.source,applied};
  }

  const s=this.scene,source=a.source;
  const result:Result={generation:this.generation(),id:++this.serial,time:this.time(),source,
    affected:0,blocked:false,deaths:[],components:responses[source]};
  if(s.resolving)throw Error('Reentrant attack');
  s.resolving=result;
  try {
   switch(a.source){
    case 'fire':result.affected=s.burnSources(a.sources,a.amount);break;
    case 'tesla':result.affected=s.electrocute(a.x,a.y,scale);break;
    case 'bomb':result.affected=s.blast(a.x,a.y,scale,random);break;
    case 'laser':case 'flamethrower':case 'freeze':case 'acid':
     result.affected=s.field(a.source,a.x,a.y,a.radius,a.amount);break;
    case 'creature':result.affected=s.bite(a);break;
    default:{
     const profile=a.source==='saw'?'drill':a.source==='shotgun'?'smg':a.source;
     const strike=()=>s.strike(a.x,a.y,random,(profile==='smg'?4.5:profile==='drill'?6:13)*scale,profile);
     const hit=source==='shotgun'?mp.run('bug-hit',strike,()=> 'shotgun',true):strike();
     result.affected=Number(hit);
     // The existing shotgun volley also affects the background.
     result.blocked=hit&&source!=='shotgun';
    }
   }
   return result;
  } finally {s.resolving=undefined;}
 }
}
