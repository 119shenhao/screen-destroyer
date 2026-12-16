import type {Bug} from './bugs.ts';
import type {Origin,Source} from './attack.ts';
import type {DeathCause} from './bug-death.ts';
import type {Species} from './creatures.ts';
import type {SoundBank} from './sound-bank.ts';
import {Bucket,bounded} from './voice-policy.ts';

// Resonance Hz, noise mix, pulse spacing ms, decay ms.
export const profiles={
 hammer:[155,.44,21,32],smg:[520,.69,9,13],shotgun:[280,.78,6,24],
 drill:[390,.41,4,32],saw:[215,.76,8,35],bomb:[108,.62,14,43],
 laser:[1550,.28,5,13],flamethrower:[860,.91,17,24],fire:[620,.94,23,29],
 freeze:[2630,.15,18,36],acid:[430,.3,26,32],tesla:[1920,.58,3,22],
 creature:[345,.47,12,20],remnant:[130,.72,11,15],brood:[240,.54,15,41],
 crawl:[700,.98,13,21],flight:[245,.16,7,45],
 struggle:[550,.84,14,19],unknown:[190,.5,19,24]
} as const;
type Tone=keyof typeof profiles;
export type Cue=`bug-${Tone}-${number}`;
const causes:Record<DeathCause,Tone>={electric:'tesla',blast:'bomb',gun:'smg',mechanical:'drill',
 hammer:'hammer',laser:'laser',acid:'acid',fire:'fire',competition:'creature',predation:'creature',unknown:'unknown'};
export function family(s?:Species){
 if(!s)return 1;
 if(s.motion==='fly')return 5;
 if(['slug','maggot','caterpillar'].includes(s.id)||s.motion==='wriggle'&&!s.segmented)return 0;
 if(s.segmented||s.id.includes('centipede')||s.id==='millipede')return 3;
 if(s.id==='spider')return 4;
 return s.shell>=1.18||['beetle','scorpion','pillbug'].includes(s.id)?2:1;
}
// Each variant combines shell transients and pitched tissue in one voice.
// The context copies mono PCM at its declared rate, even on 48 kHz hardware.
export function bugSamples(rate:number){
 const samples={} as Record<Cue,Float32Array[]>;
 let seed=177;
 for(const key of Object.keys(profiles) as Tone[]){
  const [hz,noise,period,decay]=profiles[key];
  for(let k=0;k<6;k++){
   const fatal=k>=3,hard=k%3;
   const data=new Float32Array(Math.round(rate*(fatal?.154:.082)));
   let low=0,phase=0;
   for(let i=0;i<data.length;i++){
    const t=1000*i/rate;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const white=seed/2147483648-1;
    low+=(white-low)*.13;
    const pulse=Math.exp(-(t%period)/2.7);
    const tail=fatal&&t>32?Math.exp(-(t-32)/31):0;
    phase+=2*Math.PI*hz/rate*(.54+.56*Math.exp(-t/23)+.21*pulse);
    const body=(1-noise)*Math.sin(phase)+noise*(low*1.65+white*.28);
    const crack=(white-low)*(.11+.25*hard)*pulse;
    const envelope=Math.exp(-t/decay);
    const x=(body+crack)*envelope+tail*(low+crack+.49*Math.sin(t*.68+phase*.12));
    data[i]=bounded(x,-1,1)*Math.min(1,t/1.2,(data.length-i-1)/(.006*rate));
   }
   samples[`bug-${key}-${k}`]=[data];
  }
 }
 return samples;
}
type Outcome='hit'|'death'|'remnant'|'brood'|'struggle';
export type Feedback=(b:Bug,outcome:Outcome,source:Source|undefined,strength:number,origin?:Origin,delta?:readonly number[])=>void;
type Event=Readonly<{generation?:number;attack?:number;target?:number;species?:string;size:number;
 family:number;tone:Tone;strength:number;limb:boolean;cause?:DeathCause;time:number;frozen:boolean;burning:boolean;terminal:boolean}>;
const pitches=[1.3,1.15,1,.88,.75],levels=[.45,.58,.72,.86,1];
const colour=[.85,1,1.13,.92,1.19,1.34],shell=[0,1,2,2,0,1];
const windowMs=50;
export class BugMixer{
 private bank:SoundBank;
 enabled=true;
 private due=0;
 private seed=17;
 private next=new Map<Tone,number>();
 private buckets=[new Bucket<Event>(3,e=>e.size),new Bucket<Event>(4,e=>e.strength*100+e.size),new Bucket<Event>(1,e=>e.tone==='brood'?1000:e.size)];
 private merged=[0,0,0];
 private peak=0;
 private ambientAt=0;
 // One sparse shared cue from the existing movement pass. Never queue ambience.
 ambient=(flying:boolean)=>{
  if(!this.enabled||!this.bank.ready||this.bank.limit<12||this.due)return;
  const now=performance.now();
  if(!this.ambientAt){this.ambientAt=now+3000;return;}
  if(now<this.ambientAt)return;
  this.ambientAt=now+(flying?4300:6200);
  this.bank.contact(flying?'bug-flight-0':'bug-crawl-1',flying?.026:.04,1,5);
 };
 constructor(bank:SoundBank){this.bank=bank;bank.onDiscard=()=>this.clear();}
 private clear(){this.ambientAt=0;this.due=0;this.next.clear();for(const b of this.buckets)b.clear();}
 snapshot(){return {peakCandidates:this.peak,candidates:this.buckets.reduce((n,b)=>n+b.items.length,0),merged:[...this.merged]};}
 feedback:Feedback=(b,outcome,source,strength,origin,delta)=>{
  if(!this.enabled||!this.bank.ready)return;
  const death=outcome==='death',cause=death?b.deathCause:undefined;
  const index=death?0:outcome==='brood'||outcome==='struggle'||source==='fire'&&outcome==='hit'?2:1;
  if(index===2&&this.bank.limit<12)return;
  const tone=outcome==='hit'||death?source??(cause?causes[cause]:'unknown'):outcome;
  const bucket=this.buckets[index];
  if(bucket.items.length===3&&death&&bucket.items[2].size>=b.size){bucket.count++;return;}
  if(index===1&&bucket.items.length===4){
   const last=bucket.items[3];
   if(last.strength*100+last.size>=strength*100+b.size){bucket.count++;return;}
  }
  const time=performance.now();
  if(!this.due)this.due=time+windowMs;
  let limb=false;
  if(delta&&b.species){
   const body=Math.max(delta[0],delta[1],delta[2]);
   for(const j of b.species.limbs)if(delta[j]>body){limb=true;break;}
  }
  bucket.add({generation:origin?.generation,attack:origin?.id,target:b.id,species:b.species?.id,size:b.size,
   family:family(b.species),tone,strength:bounded(strength,0,1),limb,cause,time,frozen:(b.cold??0)>=.92,burning:!!b.burn?.remaining,terminal:Number.isFinite(b.injury?.remaining)});
  this.peak=Math.max(this.peak,this.buckets[0].items.length+this.buckets[1].items.length+this.buckets[2].items.length);
 };
 frame(now:number){
  this.bank.frame(now);
  if(!this.due||now<this.due)return;
  if(!this.enabled||!this.bank.ready||now-this.due>200){this.clear();return;}
  this.due=0;
  for(let i=0;i<3;i++){
   const bucket=this.buckets[i];
   const cap=this.bank.limit===12?(i===0?3:4):i===2?0:this.bank.limit===8?2:1;
   let n=0;
   for(const e of bucket.items){
    if(n>=cap)break;
    if(i&&now<(this.next.get(e.tone)??0))continue;
    if(i)this.next.set(e.tone,now+(i===2?220:85));
    const band=bounded(Math.round((e.size-20)/6.5),0,4);
    const hard=e.frozen?2:e.limb?0:shell[e.family];
    const jitter=(this.seed=(this.seed*16807)%2147483647)/2147483647;
    const rate=pitches[band]*colour[e.family]*(e.frozen?1.36:e.limb?1.18:e.burning?.93:1)*(.96+.08*jitter);
    const gain=levels[band]*(i===0?.31:i===2?.105:.1+.13*e.strength)*(e.terminal&&i===1?1.1:1);
    this.bank.contact(`bug-${e.tone}-${hard+(i===0?3:0)}`,gain*(1-.08*jitter)/Math.sqrt(n+1),rate,i===0?2:i===1?3:4);
    n++;
   }
   this.merged[i]+=bucket.count-n;bucket.clear();
  }
 }
}
