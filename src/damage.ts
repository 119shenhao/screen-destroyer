import {MaterialDose} from './material-dose.ts';
import {layerAt,layerFloor,LAYER} from './material-layers.ts';
import {FaultState} from './fault-state.ts';
// All coordinates remain normalized for rotation/resizing. Physical hits
// merge only inside a tiny 2.5 logical-pixel neighborhood, never a whole blot.
// Material-specific contact energy is independent of the visual/core anchor.
export const IMPACT_MERGE=2.5;
// Glass, LCD, backlight, PCB. Near the center a prior hit contributes a
// full dose; the outer quarter tapers to zero to avoid hard radius edges.
export const HAMMER_SPREAD=[22,16,12,8] as const;
export function hammerSpreadWeight(distance:number,radius:number){return Math.max(0,Math.min(1,(radius-distance)/(radius*.25)));}
const TILE=32;
export type ImpactRecord={id:number;x:number;y:number;hits:number;strength:number;seed:number;blast:boolean;doses:[number,number,number,number]};
export type GlassSite={id:number;x:number;y:number;seed:number;levels:number;blast:boolean};
export class Damage {
 doseField=new MaterialDose();
 readonly faults=new FaultState();
 readonly records=new Map<number,ImpactRecord>();
 readonly glassSites:GlassSite[]=[];
 readonly materialDirty=new Set<ImpactRecord>();
 readonly lcdDirty=new Set<ImpactRecord>();
 readonly glassDirty=new Set<GlassSite>();
 private bins=new Map<string,ImpactRecord[]>();private aspectH=0;
 private nextImpactId=1;private nextGlassId=1;
 // Keep the short-lived events bounded, not the permanent damage.
 readonly bursts:{x:number;y:number;strength:number;time:number;revision:number;blast?:boolean;glass?:boolean}[]=[];
 revision=0; resetRevision=0; swingTime=-10; swingContactTime=-10; swingAt:[number,number]=[0,0]; strength=1;
 hits=0; stage=0; last:[number,number]=[0,0]; time=-10;
 get count(){return this.records.size;}
 private index(p:ImpactRecord){const key=Math.floor(p.x*390/TILE)+':'+Math.floor(p.y*this.aspectH/TILE);let bin=this.bins.get(key);if(!bin){bin=[];this.bins.set(key,bin);}bin.push(p);}
 private ensureIndex(H:number){if(H===this.aspectH)return;this.aspectH=H;this.bins.clear();for(const p of this.records.values())this.index(p);}
 inRegion(x:number,y:number,w:number,h:number,H:number){this.ensureIndex(H);const out:ImpactRecord[]=[];for(let i=Math.floor(x/TILE);i<=Math.floor((x+w)/TILE);i++)for(let j=Math.floor(y/TILE);j<=Math.floor((y+h)/TILE);j++){const bin=this.bins.get(i+':'+j);if(bin)for(const p of bin){const X=p.x*390,Y=p.y*H;if(X>=x&&X<=x+w&&Y>=y&&Y<=y+h)out.push(p);}}return out.sort((a,b)=>a.id-b.id);}
 strike(x:number,y:number,w:number,h:number,t:number,blast=false,material=0,glass=true){
  x=Math.max(0,Math.min(1,x));y=Math.max(0,Math.min(1,y));const H=h/Math.max(1,w)*390,X=x*390,Y=y*H;
  let p:ImpactRecord|undefined,best=IMPACT_MERGE;
  for(const q of this.inRegion(X-IMPACT_MERGE,Y-IMPACT_MERGE,2*IMPACT_MERGE,2*IMPACT_MERGE,H)){const distance=Math.hypot((q.x-x)*390,(q.y-y)*H);if(q.blast===blast&&distance<=best){p=q;best=distance;}}
  if(!p){p={id:this.nextImpactId++,x,y,hits:0,strength:0,seed:Math.random()*31+1,blast,doses:[0,0,0,0]};this.records.set(p.id,p);this.index(p);}
  const previous=p.strength;
  if(blast)p.hits=Math.max(7,p.hits);
  else {
   // Only real strikes deposit dose. Do not reuse inherited damage as a new
   // source of energy, or the damaged area could propagate on its own.
   const depth=Math.max(material,layerAt('impact',p.strength));
   if(depth>=LAYER.VOID)p.hits=Math.max(p.hits,layerFloor('impact',depth))+1;
   else {
    const i=Math.max(0,depth-1),radius=HAMMER_SPREAD[i],floor=depth<2?0:layerFloor('impact',depth),next=layerFloor('impact',Math.max(2,depth+1));
    p.doses[i]=Math.min(next-floor,p.doses[i]+1);
    let energy=0;
    for(const q of this.inRegion(X-radius,Y-radius,2*radius,2*radius,H))if(!q.blast){
     const distance=q===p?0:Math.hypot((q.x-x)*390,(q.y-y)*H);
     energy+=q.doses[i]*hammerSpreadWeight(distance,radius);
    }
    // The current physical site alone receives the new core. Neighboring
    // sites keep their own geometry; even abundant energy cannot skip layers.
    p.hits=Math.max(p.hits+1,Math.min(next,floor+Math.max(1,Math.floor(energy+1e-8))));
   }
  }
  p.strength=blast?Math.min(8,p.hits):this.doseField.apply(X,Y,'impact',material,0,8,p.hits);
  if(p.strength!==previous){this.materialDirty.add(p);this.lcdDirty.add(p);}
  // Only cosmetic glass fractures may share a broader center, and only while
  // real glass remains. The material location above is never redirected.
  if(glass){
   let site:GlassSite|undefined,dist=28;
   for(const q of this.glassSites){const a=Math.hypot((q.x-x)*390,(q.y-y)*H);if(q.blast===blast&&a<dist){site=q;dist=a;}}
   if(!site){site={id:this.nextGlassId++,x,y,seed:p.seed,levels:0,blast};this.glassSites.push(site);}
   const before=site.levels;site.levels=blast?7:Math.min(3,site.levels+1);
   if(site.levels!==before)this.glassDirty.add(site);
  }
  if(blast)this.faults.onBlast(p.id,x,y,w,h);else this.faults.onImpact(p.id,p.hits,x,y,w,h);
  this.revision++;this.hits++;this.stage=Math.max(this.stage,Math.min(blast?3:4,p.strength));this.last=[x,y];this.time=t;this.strength=p.strength;
  this.bursts.push({x,y,strength:this.strength,time:t,revision:this.revision,blast,glass});if(this.bursts.length>32)this.bursts.shift();
  return this.strength;
 }
 reset(){this.doseField.resetLocal();this.faults.clear();this.records.clear();this.glassSites.length=0;this.bins.clear();this.materialDirty.clear();this.lcdDirty.clear();this.glassDirty.clear();this.nextImpactId=this.nextGlassId=1;this.bursts.length=0;this.revision++;this.resetRevision=this.revision;this.swingTime=this.swingContactTime=-10;this.strength=1;this.hits=0;this.stage=0;this.time=-10;}
}
