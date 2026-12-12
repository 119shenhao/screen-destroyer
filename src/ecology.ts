import {reachable,stingHealth,wingHealth} from './flight.ts';
import {traits,roach} from './creatures.ts';
import type {Bug} from './bugs.ts';
import type {DamageEngine} from './attack.ts';

export type Instinct={
 tactic:'prey'|'ambush'|'pursue'|'pack'|'guard';
 prey:readonly string[]; power:number; venom:number; interval:number; sense:number;
};
export type Mind={
 state:'wander'|'guard'|'gather'|'wait'|'pursue'|'retaliate'|'flee'|'attack';
 target?:Bug; threat?:Bug; relayed?:boolean; threatTime:number; cooldown:number; hunger:number;
};
export const vulnerable=(b:Bug)=>!b.dead&&!b.air&&!b.emergence&&!b.escape;
export const allies=(a:Bug,b:Bug)=>a.team!==undefined&&a.team===b.team;
const reachableCeiling=(b:Bug,q:Bug)=>(q.hover??0)<=(traits(b).ceiling??0)*wingHealth(b)+Math.max(7,b.size*.26);
const colonies=new Set(['ant','termite','fire_ant']);
export function rivals(a:Bug,b:Bug){
 const x=traits(a).id,y=traits(b).id;
 return !allies(a,b)&&x!==y&&colonies.has(x)&&colonies.has(y);
}
const smallPrey:Record<string,readonly string[]>={
 dragonfly:['wasp'],ant:['bed_bug'],earwig:['ant','termite','bed_bug'],wasp:['termite'],fire_ant:['cricket'],
 spider:['fire_ant'],centipede:['fire_ant'],house_centipede:['fire_ant']
};
export function hunts(a:Bug,b:Bug){
 if(a===b||allies(a,b))return false;
 if(a.team!==undefined&&b.team!==undefined)return true;
 if((traits(b).spiral||traits(b).role&&traits(a).id==='scorpion')&&b.size>a.size*1.55)return false;
 if(smallPrey[traits(a).id]?.includes(traits(b).id)&&b.size>a.size*.8)return false;
 return traits(a).instinct.prey.includes(traits(b).id);
}
export function mind(b:Bug):Mind{
 return b.mind??={state:'wander',threatTime:0,cooldown:0,hunger:.65};
}
export function retaliation(b:Bug,attacker:Bug){
 const m=mind(b);m.threat=attacker;m.threatTime=2.4;m.relayed=false;
}
export function gripPower(b:Bug){
 const d=traits(b);
 if(!d.grip)return 1;
 const keys=d.grip==='arms'?[d.left[0],d.right[0]]:[d.zones.length-2,d.zones.length-1];
 return keys.reduce((sum,k)=>sum+Math.max(0,1-(b.damage?.[k]??0)/.82),0)/2;
}
export function updateHold(b:Bug,dt:number){
 b.strike=Math.max(0,(b.strike??0)-dt);
 const hold=b.held;
 if(!hold)return;
 const a=hold.by;
 hold.left-=dt*(1+Math.abs(Math.sin(b.phase))*.35);
 if(hold.left<=0||!vulnerable(a)||!vulnerable(b)||allies(a,b)||a.electric?.stun||
   (a.cold??0)>=.92||a.burn?.remaining||a.injury?.headless||(a.wounds??0)>.6||
   gripPower(a)<.55||Math.hypot(a.x-b.x,a.y-b.y)>(a.size+b.size)*.56||
   Math.abs((a.hover??0)-(b.hover??0))>10)b.held=undefined;
}
// Seconds, distance relative to body sizes. No surface or injury writes.
const supportRadiusSquared=55**2;
const scent={duration:1,cooldown:8,range:.74};
const cell=112;
const key=(x:number,y:number)=>x+y*65536;
export class Ecology {
 private elapsed=0;
 private bins=new Map<number,Bug[]>();
 attacks=0;
 reset(){this.elapsed=this.attacks=0;this.bins.clear();}
 step(bugs:Bug[],dt:number,engine:DamageEngine,capacity:(b:Bug)=>number,random:()=>number=Math.random){
  this.elapsed+=dt;
  if(this.elapsed<.12)return;
  const step=this.elapsed;this.elapsed=0;
  if(!bugs.some(b=>traits(b)!==roach||b.team!==undefined||b.mind))return;
  this.bins.clear();
  for(const b of bugs)if(vulnerable(b)){
   const k=key(Math.floor(b.x/cell),Math.floor(b.y/cell));
   let group=this.bins.get(k);
   if(!group)this.bins.set(k,group=[]);
   group.push(b);
  }
  for(const b of bugs){
   if(b.dead)continue;
   const m=mind(b),def=traits(b),rule=def.instinct;
   b.scentWait=Math.max(0,(b.scentWait??0)-step);
   b.repelled=Math.max(0,(b.repelled??0)-step);
   m.cooldown=Math.max(0,m.cooldown-step);
   m.hunger=Math.min(1,m.hunger+step*.06);
   m.threatTime-=step;
   if(m.threatTime<=0||!m.threat||!vulnerable(m.threat)||allies(b,m.threat))m.threat=undefined;
   m.target=undefined;m.state='wander';
   if(!vulnerable(b)||(b.cold??0)>=.92||b.electric?.stun||b.burn?.remaining)continue;
   if(b.repelled){m.state='flee';continue;}
   if(def.id==='wasp'&&m.cooldown>.5)continue;
   const cx=Math.floor(b.x/cell),cy=Math.floor(b.y/cell);
   let best=Infinity,danger=Infinity,enemy:Bug|undefined,target:Bug|undefined;
   let supporters=0,opponents=0,worker:Bug|undefined,nearest=Infinity;
   const threats:Bug[]|undefined=def.role==='soldier'?[]:undefined;
   let released=false;
   for(let x=cx-1;x<=cx+1;x++)for(let y=cy-1;y<=cy+1;y++){
    const group=this.bins.get(key(x,y));if(!group)continue;
    for(const q of group){
     if(q===b||!vulnerable(q))continue;
     const d=(b.x-q.x)**2+(b.y-q.y)**2;
     if(d>rule.sense**2)continue;
     if(def.role&&traits(q).role==='worker'&&q.team===b.team&&d<nearest){
      worker=q;nearest=d;
     }
     if(traits(q)===def&&q.team===b.team&&d<supportRadiusSquared&&reachable(b,q)&&
       (q.cold??0)<.92&&!q.electric?.stun&&!q.burn?.remaining){
      if(rule.tactic==='pack'&&!q.injury?.headless){
       supporters++;
       if(def.id==='fire_ant'&&!m.threat&&q.mind?.threat&&!q.mind.relayed&&q.mind.threatTime>0&&
         !allies(b,q.mind.threat)&&vulnerable(q.mind.threat)&&Math.hypot(q.mind.threat.x-b.x,q.mind.threat.y-b.y)<55){
        m.relayed=true;m.threat=q.mind.threat;m.threatTime=Math.min(.6,q.mind.threatTime);
       }
      }
      if(def.id==='wasp'&&q.mind?.threat&&!q.mind.relayed&&q.mind.threatTime>0&&vulnerable(q.mind.threat)&&
        !allies(b,q.mind.threat)&&Math.hypot(q.mind.threat.x-b.x,q.mind.threat.y-b.y)<rule.sense){
       if(!m.threat){m.relayed=true;m.threat=q.mind.threat;m.threatTime=Math.min(.72,q.mind.threatTime);}
       if(m.threat===q.mind.threat)supporters=Math.min(2,supporters+1);
      }
     }
     if(allies(b,q))continue;
     if(!reachable(b,q)&&(!def.wings||wingHealth(b)<=.5||!reachableCeiling(b,q)))continue;
     const rival=rivals(b,q),prey=hunts(b,q),counter=m.threat===q;
     if(b.repellent&&!b.scentWait&&hunts(q,b)&&reachable(b,q)&&
       (q.cold??0)<.92&&!q.electric?.stun&&d<((b.size+q.size)*scent.range)**2){
      q.repelled=scent.duration;q.flee=Math.max(scent.duration,q.flee);
      q.escapeAngle=Math.atan2(q.y-b.y,q.x-b.x);q.fear=Math.max(.75,q.fear??0);
      mind(q).target=undefined;mind(q).state='flee';released=true;
     }
     // Count combatants at the same radius as support. Workers and
     // disabled insects cannot turn a nearby group into an attacking army.
     if(rival&&d<supportRadiusSquared&&traits(q).instinct.power>0&&
       (q.cold??0)<.92&&!q.electric?.stun&&!q.burn?.remaining&&!q.injury?.headless)opponents++;
     if(threats&&(rival||hunts(q,b)||traits(q).instinct.prey.includes('termite')))threats.push(q);
     if(prey&&def.grip&&((b.wounds??0)>.6||q.size>b.size*1.45)){
      if(d<danger){enemy=q;danger=d;}continue;
     }
     if((prey||counter||rival)&&rule.power>0){
      const score=counter?-1:d*(1+(q.wounds??0)*-.4);
      if(score<best){best=score;target=q;}
     }else if((rival||counter||hunts(q,b))&&d<danger){enemy=q;danger=d;}
    }
   }
   if(released)b.scentWait=scent.cooldown;
   let guarding=false;
   if(worker&&threats){
    let closest=50;
    for(const q of threats){
     if(!rivals(q,worker)&&!hunts(q,worker))continue;
     const distance=Math.hypot(worker.x-q.x,worker.y-q.y);
     if(distance<closest){target=q;closest=distance;guarding=true;}
    }
   }
   if(target&&(rivals(b,target)||guarding)&&((b.wounds??0)>.68||opponents>2*(supporters+1)+1||capacity(b)<.38)){
    enemy=target;target=undefined;
   }
   if(enemy&&(!target||capacity(b)<.45)){
    m.state='flee';m.target=enemy;
    b.escapeAngle=Math.atan2(b.y-enemy.y,b.x-enemy.x);
    if(b.flee<=0)b.alarm=true;
    b.flee=Math.max(.9,b.flee);b.fear=Math.max(.7,b.fear??0);
    continue;
   }
   if(!target){
    if(worker&&nearest>32**2){
     m.state=def.role==='soldier'?'guard':'gather';
     b.angle=Math.atan2(worker.y-b.y,worker.x-b.x);b.pause=0;
    }
    continue;
   }
   const competition=guarding||rivals(b,target)||!rule.prey.includes(traits(target).id);
   const counter=target===m.threat||competition;
   const dist=Math.hypot(target.x-b.x,target.y-b.y),reach=(b.size+target.size)*.43;
   if(!counter&&b.team===undefined&&(m.hunger<.24||rule.tactic==='guard'&&!rule.prey.includes(traits(target).id)&&dist>reach*1.3))continue;
   m.target=target;
   if(!counter&&rule.tactic==='ambush'&&dist>reach*2.1){m.state='wait';b.pause=.17;continue;}
   m.state=guarding?'guard':counter?'retaliate':'pursue';
   const dir=Math.atan2(target.y-b.y,target.x-b.x)+(def.grip==='forceps'&&dist<=reach?Math.PI:0),delta=dir-b.angle;
   const turn=step*10*(def.id==='house_centipede'?capacity(b):1);
   b.angle+=Math.max(-turn,Math.min(turn,Math.atan2(Math.sin(delta),Math.cos(delta))));
   b.pause=target.held?.by===b ? .18 : 0;b.untilPause=.35;
   if(!reachable(b,target)||dist>reach||m.cooldown>0||Math.cos(dir-b.angle)<.45)continue;
   const strength=rule.power*gripPower(b)*(def.sting||def.role?1-(b.damage?.[0]??0):1)*(.85+.3*random())*capacity(b)*Math.min(1.7,b.size/target.size)
    *(1+.16*Math.min(4,supporters))*(1-.55*(b.wounds??0));
   const r=engine.resolve({source:'creature',attacker:b,target,reach,amount:strength,competition,toxin:rule.venom*stingHealth(b)});
   if(r.affected){
    b.strike=.18;
    if(def.id==='wasp'){b.escapeAngle=dir+Math.PI;b.flee=.36;b.fear=.6;b.angle=dir+Math.PI;}
    if(def.grip&&!b.injury?.headless&&!target.dead&&!target.held&&!b.held&&target.size<=b.size*1.12&&gripPower(b)>=.55){
     target.held={by:b,left:1.6*gripPower(b)};
     b.pause=rule.interval;
    }
    this.attacks++;m.cooldown=rule.interval;m.state='attack';b.pause=Math.max(.12,b.pause);
    if(target.dead){if(!competition)m.hunger=0;m.target=undefined;}
   }
  }
 }
}
