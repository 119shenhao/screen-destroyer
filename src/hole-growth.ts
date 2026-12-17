import {spawnBug,squeezePose,type Bug} from './bugs.ts';
import {passageWidth,roach,type Species} from './creatures.ts';
import {infestationConfig} from './infestation-config.ts';
import type {Mouth,Outlet,ThroughCoverage} from './through-coverage.ts';

const {growth:c,minimumWidths:widths}=infestationConfig;
const sample=([a,b]:readonly number[],random:()=>number)=>a+(b-a)*random();
type Work={bug:Bug,lip:Outlet,x:number,y:number,started:number,revision:number,beat:number,cycle:number,span:number};
type Timer={level:number,due:number,duration:number,work?:Work};
type Effects={
  admit(b:Bug,x:number,y:number,angle:number):void;
  chip(x:number,y:number,angle:number,final:boolean,bug:Bug):void;
  strain?(bug:Bug):void;
  cancel?(bug:Bug):void;
};

// Select the actual individual (including role, shape and flexibility)
// before reserving space. Only register that individual on admission.
export function prepareBody(band:number,species:Species=roach,palette?:number){
  const bug=spawnBug(390,844,band,palette,{x:0,y:0},species);
  return {bug,span:passageWidth(bug)*infestationConfig.escape.bodyWidth};
}

function closest(m:Mouth,w:Work,coverage:ThroughCoverage,width:number){
  let best:Outlet|undefined,distance=Infinity;
  for(const p of m.edges){
    const d=Math.hypot(p.x-w.lip.x,p.y-w.lip.y);
    if(d<distance&&coverage.admits(p,width)){distance=d;best=p;}
  }
  return best;
}

function finish(w:Work,coverage:ThroughCoverage,scale:number,m?:Mouth){
  const b=w.bug,e=b.emergence;
  if(!e||b.dead)return;
  e.squeezing=false;e.compression=0;
  if(coverage.complete||b.air)return;
  const p=m&&closest(m,w,coverage,w.span);
  if(p){
    e.x=p.lipX!*scale;e.y=p.lipY!*scale;
    e.nx=Math.cos(p.angle);e.ny=Math.sin(p.angle);b.angle=p.angle;
  }else{
    // Cancellation preserves the live insect, its wounds and identity.
    // Return through the existing hidden/forced-return queue.
    b.emergence=undefined;
    b.escape={state:'hidden',remaining:c.retry,outlet:w.lip,revision:coverage.revision};
  }
}

export class HoleGrowth {
  private timers=new Map<number,Timer>();
  private revision=-1;
  locked=false;
  private working=0;
  private cleanup=false;
  private nextStart=0;
  get active(){return this.working;}
  get pending(){return this.timers.size;}
  reset(){this.working=0;this.cleanup=false;this.nextStart=0;this.locked=false;this.timers.clear();this.revision=-1;}

  private reconcile(t:number,coverage:ThroughCoverage,scale:number,random:()=>number,fx:Effects,completed?:Work){
    if(this.revision===coverage.revision)return;
    this.revision=coverage.revision;
    const mouths=coverage.mouths;
    if(mouths.filter(m=>m.level===widths.length).length>=c.cap)this.locked=true;
    const current=new Map(mouths.map(m=>[m.id,m]));
    if(coverage.complete||coverage.fraction>=infestationConfig.cleanupFrom)this.cleanup=true;
    const stop=this.locked||this.cleanup||!c.enabled;
    for(const [id,timer] of this.timers){
      const m=current.get(id),w=timer.work;
      if(stop||!m||m.level!==timer.level||w&&coverage.mouthAt(w.x,w.y)!==m){
        if(w){this.working--;if(w!==completed)fx.cancel?.(w.bug);finish(w,coverage,scale,coverage.mouthAt(w.x,w.y));}
        this.timers.delete(id);
      }
    }
    if(stop)return;
    for(const m of mouths){
      if(!m.level||m.level>=widths.length||this.timers.has(m.id))continue;
      const duration=sample(c.action,random);
      this.timers.set(m.id,{level:m.level,duration,due:t+sample(c.stages[m.level-1],random)-duration});
    }
  }

  tick(t:number,coverage:ThroughCoverage,scale:number,random:()=>number,fx:Effects){
    if(this.locked||this.cleanup)return;
    this.reconcile(t,coverage,scale,random,fx);
    if(this.cleanup)return;
    for(const [id,timer] of this.timers){
      if(!timer.work&&t<timer.due)continue;
      const target=timer.level+c.step,from=widths[timer.level-1],to=widths[target-1];
      if(!timer.work){
        if(this.active>=c.concurrent||t<this.nextStart)continue;
        const lip=coverage.mouths.find(m=>m.id===id)?.best;
        let body=prepareBody(target-1);
        for(let i=1;i<c.attempts&&body.span>to;i++)body=prepareBody(target-1);
        if(!lip||body.span>to){timer.due=t+c.retry;continue;}
        const x=lip.lipX!+Math.cos(lip.angle)*from/2,y=lip.lipY!+Math.sin(lip.angle)*from/2;
        body.bug.birth='expansion';
        fx.admit(body.bug,lip.lipX!*scale,lip.lipY!*scale,lip.angle);
        this.working++;
        // Only successful starts consume the global simulation-time interval.
        // Completion, interruption and geometry changes must not reset it.
        this.nextStart=t+sample(c.startInterval,random);
        timer.work={...body,x,y,lip,started:t,revision:coverage.revision,beat:0,cycle:0};
      }
      const w=timer.work,b=w.bug;
      if(b.dead||!b.emergence||b.air||b.electric?.stun||(b.cold??0)>=.92){
        fx.cancel?.(b);
        finish(w,coverage,scale);
        this.working--;timer.work=undefined;timer.due=t+sample(c.stages[timer.level-1],random)-timer.duration;
        continue;
      }
      const age=t-w.started,u=Math.min(1,age/timer.duration);
      const beat=Math.floor(u*c.beats),cycle=Math.floor(age*c.struggleHz);
      const push=cycle>w.cycle;w.cycle=cycle;
      let chipped=false;
      if(beat>w.beat){
        w.beat=beat;
        const final=beat===c.beats;
        const r=(from+(to+c.clearance-from)*beat/c.beats)/2;
        const points=Array.from({length:c.facets},(_,i):[number,number]=>{
          const a=i*Math.PI*2/c.facets,d=r+(i%2)*c.clearance/6;
          return [w.x+d*Math.cos(a),w.y+d*Math.sin(a)];
        });
        if(coverage.widen(w.x,w.y,points,target,final)){
          chipped=true;fx.chip(w.lip.lipX!,w.lip.lipY!,w.lip.angle,final,b);
          this.reconcile(t,coverage,scale,random,fx,final?w:undefined);
          if(this.locked||this.cleanup)return;
          if(this.timers.get(id)!==timer)continue;
        }else if(final){
          fx.cancel?.(b);
          finish(w,coverage,scale);
          this.working--;timer.work=undefined;timer.due=t+c.retry;
          continue;
        }
      }
      if(w.revision!==coverage.revision){
        const m=coverage.mouthAt(w.x,w.y);
        if(m)w.lip=closest(m,w,coverage,from)??w.lip;
        w.revision=coverage.revision;
      }
      squeezePose(b,w.lip.lipX!*scale,w.lip.lipY!*scale,w.lip.angle,u,age);
      // Same phase as squeezePose's compression crest. Never catch up missed cycles.
      if(push&&!chipped&&u<1)fx.strain?.(b);
    }
  }
}
