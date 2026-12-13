import type {Source} from './attack.ts';
import type {ThroughCoverage} from './through-coverage.ts';

export const assistConfig = {
  enabled:true, threshold:5, start:10, end:20, low:0, high:1, radius:5.5,
  curve:(u:number)=>u,
  intervals: {hammer:0,smg:0,shotgun:0,bomb:0,drill:.5,saw:.5,laser:.5,
    flamethrower:.5,acid:.5,tesla:.5} as Partial<Record<Source,number>>,
};
export function chance(elapsed:number){
  const c=assistConfig;
  return elapsed<c.start?0:c.low+(c.high-c.low)*c.curve(Math.min(1,(elapsed-c.start)/(c.end-c.start)));
}

// Collect one real site per compound action. Continuous tools share a time
// window per source, including overlapping residue and flowing liquid.
export class HoleAssist {
  private last=0;
  private serial=0;
  private pending=new Map<unknown,{source:Source,x:number,y:number}>();
  private next=new Map<Source,number>();
  reset(t:number){
    this.last=t;this.serial=0;this.pending.clear();this.next.clear();
  }
  contact(source:Source,x:number,y:number,action?:object){
    const interval=assistConfig.intervals[source];
    if(interval===undefined)return;
    const key=interval?source:action??{};
    if(!this.pending.has(key))this.pending.set(key,{source,x,y});
  }
  observe(t:number,coverage:ThroughCoverage){
    if(this.serial!==coverage.created){this.last=t;this.serial=coverage.created;}
  }
  settle(t:number,coverage:ThroughCoverage,random:()=>number,open:(x:number,y:number,r:number)=>void){
    const c=assistConfig;
    this.observe(t,coverage);
    if(c.enabled&&!coverage.complete&&coverage.count<c.threshold&&t-this.last>=c.start){
      for(const {source,x,y} of this.pending.values()){
        const step=c.intervals[source]!;
        const due=this.next.get(source)??t;
        if(t+1e-8<due||!coverage.solidAt(x,y))continue;
        if(step)this.next.set(source,(t-due>=step?t:due)+step);
        const p=chance(t-this.last);
        if(p<=0||random()>=p)continue;
        open(x,y,c.radius);
        if(this.serial!==coverage.created){this.last=t;this.serial=coverage.created;break;}
        if(coverage.complete)break;
      }
    }
    this.pending.clear();
  }
}
