// Reuse PCM, compressed asset bytes and AudioBuffers. Only source/gain nodes are created on impact.
import type {MenuCue} from './menu-audio';
import type {DrillSound} from './drill-audio';
import type {SawSound} from './saw-audio';
import type {LaserSound} from './laser-audio';
import type {GrowthSound} from './growth-audio';
import {FrameBudget,limits,priority,bounded} from './voice-policy.ts';
import type {Cue} from './bug-audio.ts';
export type SoundKind=Cue|'coin'|'coin-count'|'shot'|'shot-glass'|'smg-case'|'shotgun-blast'|'shotgun-glass'|'shotgun-case'|'squash'|'hammer'|'hammer-glass'|'bomb-blast'|'tesla-arc'|MenuCue|DrillSound|SawSound|LaserSound|GrowthSound;
export type Samples=Record<Exclude<SoundKind,Cue|'squash'|'drill-bug'|'smg-case'|'shotgun-case'>,Float32Array[]> & Partial<Record<Cue|'squash'|'drill-bug'|'smg-case'|'shotgun-case',Float32Array[]>>;
export type SoundAssets=Partial<Record<SoundKind,readonly string[]>>;
type Voice={source:AudioBufferSourceNode;gain:GainNode;group?:object;kind:SoundKind;p:number;slot?:string;fading?:boolean};
export class SoundBank{
 private ctx?:AudioContext;
 private output?:GainNode;
 private buffers=new Map<SoundKind,AudioBuffer[]>();
 private voices=new Set<Voice>();
 private loops=new Map<string,Voice & {kind:SoundKind}>();
 private samples:Samples;
 private assets:SoundAssets;
 private assetBytes=new Map<string,Promise<ArrayBuffer|undefined>>();
 private rate:number;
 private report:(state:string)=>void;
 private pending?:{kind:SoundKind;volume:number;at:number;speed:number};
 private enabled=true;
 private backgrounded=false;
 private unlockAttemptAt=-Infinity;
 private started=0;
 constructor(samples:Samples,rate:number,report:(state:string)=>void=()=>{},assets:SoundAssets={}){this.samples=samples;this.rate=rate;this.report=report;this.assets=assets;}
 get state(){return this.backgrounded?'background':this.ctx?.state??'locked';}
 get clock(){return this.ctx?.currentTime??0;}
 get available(){return this.enabled&&!this.backgrounded;}
 onInterrupted?:()=>void;
 get played(){return this.started;}
 isLooping(slot:string){return this.loops.has(slot)&&this.enabled&&!this.backgrounded&&this.ctx?.state==='running';}
 get cached(){return Array.from(this.buffers.values()).reduce((n,b)=>n+b.length,0);}
 // A pending/completed download is shared by preload and every replacement context.
 private fetchAsset(url:string):Promise<ArrayBuffer|undefined>{
  const existing=this.assetBytes.get(url);if(existing)return existing;
  const pending=Promise.resolve().then(()=>fetch(url)).then(response=>{
   if(!response.ok)throw Error('Audio asset HTTP '+response.status);return response.arrayBuffer();
  }).catch(()=>{this.assetBytes.delete(url);console.warn('Audio asset could not be loaded:',url);return undefined;});
  this.assetBytes.set(url,pending);return pending;
 }
 async preloadAssets(kind?:SoundKind):Promise<void>{
  const urls=kind?(this.assets[kind]??[]):Object.values(this.assets).flat();
  await Promise.all(urls.map(url=>url&&this.fetchAsset(url)));
 }
 private decodeAssets(ctx:AudioContext){
  for(const kind of Object.keys(this.assets) as SoundKind[]){
   const urls=this.assets[kind]??[];
   void Promise.all(urls.map(async url=>{
    const bytes=await this.fetchAsset(url);
    if(!bytes||this.ctx!==ctx||ctx.state==='closed')return undefined;
    // decodeAudioData may detach its input; keep the cached compressed original intact.
    try{return await ctx.decodeAudioData(bytes.slice(0));}
    catch{if(this.ctx===ctx)console.warn('Audio asset could not be decoded:',url);return undefined;}
   })).then(decoded=>{
    if(this.ctx!==ctx||ctx.state==='closed')return;
    const available=decoded.filter((b):b is AudioBuffer=>b!==undefined);
    if(available.length)this.buffers.set(kind,available);
   });
  }
 }
 private ensure(){
  if(this.ctx&&this.ctx.state!=='closed')return this.ctx;
  if(this.ctx)this.resetContext();
  const C=window.AudioContext??(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
  if(!C){this.report('unsupported');return;}
  const ctx=new C();this.ctx=ctx;this.buffers.clear();
  this.output=ctx.createGain();this.output.gain.value=this.enabled?1:0;this.output.connect(ctx.destination);
  for(const kind of Object.keys(this.samples) as SoundKind[]){
   this.buffers.set(kind,(this.samples[kind]??[]).map(data=>{const b=ctx.createBuffer(1,data.length,this.rate);b.getChannelData(0).set(data);return b;}));
  }
  this.decodeAssets(ctx);
  ctx.onstatechange=()=>{if(this.ctx===ctx&&!this.backgrounded){this.report(ctx.state);if(ctx.state==='running')this.flush();else if(this.enabled)this.onInterrupted?.();}};
  this.report(ctx.state);return ctx;
 }
 // Native shells allow startup playback; real user gestures remain a browser/iOS fallback.
 unlock(force=false){
  if(!this.enabled||this.backgrounded)return;
  try{
   const ctx=this.ensure();if(!ctx)return;
   if(ctx.state==='running'){this.flush();return;}
   const now=performance.now();if(!force&&now-this.unlockAttemptAt<120)return;this.unlockAttemptAt=now;
   void ctx.resume().then(()=>{if(this.ctx===ctx&&!this.backgrounded){this.report(ctx.state);this.flush();}}).catch(()=>{if(this.ctx===ctx&&!this.backgrounded)this.report(ctx.state);});
  }catch{this.report('error');}
 }
 private flush(){
  if(this.ctx?.state!=='running'||!this.enabled||this.backgrounded)return;
  const p=this.pending;this.pending=undefined;
  // No backlog of shots after a blocked context resumes.
  if(p&&performance.now()-p.at<450)this.play(p.kind,p.volume,undefined,p.speed);
 }
 private budget=new FrameBudget();
 private peak=0;
 private counts=Array.from({length:7},()=>({played:0,rejected:0,stolen:0,merged:0}));
 private stats(p:number){return this.counts[p===1.5?6:p];}
 get limit(){return limits[this.budget.tier];}
 get ready(){return this.enabled&&!this.backgrounded&&this.ctx?.state==='running';}
 onDiscard?:()=>void;
 snapshot(){
  const voices=[...this.voices];
  return {limit:this.limit,peak:this.peak,active:voices.length,loops:this.loops.size,
   fading:voices.filter(v=>v.fading).length,counts:this.counts.map(c=>({...c})),pending:Number(!!this.pending),timers:0};
 }
 frame(now:number){
  if(!this.ready)return;
  const old=this.limit;
  this.budget.sample(now);
  if(old<=this.limit)return;
  for(const v of this.voices)if(v.p>=4)this.cut(v);
  while(this.voices.size>this.limit)this.cut(this.weakest()!);
 }
 private weakest(){
  let worst:Voice|undefined;
  for(const v of this.voices){
   if(!worst||v.p>worst.p||v.p===worst.p&&
     (v.fading&&!worst.fading||!v.slot&&worst.slot&&!worst.fading))worst=v;
  }
  return worst;
 }
 private release(v:Voice){
  if(!this.voices.delete(v))return;
  if(v.slot!==undefined&&this.loops.get(v.slot)===v)this.loops.delete(v.slot);
  v.source.onended=null;
  v.source.disconnect();v.gain.disconnect();
 }
 private cut(v:Voice){
  // Replace even a scheduled fade with an immediate stop and detach the
  // graph before admitting another source. Late ended callbacks are inert.
  try{v.source.stop(0);}catch{}
  this.release(v);
 }
 private admit(p:number){
  if(p>=4&&this.limit<12||p===5&&this.voices.size>0){this.stats(p).rejected++;return false;}
  if(this.voices.size<this.limit)return true;
  const victim=this.weakest()!;
  if(victim.p<p||victim.p===p&&p>=2){this.stats(p).rejected++;return false;}
  if(victim.p===p)this.stats(p).merged++;
  else this.stats(victim.p).stolen++;
  this.cut(victim);return true;
 }
 private start(kind:SoundKind,volume:number,speed:number,p:number,group?:object,slot?:string){
  const ctx=this.ctx!,options=this.buffers.get(kind);
  if(!options?.length||!this.admit(p))return;
  let v:Voice|undefined;
  try{
   const source=ctx.createBufferSource(),gain=ctx.createGain();
   v={source,gain,group,kind,p,slot};
   source.buffer=options[slot!==undefined||options.length===1?0:Math.floor(Math.random()*options.length)];
   source.loop=slot!==undefined;
   if(source.playbackRate)source.playbackRate.value=bounded(speed,.3,3);
   gain.gain.value=source.loop?0:bounded(volume,0,1);
   source.connect(gain).connect(this.output!);
   const voice=v;
   source.onended=()=>this.release(voice);
   this.voices.add(v);if(slot!==undefined)this.loops.set(slot,v);
   source.start();this.started++;this.stats(p).played++;
   this.peak=Math.max(this.peak,this.voices.size);
   return v;
  }catch{if(v)this.release(v);this.report('error');}
 }
 contact(kind:Cue,volume:number,speed:number,p:2|3|4|5){
  if(this.ready)this.start(kind,volume,speed,p);
 }
 play(kind:SoundKind,volume=1,group?:object,speed=1){
  if(!this.enabled||this.backgrounded)return;
  const p=priority(kind);
  if(!this.ready){
   const now=performance.now();
   if(!group&&p<2&&(!this.pending||now-this.pending.at>=450||priority(this.pending.kind)>=p))
    this.pending={kind,volume,at:now,speed};
   return;
  }
  this.start(kind,volume,speed,p,group);
 }
 stopTagged(group?:object){
  for(const v of this.voices)if(v.group&&(!group||v.group===group))this.cut(v);
 }
 loop(slot:string,kind:SoundKind,volume:number,speed=1){
  if(!this.ready)return;
  let v=this.loops.get(slot);
  if(v&&v.kind!==kind){this.stopLoop(slot);v=undefined;}
  v??=this.start(kind,0,speed,priority(kind),undefined,slot);
  if(!v)return;
  const now=this.ctx!.currentTime;
  v.gain.gain.setTargetAtTime(bounded(volume,0,1),now,.025);
  v.source.playbackRate.setTargetAtTime(bounded(speed,.3,3),now,.035);
 }
 stopLoop(slot:string){
  const v=this.loops.get(slot);if(!v)return;
  this.loops.delete(slot);v.fading=true;
  try{const now=this.ctx!.currentTime;v.gain.gain.setTargetAtTime(0,now,.025);v.source.stop(now+.12);}
  catch{this.cut(v);}
 }
 resetRound(){
  // Keep the UI confirmation and already-earned coin cue.
  for(const v of this.voices)if(v.p!==0&&v.p!==1.5)this.cut(v);
  if(this.pending&&priority(this.pending.kind)!==0)this.pending=undefined;
  this.onDiscard?.();
 }
 private discardVoices(){
  for(const v of this.voices)this.cut(v);
  this.pending=undefined;this.budget.reset();this.onDiscard?.();
 }
 background(){
  if(this.backgrounded)return;
  this.backgrounded=true;this.discardVoices();
  if(this.output)this.output.gain.value=0;
  const ctx=this.ctx;
  if(ctx&&ctx.state!=='closed')try{void ctx.suspend().catch(()=>{});}catch{}
  this.report('background');
 }
 private resetContext(){
  const old=this.ctx;this.discardVoices();
  this.ctx=undefined;this.buffers.clear();this.unlockAttemptAt=-Infinity;
  if(this.output)try{this.output.disconnect();}catch{}
  this.output=undefined;
  if(old){old.onstatechange=null;if(old.state!=='closed')try{void old.close().catch(()=>{});}catch{}}
 }
 foreground(){
  // WebKit can claim running with a silent output after an interruption.
  // Replace the context once per background cycle, even if it reports running.
  if(this.backgrounded){this.backgrounded=false;this.resetContext();this.report('locked');}
  this.unlock(true);
 }
 restartClock(){
  const ctx=this.ctx;
  if(!ctx||!this.ready)return;
  this.discardVoices();
  try{
   void ctx.suspend().then(()=>{
    if(this.ctx===ctx&&this.available)return ctx.resume();
   }).catch(()=>{}); // A stalled promise cannot block the independent recovery timer.
  }catch{}
 }
 retryForeground(stalled=false){
  if(!this.available||(!stalled&&this.state==='running'))return;
  this.resetContext();this.unlock(true);
 }
 mute(on:boolean){
  this.enabled=!on;this.pending=undefined;
  if(this.output)this.output.gain.value=on||this.backgrounded?0:1;
  if(on)this.discardVoices();
 }
}
