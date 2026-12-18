import type {SoundBank} from './sound-bank.ts';

// A running WebKit context can still have a frozen rendering clock.
// Timers exist only during a bounded foreground/gesture check.
export class AudioRecovery {
 private bank:SoundBank;
 private allowed:()=>boolean;
 private notify:(status:string)=>void;
 private timer=0;
 private epoch=0;
 private failed=false;
 private nextGesture=0;
 private firstGesture=true;
 private lastTouch=-Infinity;
 constructor(bank:SoundBank,allowed:()=>boolean,notify:(status:string)=>void){
  this.bank=bank;this.allowed=allowed;this.notify=notify;
  bank.onInterrupted=()=>{if(!this.timer&&!this.failed&&this.allowed())this.check();};
 }
 get checking(){return !!this.timer;}
 cancel(){
  ++this.epoch;window.clearTimeout(this.timer);this.timer=0;
  this.failed=false;this.firstGesture=true;
 }
 background(){this.cancel();this.bank.background();this.notify('background');}
 foreground(){
  if(!this.allowed())return;
  this.bank.foreground();
  if(!this.timer){this.firstGesture=true;this.check();}
 }
 gesture(force:boolean){
  if(!this.allowed())return;
  if(this.bank.state==='background'){this.foreground();return;}
  const now=performance.now(),idle=now-this.lastTouch>1500;
  this.lastTouch=now;
  if(this.failed&&now>=this.nextGesture){
   // A fresh context must sometimes be opened synchronously in a real gesture.
   this.bank.retryForeground(true);this.check();return;
  }
  this.bank.unlock(force);
  if(!this.timer&&!this.failed&&(this.firstGesture||idle||!this.bank.ready)){
   this.firstGesture=false;this.check();
  }
 }
 private check(){
  this.failed=false;
  this.sample(0);
 }
 private sample(stage:number){
  const epoch=this.epoch,bank=this.bank,start=bank.clock;
  this.timer=window.setTimeout(()=>{
   if(epoch!==this.epoch)return;
   this.timer=0;
   if(!this.allowed()||!bank.available)return;
   const end=bank.clock;
   if(bank.ready&&end>start){
    this.notify('advancing');return;
   }
   if(stage===0&&bank.ready){
    this.notify('stalled');
    this.sample(1);bank.restartClock();
   }else if(stage<2){
    this.notify('rebuilding');bank.retryForeground(true);
    this.sample(2);
   }else{
    this.failed=true;this.nextGesture=performance.now()+1200;
    this.notify('awaiting-gesture');
   }
  },stage===0&&bank.ready?240:stage===1?500:900);
  if(stage===0)this.notify('checking');
 }
}
