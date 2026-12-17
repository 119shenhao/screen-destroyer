// Read-only adapter for existing authoritative acid pools. No change to dose,
// lifetime, trajectories or insect contact. Visual tails are sampled at motion.
import {acidRunoffFade,ACID_POOL_LIFE,ACID_SETTLE_TIME} from '../acid-effects.ts';
export type AcidVisualPool={x:number;y:number;vx:number;vy:number;life:number;expires:number;born?:number;ox?:number;oy?:number;seed?:number};
type Tail={points:Float32Array;count:number;cursor:number;x:number;y:number};
const TRAIL=5;
export class AcidVisualBatch{
 readonly data:Float32Array;
 private tails=new WeakMap<AcidVisualPool,Tail>();
 count=0;
 constructor(maxPools:number){if(!Number.isInteger(maxPools)||maxPools<=0)throw Error('invalid pool capacity');this.data=new Float32Array(maxPools*(TRAIL+2)*5);}
 reset(){this.tails=new WeakMap();this.count=0;}
 update(pools:readonly AcidVisualPool[],t:number){
  this.count=0;
  const put=(x:number,y:number,rx:number,ry:number,m:number)=>{if(m<=0)return;const i=this.count*5;if(i+5>this.data.length)throw Error('acid visual capacity');this.data[i]=x;this.data[i+1]=y;this.data[i+2]=rx;this.data[i+3]=ry;this.data[i+4]=m;this.count++;};
  for(const p of pools){
   const fade=acidRunoffFade(p.life),age=Math.max(0,t-(p.born??p.expires-ACID_POOL_LIFE));if(fade<=0)continue;
   const seed=p.seed??p.expires*137,r=3.2+5.5*(.5+.5*Math.sin(seed*12.9898)),stretch=Math.min(2.3,1+Math.max(0,p.vy)/125);
   let tail=this.tails.get(p);if(!tail){tail={points:new Float32Array(TRAIL*2),count:0,cursor:0,x:p.x,y:p.y};this.tails.set(p,tail);}
   if(Math.hypot(p.x-tail.x,p.y-tail.y)>Math.max(2,r*.6)){tail.points[tail.cursor*2]=tail.x;tail.points[tail.cursor*2+1]=tail.y;tail.cursor=(tail.cursor+1)%TRAIL;tail.count=Math.min(TRAIL,tail.count+1);tail.x=p.x;tail.y=p.y;}
   put(p.x,p.y,r*1.65/Math.sqrt(stretch),r*1.65*Math.sqrt(stretch),.88*fade);
   for(let i=0;i<tail.count;i++){const k=(tail.cursor-1-i+TRAIL)%TRAIL,u=i/(TRAIL+1),rr=r*(1-u)*.85;put(tail.points[k*2],tail.points[k*2+1],rr*1.3,rr*1.8,.48*(1-u)*fade);}
   // Initial wet film uses the actual impact point; then fades into the flow.
   if(age<ACID_SETTLE_TIME&&p.ox!==undefined&&p.oy!==undefined)put(p.ox,p.oy,r*1.9,r*1.5,.48*fade*(1-age/ACID_SETTLE_TIME));
  }
  return this.count;
 }
}
