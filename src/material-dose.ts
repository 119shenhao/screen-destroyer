import type {DamageEngine,Source} from './attack.ts';
const sources:Record<DepthTool,Source>={impact:'hammer',penetration:'smg',thermal:'flamethrower',
  acid:'acid',freeze:'freeze',laser:'laser',drill:'drill',saw:'saw'};
export type MaterialRequest={
  material:MaterialDose;source:Source;x:number;y:number;tool:DepthTool;surface:number;
  amount:number;limit:number;minimum:number;
};
import {THRESHOLDS,layerFloor,type DepthTool} from './material-layers.ts';

type Wear = {
  remaining: number[];
  channels: Partial<Record<DepthTool,number>>;
  absorbed: Partial<Record<DepthTool,number[]>>;
};

// Keep the calibrated contact units (including mechanical spread and heat
// carry). The thresholds are cumulative, so a sheet's resistance is the
// difference between consecutive boundaries, not the absolute depth.
export class MaterialDose {
  engine?:DamageEngine;
  private shared=false;
  bind(models:{doseField:MaterialDose}[]){
    this.shared=true;
    for(const model of models)model.doseField=this;
  }
  resetLocal(){if(!this.shared)this.reset();}
  private sites=new Map<string,Wear>();
  private key(x:number,y:number){return Math.round(x*16)+':'+Math.round(y*16);}
  reset(){this.sites.clear();}
  inspect(x:number,y:number){return this.sites.get(this.key(x,y));}

  apply(x:number,y:number,tool:DepthTool,surface:number,amount:number,limit:number,minimum=0,source=sources[tool]){
    if(!this.engine)return this.absorb(x,y,tool,surface,amount,limit,minimum);
    return this.engine.resolve({material:this,source,x,y,tool,surface,amount,limit,minimum}).applied;
  }
  absorb(x:number,y:number,tool:DepthTool,surface:number,amount:number,limit:number,minimum:number){
    const key=this.key(x,y);
    let site=this.sites.get(key);
    if(!site){
      site={remaining:[1,1,1,1],channels:{},absorbed:{}};
      this.sites.set(key,site);
    }
    const thresholds=THRESHOLDS[tool];
    const absorbed=site.absorbed[tool]??=[0,0,0,0];
    const start=Math.max(site.channels[tool]??0,surface>=2?layerFloor(tool,surface):0);
    const end=Math.min(limit,Math.max(start+amount,minimum));
    for(let i=0;i<4;i++){
      const lo=i===0?0:thresholds[i+1],hi=thresholds[i+2];
      if(end<=lo)break;
      const spent=Math.min(end,hi);
      absorbed[i]+=Math.max(0,spent-Math.max(start,lo));
      // Different responses retain their own units. Inherited floors do not
      // redeposit energy, and a weaker contact cannot restore durability.
      site.remaining[i]=Math.min(site.remaining[i],(hi-spent)/(hi-lo));
    }
    site.channels[tool]=end;
    return end;
  }
}
