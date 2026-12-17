import {passageWidth,traits} from './creatures.ts';
import type { Bug } from './bugs.ts';
import type { Outlet, ThroughCoverage } from './through-coverage.ts';
import { infestationConfig } from './infestation-config.ts';

const c = infestationConfig.escape;
type Range = readonly [number, number];
const sample = ([a,b]: Range, random: () => number) => a + (b-a)*random();

export type Escape = {
  state: 'seeking' | 'entering' | 'hidden';
  outlet: Outlet;
  revision: number;
  remaining: number;
  forced?: boolean;
};
export function population(bugs: Bug[]) {
  let surface=0, hidden=0, entering=0, emerging=0, forced=0, seeking=0;
  for (const b of bugs) {
    if (b.dead) continue;
    if (b.escape?.state==='hidden') {
      hidden++;
      if (b.escape.forced) forced++;
    } else if (b.escape?.state==='entering') entering++;
    else if (b.emergence) emerging++;
    else {
      surface++;
      if (b.escape) seeking++;
    }
  }
  return {surface, hidden, entering, emerging, seeking, forced, total:surface+hidden+entering+emerging};
}

export function chance(b: Bug, capacity: number) {
  if ((b.burn?.remaining??0)>0) return c.chance.burning;
  const dose = Math.max(b.thermal??0,b.acidDamage??0,b.electric?.dose??0);
  if (capacity<c.severeCapacity || dose>=c.severeDose || Number.isFinite(b.injury?.remaining)) return c.chance.severe;
  if (b.injury || dose>0) return c.chance.light;
  return b.flee>0 ? c.chance.scared : c.chance.normal;
}

export function cooldown(b: Bug, random=Math.random) {
  b.escape=undefined;
  b.alarm=false;
  b.decision=b.rest=sample(c.cooldown,random);
}

export function panic(b: Bug, angle: number) {
  b.escapeAngle=angle;
  b.flee=infestationConfig.emergence.panic;
  b.fear=1;
  b.pause=0;
}

// Include the longest animated toe and silverfish tail filaments.
export const trailingReach=(b:Bug)=>traits(b).id==='silverfish'?.90:c.tail;

// Stage on the open side, facing the underside of the board. Keep the existing
// injured/healthy gait and speed, modifying only heading and travel distance.
export function seek(b: Bug, dt: number, speed: number, scale: number, height: number) {
  const task=b.escape!;
  const p=task.outlet, nx=Math.cos(p.angle), ny=Math.sin(p.angle);
  const x=(p.lipX??p.x)*scale, y=(p.lipY??p.y)*scale;
  const dx=x+nx*b.antenna*b.size-b.x, dy=y+ny*b.antenna*b.size-b.y;
  const distance=Math.hypot(dx,dy);
  const aim=distance>c.reach ? Math.atan2(dy,dx) : p.angle+Math.PI;
  const difference=Math.atan2(Math.sin(aim-b.angle),Math.cos(aim-b.angle));
  const turn=c.turnRate*dt;
  b.angle+=Math.max(-turn,Math.min(turn,difference));
  if (distance>c.reach) {
    const step=Math.min(distance,speed*dt*Math.max(0,Math.cos(difference)));
    b.x+=dx*step/distance;
    b.y+=dy*step/distance;
    return;
  }
  if (Math.abs(difference)>c.alignment || y<0 || y>height) return;
  b.angle=p.angle+Math.PI;
  task.state='entering';
  const [min,max]=c.duration;
  const duration=traits(b).passage*Math.min(max,min+(max-min)*(b.size/c.sizeReference+1-Math.min(1,speed/c.speedReference))/2);
  b.emergence={x,y,nx,ny,age:0,duration};
}

export function enter(b: Bug, dt: number, random=Math.random) {
  const e=b.emergence!;
  e.age+=dt;
  const distance=(b.antenna-(b.antenna+trailingReach(b))*Math.min(1,e.age/e.duration))*b.size;
  b.x=e.x+e.nx*distance;
  b.y=e.y+e.ny*distance;
  if (e.age>=e.duration) {
    b.emergence=undefined;
    b.escape!.state='hidden';
    b.escape!.remaining=sample(c.hidden,random);
  }
}

// Reservations live on the same insect as its health, so death and Reset
// cannot strand a separate timer or create a duplicate in the birth queue.
export function decide(bugs: Bug[], coverage: ThroughCoverage, dt: number, scale: number,
  capacity: (b:Bug)=>number, emerge: (b:Bug,x:number,y:number,angle:number,heading?:number)=>void, random=Math.random) {
  if (!coverage.count && !coverage.complete && !bugs.some(b=>b.escape)) return;
  const counts=population(bugs);
  const limit=Math.min(counts.total-c.minSurface,Math.max(1,Math.floor(counts.total*c.share)));
  let slots=limit-counts.hidden-counts.entering-counts.seeking;
  let deficit=Math.max(0,c.minSurface-counts.surface-counts.emerging);
  const occupied: Outlet[]=[];
  for (const b of bugs) if (b.escape && !b.dead) occupied.push(b.escape.outlet);
  let index=0;
  for (const b of bugs) {
    if (b.dead) continue;
    const task=b.escape;
    const width=passageWidth(b)*c.bodyWidth/scale;
    if (task?.state==='hidden') {
      if (coverage.complete && !task.forced) {
        task.forced=true;
        task.remaining=index++*Math.min(c.forcedSpacing,c.forcedSpread/Math.max(1,counts.hidden-1));
      }
      task.remaining-=dt;
      if (task.remaining>0 && (task.forced || (!deficit && slots>=0))) continue;
      const exit=task.forced ? coverage.lastRefuge(random)??task.outlet :
        coverage.refuge(b.x/scale,b.y/scale,width,occupied,random,true,
          random()<c.originalChance?task.outlet:undefined) ??
        (coverage.fraction>=infestationConfig.cleanupFrom ? coverage.lastRefuge(random)??task.outlet : undefined);
      if (!exit) { task.remaining=c.retry; continue; }
      b.escape=undefined;
      const heading=(exit.heading??exit.angle)+(random()-.5)*(task.forced?c.fan:infestationConfig.outlet.aimSpread);
      emerge(b,(exit.lipX??exit.x)*scale,(exit.lipY??exit.y)*scale,exit.angle,heading);
      occupied.push(exit);
      deficit=Math.max(0,deficit-1);
      slots++;
      continue;
    }
    if (task) {
      const invalid=task.revision!==coverage.revision && !coverage.validRefuge(task.outlet,width);
      if (coverage.complete || invalid || slots<0) {
        if (b.emergence) {
          // Back out along the same plane and at the same depth. Turning
          // the body around here would expose the hidden half in one frame.
          const e=b.emergence;
          e.reverse=true;
          panic(b,task.outlet.angle);
        } else if (!coverage.complete && slots>=0) {
          const next=coverage.refuge(b.x/scale,b.y/scale,width,occupied,random,false,undefined,b.size*b.antenna/scale);
          if (next) { task.outlet=next; task.revision=coverage.revision; occupied.push(next); continue; }
          panic(b,b.angle);
        } else panic(b,b.angle);
        cooldown(b,random);
        slots++;
      } else task.revision=coverage.revision;
      continue;
    }
    if (b.emergence || b.air || (b.cold??0)>=.92 || (b.electric?.stun??0)>0 || !coverage.count || coverage.complete) continue;
    b.rest=Math.max(0,(b.rest??0)-dt);
    b.decision=(b.decision??sample(c.decision,random))-dt;
    if (b.rest>0 || (!b.alarm && b.decision>0)) continue;
    b.alarm=false;
    b.rest=c.alarmCooldown;
    b.decision=sample(c.decision,random);
    if (slots<=0 || random()>=chance(b,capacity(b))*traits(b).escape) continue;
    const outlet=coverage.refuge(b.x/scale,b.y/scale,width,occupied,random,false,undefined,b.size*b.antenna/scale);
    if (!outlet) continue;
    b.escape={state:'seeking',outlet,revision:coverage.revision,remaining:0};
    b.pause=0;
    occupied.push(outlet);
    slots--;
  }
}
