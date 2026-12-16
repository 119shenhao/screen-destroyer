// Reuse PCM, compressed asset bytes and AudioBuffers. Only source/gain nodes are created on impact.
import type {MenuCue} from './menu-audio';
import type {DrillSound} from './drill-audio';
import type {SawSound} from './saw-audio';
import type {LaserSound} from './laser-audio';
import type {GrowthSound} from './growth-audio';
export type SoundKind='coin'|'coin-count'|'shot'|'shot-glass'|'smg-case'|'shotgun-blast'|'shotgun-glass'|'shotgun-case'|'squash'|'hammer'|'hammer-glass'|'bomb-blast'|'tesla-arc'|MenuCue|DrillSound|SawSound|LaserSound|GrowthSound;
export type Samples=Record<Exclude<SoundKind,'smg-case'|'shotgun-case'>,Float32Array[]> & Partial<Record<'smg-case'|'shotgun-case',Float32Array[]>>;
export type SoundAssets=Partial<Record<SoundKind,readonly string[]>>;
type Voice={source:AudioBufferSourceNode;gain:GainNode;group?:object};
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
 private pending?:{kind:SoundKind;volume:number;at:number};
 private enabled=true;
 private backgrounded=false;
 private unlockAttemptAt=-Infinity;
 private started=0;
 constructor(samples:Samples,rate:number,report:(state:string)=>void=()=>{},assets:SoundAssets={}){this.samples=samples;this.rate=rate;this.report=report;this.assets=assets;}
 get state(){return this.backgrounded?'background':this.ctx?.state??'locked';}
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
  await Promise.all(urls.map(url=>this.fetchAsset(url)));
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
  const C=window.AudioContext??(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
  if(!C){this.report('unsupported');return;}
  const ctx=new C();this.ctx=ctx;this.buffers.clear();
  this.output=ctx.createGain();this.output.gain.value=this.enabled?1:0;this.output.connect(ctx.destination);
  for(const kind of Object.keys(this.samples) as SoundKind[]){
   this.buffers.set(kind,(this.samples[kind]??[]).map(data=>{const b=ctx.createBuffer(1,data.length,this.rate);b.getChannelData(0).set(data);return b;}));
  }
  this.decodeAssets(ctx);
  ctx.onstatechange=()=>{if(this.ctx===ctx&&!this.backgrounded){this.report(ctx.state);if(ctx.state==='running')this.flush();}};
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
  if(p&&performance.now()-p.at<450)this.play(p.kind,p.volume);
 }
 play(kind:SoundKind,volume=1,group?:object){
  if(!this.enabled||this.backgrounded)return;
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
  const ctx=this.ctx,output=this.output;if(!this.enabled||this.backgrounded||!ctx||!output||ctx.state!=='running')return;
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
 // Suspend immediately and discard stale gameplay sounds; never replay a background backlog.
 private discardVoices(){
  for(const v of [...this.voices,...this.loops.values()]){try{v.source.stop();}catch{}try{v.source.disconnect();v.gain.disconnect();}catch{}}
  this.voices.clear();this.loops.clear();this.pending=undefined;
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
 retryForeground(){
  if(!this.enabled||this.backgrounded||this.state==='running')return;
  this.resetContext();this.unlock(true);
 }
 mute(on:boolean){
  this.enabled=!on;this.pending=undefined;
  if(this.output)this.output.gain.value=on||this.backgrounded?0:1;
  if(on){for(const slot of this.loops.keys())this.stopLoop(slot);for(const v of this.voices){try{v.source.stop();}catch{}v.source.disconnect();v.gain.disconnect();}this.voices.clear();}
 }
}
