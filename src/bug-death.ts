// Ground-only terminal presentation. Death is counted by BugScene, never by animation.
export const DEATH_KINDS=['flip','side','crawl','spin','curl','drop'] as const;
export type DeathKind=typeof DEATH_KINDS[number];
export type DeathCause='fire'|'laser'|'electric'|'acid'|'gun'|'blast'|'mechanical'|'hammer'|'unknown'|'predation'|'competition';
const WEIGHTS:Record<DeathCause,readonly number[]>={
 competition:[1,4,1,2,2,3],predation:[1,4,1,2,2,3],fire:[4,1,4,1,4,1],laser:[1,4,1,1,1,5],electric:[5,5,0,1,2,1],acid:[2,1,5,1,5,1],gun:[1,4,0,1,1,5],blast:[5,4,0,2,1,3],mechanical:[2,4,1,1,2,4],hammer:[2,3,1,1,2,4],unknown:[3,3,3,3,3,3]
};
const DURATIONS:Record<DeathKind,readonly [number,number]>={flip:[1.5,3],side:[1,2],crawl:[1,3],spin:[1,2],curl:[.8,2],drop:[.3,1]};
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const smooth=(n:number)=>{n=clamp(n);return n*n*(3-2*n);};
export type DeathAnimation={kind:DeathKind;duration:number;seed:number;direction:number;turns:number;frozen:boolean};
export function chooseDeath(cause:DeathCause,random:()=>number=Math.random,frozen=false,capacity=1):DeathAnimation{
 const weights=WEIGHTS[cause].map((w,i)=>i===2||i===3?w*clamp(capacity):w);
 let n=clamp(random())*weights.reduce((a,b)=>a+b,0),kind:DeathKind='drop';
 for(let i=0;i<weights.length;i++){n-=weights[i];if(n<0){kind=DEATH_KINDS[i];break;}}
 if(frozen)kind='drop';
 const [min,max]=DURATIONS[kind];
 return {kind,duration:frozen?0:min+(max-min)*clamp(random()),seed:random()*97,direction:random()<.5?-1:1,turns:.5+random()*1.5,frozen};
}
export function deathPose(a:DeathAnimation,age:number){
 const u=a.duration>0?clamp(age/a.duration):1,active=u<1&&!a.frozen;
 const fade=active?Math.pow(1-u,1.6):0;
 const phase=age*32+a.seed;
 let roll=0,curl=.2,angle=0,travel=0;
 switch(a.kind){
 case 'flip':roll=Math.PI*smooth(u/.26);curl=.25+.45*smooth(u);break;
 case 'side':roll=a.direction*1.35*smooth(u/.23);curl=.45+.23*u;break;
 case 'crawl':travel=active?Math.pow(Math.max(0,1-u/.66),1.8):0;roll=a.direction*.9*smooth((u-.58)/.42);curl=.35+.35*u;break;
 case 'spin':angle=a.direction*a.turns*Math.PI*2*smooth(u/.7);travel=active?.16*Math.sin(Math.PI*clamp(u/.75)):0;roll=Math.PI*smooth((u-.67)/.33);curl=.25+.38*u;break;
 case 'curl':curl=.1+.86*smooth(u);roll=.35*a.direction*smooth(u);break;
 case 'drop':roll=a.frozen?0:.85*a.direction*smooth(u/.24);curl=a.frozen?.12:.45+.23*u;break;
 }
 const jitter=fade*(a.kind==='side'?.14:.065)*Math.sin(phase);
 return {u,activity:fade,roll:roll+jitter,angle,travel,curl,shake:fade*Math.sin(phase*1.13)*.75};
}
export function deathLimb(a:DeathAnimation,age:number,index:number){
 const p=deathPose(a,age),s=a.seed+index*2.399963;
 const gate=.35+.65*smooth((Math.sin(age*(6+index*.41)+s)+.55)/.8);
 const phase=age*(20+index*2.7)*(1-.32*p.u)+s;
 const activity=p.activity*gate;
 return {swing:activity*(Math.sin(phase)+.22*Math.sin(phase*1.7+s)),flex:activity*Math.sin(phase+.9),curl:p.curl};
}
export function advanceDeath(m:{x:number;y:number;angle:number;size:number;age:number;death?:DeathAnimation},previous:number,w:number,h:number){
 if(!m.death)return;
 const a=m.death,p=deathPose(a,m.age),q=deathPose(a,previous);
 m.angle+=p.angle-q.angle;
 const dt=Math.min(.05,Math.max(0,m.age-previous)),speed=34*m.size/36*p.travel;
 m.x=Math.max(0,Math.min(w,m.x+Math.cos(m.angle)*speed*dt));
 m.y=Math.max(0,Math.min(h,m.y+Math.sin(m.angle)*speed*dt));
}
