// Each segment is one transient or continuous part of a stepped envelope.
export type Segment={at:number,ms:number,power:number,sharp:number}
export type Pattern=readonly Segment[]
type Channel='impact'|'motor'
type Op='play'|'start'|'update'|'stop'|'stopAll'
type Packet={v:1,op:Op,seq:number,generation:number,channel:Channel,pattern:Pattern}
type Port={capabilities():string;send(json:string):void}
type Old={vibrate(ms:number):void}
type Host={sdHaptics?:Port;jsbridge_ios?:Old;jsbridge_android?:Old;navigator?:{vibrate?:(p:number|number[])=>boolean}}
export type Backend={kind:string;amplitude:boolean;sharpness:boolean;send(packet:Packet):void}

export function duration(pattern:Pattern){
 if(!Array.isArray(pattern)||!pattern.length||pattern.length>16)return 0;
 let end=0;
 for(const e of pattern){
  if(!e||!Number.isInteger(e.at)||e.at<end||!Number.isInteger(e.ms)||e.ms<1||
    ![e.power,e.sharp].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return 0;
  end=e.at+e.ms;
 }
 return end<=600?end:0;
}
const silent:Backend={kind:'noop',amplitude:false,sharpness:false,send(){}};
export function backend(w:Host):Backend{
 try{
  const port=w.sdHaptics;
  if(port){
   const caps=JSON.parse(port.capabilities());
   if(caps.v===1){
    if(caps.available!==true)return silent;
    return {kind:'native',amplitude:caps.amplitude===true,sharpness:caps.sharpness===true,send(p){
     if(w.sdHaptics!==port)throw Error('Disconnected');
     port.send(JSON.stringify(p));
    }};
   }
  }
  const old=w.jsbridge_android??w.jsbridge_ios;
  if(old?.vibrate)return {...silent,kind:'legacy',send({pattern}){
   if(!pattern.length)return;
   const peak=pattern.reduce((a,b)=>b.power>a.power?b:a);
   old.vibrate(w.jsbridge_android?Math.min(80,peak.ms):peak.power>=.7?35:peak.power>=.35?15:7);
  }};
  const nav=w.navigator;
  if(nav?.vibrate)return {...silent,kind:'web',send({pattern}){
   let end=0;const times:number[]=[];
   for(const e of pattern){
    if(!e.power)continue;
    if(!times.length&&e.at)times.push(0,e.at);
    else if(times.length)times.push(e.at-end);
    times.push(e.ms);end=e.at+e.ms;
   }
   if(!nav.vibrate!(times.length?times:0))throw Error('Vibration unavailable');
  }};
 }catch{}
 return silent;
}

// One actuator. Prefer the strongest simultaneous event. Never queue stale work.
export class HapticEngine{
 device:Backend;
 private now:()=>number;
 private enabled=true;
 private seq=0;
 private last=-Infinity;
 private until=0;
 private priority=0;
 private active?:Channel;
 private renew=0;
 private signature='';
 generation=1;
 stats={sent:0,dropped:0,errors:0,lastAt:0,queued:0};
 constructor(device:Backend,now=()=>performance.now()){this.device=device;this.now=now;}
 get channel(){return this.now()<this.until?this.active:undefined;}
 setEnabled(value:boolean){this.enabled=value;if(!value)this.stopAll();}
 private send(op:Op,channel:Channel,pattern:Pattern){
  try{
   this.device.send({v:1,seq:++this.seq,generation:this.generation,op,channel,pattern});
   this.stats.sent++;this.stats.lastAt=this.now();
  }catch{
   this.stats.errors++;this.device=silent;this.active=undefined;this.generation++;
  }
 }
 stopAll(){
  this.generation++;
  if(this.active)this.send('stopAll',this.active,[]);
  this.active=undefined;this.last=-Infinity;
 }
 stop(channel:Channel){
  if(this.active===channel){this.send('stop',channel,[]);this.active=undefined;}
 }
 play(pattern:Pattern,priority:number,generation=this.generation,channel:Channel='impact'){
  const time=this.now(),span=duration(pattern);
  if(!span||!this.enabled||generation!==this.generation||!Number.isFinite(priority)||
   (this.channel&&priority<this.priority)||time-this.last<24){
   this.stats.dropped++;return false;
  }
  const updating=channel==='motor'&&this.channel==='motor';
  const signature=channel==='motor'?JSON.stringify(pattern):'';
  if(updating&&(time-this.last<64||(signature===this.signature&&time<this.renew)))return false;
  this.signature=signature;this.renew=time+span*.85;
  this.last=time;this.until=time+span;this.active=channel;this.priority=priority;
  this.send(channel==='impact'?'play':updating?'update':'start',channel,pattern);
  return true;
 }
}
