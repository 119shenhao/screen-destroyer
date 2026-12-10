import {layerFloor} from './material-layers.ts';
import {FaultState} from './fault-state.ts';
export class Damage {
  readonly faults=new FaultState();
  private localHits=new Uint32Array(16);
  readonly blastSlots=new Uint8Array(16);
  private impactIds=new Uint32Array(16);
  private nextImpactId=1;
  readonly data = new Float32Array(16*4);
  readonly bursts:{x:number;y:number;strength:number;time:number;revision:number;blast?:boolean;glass?:boolean}[]=[];
  revision=0; resetRevision=0; swingTime=-10; swingContactTime=-10; swingAt:[number,number]=[0,0]; strength=1;
  count=0; hits=0; stage=0; last:[number,number]=[0,0]; time=-10;
  strike(x:number,y:number,w:number,h:number,t:number,blast=false,material=0,glass=true){
    x=Math.max(0,Math.min(1,x));y=Math.max(0,Math.min(1,y));
    let i=-1,best=48;
    for(let n=0;n<this.count;n++){const d=Math.hypot((this.data[n*4]-x)*w,(this.data[n*4+1]-y)*h);if(!blast&&d<best&&!(material>=2&&this.blastSlots[n])){i=n;best=d;}}
    if(i<0){if(this.count===16){this.data.copyWithin(0,4);this.localHits.copyWithin(0,1);this.blastSlots.copyWithin(0,1);this.impactIds.copyWithin(0,1);i=15;}else i=this.count++;this.localHits[i]=0;this.blastSlots[i]=blast?1:0;this.impactIds[i]=this.nextImpactId++;this.data.set([x,y,0,Math.random()*31+1],i*4);}
    if(!blast&&material>=2)this.localHits[i]=Math.max(this.localHits[i],layerFloor('impact',material));
    this.localHits[i]+=blast?7:1;
    this.data[i*4+2]=Math.min(8,this.localHits[i]);
    if(blast){this.faults.onBlast(this.impactIds[i],x,y,w,h);}else this.faults.onImpact(this.impactIds[i],this.localHits[i],x,y,w,h);
    this.revision++;this.hits++;this.stage=0;for(let n=0;n<this.count;n++)this.stage=Math.max(this.stage,Math.min(this.blastSlots[n]?3:4,this.data[n*4+2]));
    this.last=[x,y];this.time=t;this.strength=this.data[i*4+2];
    this.bursts.push({x,y,strength:this.strength,time:t,revision:this.revision,blast,glass});
    if(this.bursts.length>32)this.bursts.shift();
    return this.strength;
  }
  reset(){this.faults.clear();this.localHits.fill(0);this.blastSlots.fill(0);this.impactIds.fill(0);this.nextImpactId=1;this.bursts.length=0;this.revision++;this.resetRevision=this.revision;this.swingTime=this.swingContactTime=-10;this.strength=1;this.data.fill(0);this.count=0;this.hits=0;this.stage=0;this.time=-10;}
}