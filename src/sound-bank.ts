// Reuse PCM and AudioBuffers. Only inexpensive source/gain nodes are created on impact.
import type {MenuCue} from './menu-audio';
import type {DrillSound} from './drill-audio';
import type {SawSound} from './saw-audio';
import type {LaserSound} from './laser-audio';
import type {GrowthSound} from './growth-audio';
export type SoundKind='coin'|'coin-count'|'shot'|'shot-glass'|'shotgun-blast'|'shotgun-glass'|'squash'|'hammer'|'hammer-glass'|'bomb-blast'|'tesla-arc'|MenuCue|DrillSound|SawSound|LaserSound|GrowthSound;
export type Samples=Record<SoundKind,Float32Array[]>;
type Voice={source:AudioBufferSourceNode;gain:GainNode;group?:object};
export class SoundBank{
 private ctx?:AudioContext;
 private output?:GainNode;
 private buffers=new Map<SoundKind,AudioBuffer[]>();
 private voices=new Set<Voice>();
 private loops=new Map<string,Voice & {kind:SoundKind}>();
 private samples:Samples;
 private rate:number;
 private report:(state:string)=>void;
 private pending?:{kind:SoundKind;volume:number;at:number};
 private enabled=true;
 private unlockAttemptAt=-Infinity;
 private started=0;
 constructor(samples:Samples,rate:number,report:(state:string)=>void=()=>{}){this.samples=samples;this.rate=rate;this.report=report;}
 get state(){return this.ctx?.state??'locked';}
 get played(){return this.started;}
 isLooping(slot:string){return this.loops.has(slot)&&this.enabled&&this.ctx?.state==='running';}
 get cached(){return Array.from(this.buffers.values()).reduce((n,b)=>n+b.length,0);}
 private ensure(){
  if(this.ctx&&this.ctx.state!=='closed')return this.ctx;
  const C=window.AudioContext??(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
  if(!C){this.report('unsupported');return;}
  const ctx=new C();this.ctx=ctx;this.buffers.clear();
  this.output=ctx.createGain();this.output.gain.value=this.enabled?1:0;this.output.connect(ctx.destination);
  for(const kind of Object.keys(this.samples) as SoundKind[]){
   this.buffers.set(kind,this.samples[kind].map(data=>{const b=ctx.createBuffer(1,data.length,this.rate);b.getChannelData(0).set(data);return b;}));
  }
  ctx.onstatechange=()=>{if(this.ctx===ctx){this.report(ctx.state);if(ctx.state==='running')this.flush();}};
  this.report(ctx.state);return ctx;
 }
 // Invoke in actual pointerup/touchend/click events; touch pointerdown alone is not activation on iOS.
 unlock(force=false){
  if(!this.enabled)return;
  try{
   const ctx=this.ensure();if(!ctx)return;
   if(ctx.state==='running'){this.flush();return;}
   const now=performance.now();if(!force&&now-this.unlockAttemptAt<120)return;this.unlockAttemptAt=now;
   void ctx.resume().then(()=>{if(this.ctx===ctx){this.report(ctx.state);this.flush();}}).catch(()=>this.report(ctx.state));
  }catch{this.report('error');}
 }
 private flush(){
  if(this.ctx?.state!=='running'||!this.enabled)return;
  const p=this.pending;this.pending=undefined;
  // No backlog of shots after a blocked context resumes.
  if(p&&performance.now()-p.at<450)this.play(p.kind,p.volume);
 }
 play(kind:SoundKind,volume=1,group?:object){
  if(!this.enabled)return;
  const ctx=this.ctx,output=this.output;
  if(!ctx||!output||ctx.state!=='running'){if(!group)this.pending={kind,volume,at:performance.now()};return;}
  const options=this.buffers.get(kind);if(!options?.length)return;
  if(this.voices.size>=12){const old=this.voices.values().next().value;if(old){this.voices.delete(old);try{old.source.stop();}catch{}old.source.disconnect();old.gain.disconnect();}}
  try{
   const source=ctx.createBufferSource(),gain=ctx.createGain();
   source.buffer=options[Math.floor(Math.random()*options.length)];
   gain.gain.value=Math.max(0,Math.min(1,volume));source.connect(gain).connect(output);
   const voice={source,gain,group};this.voices.add(voice);
   source.onended=()=>{this.voices.delete(voice);source.disconnect();gain.disconnect();};
   source.start();this.started++;
  }catch{this.report('error');}
 }
 // Event-synchronous cues are never queued or replayed after interruption.
 stopTagged(group?:object){
  for(const v of this.voices){
   if(!v.group||(group&&v.group!==group))continue;
   this.voices.delete(v);try{v.source.stop();}catch{}v.source.disconnect();v.gain.disconnect();
  }
 }
 loop(slot:string,kind:SoundKind,volume:number,speed=1){
  const ctx=this.ctx,output=this.output;if(!this.enabled||!ctx||!output||ctx.state!=='running')return;
  let v=this.loops.get(slot);
  if(v&&v.kind!==kind){this.stopLoop(slot);v=undefined;}
  if(!v){
   const options=this.buffers.get(kind);if(!options?.length)return;
   try{const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=options[0];source.loop=true;gain.gain.value=0;source.connect(gain).connect(output);
    v={source,gain,kind};this.loops.set(slot,v);source.onended=()=>{source.disconnect();gain.disconnect();};source.start();this.started++;
   }catch{this.report('error');return;}
  }
  v.gain.gain.setTargetAtTime(Math.max(0,Math.min(1,volume)),ctx.currentTime,.025);v.source.playbackRate.setTargetAtTime(Math.max(.3,speed),ctx.currentTime,.035);
 }
 stopLoop(slot:string){const v=this.loops.get(slot),ctx=this.ctx;if(!v)return;this.loops.delete(slot);
  try{const now=ctx?.currentTime??0;v.gain.gain.setTargetAtTime(0,now,.025);v.source.stop(now+.12);}catch{v.source.disconnect();v.gain.disconnect();}
 }
 mute(on:boolean){
  this.enabled=!on;this.pending=undefined;
  if(this.output)this.output.gain.value=on?0:1;
  if(on){for(const slot of this.loops.keys())this.stopLoop(slot);for(const v of this.voices){try{v.source.stop();}catch{}v.source.disconnect();v.gain.disconnect();}this.voices.clear();}
 }
}
