// Test-only mirror. No writes to the runtime material, damage or hole graph.
import {MaterialStateField} from './material-state-field.ts';
import type {MaterialField,MaterialPatch} from './material-surface.ts';
import {layersAt} from './physical-layers.ts';

export class MaterialShadow{
 private source?:MaterialField;
 private revision=-1;
 private active=new Set<MaterialPatch>();
 state=new MaterialStateField(390,1,16,undefined,true);
 sync(source:MaterialField,height:number){
  const full=this.source!==source||this.state.height!==height;
  if(!full&&this.revision===source.revision)return 0;
  const next=full?new MaterialStateField(390,height,16,undefined,true):this.state;
  const active=new Set(source.all());
  const rebuilt=next.revise(active,full?new Set():this.active);
  this.state=next;
  this.active=active;
  this.source=source;
  this.revision=source.revision;
  return rebuilt;
 }
 layers(x:number,y:number){
  if(!this.source||this.source.revision!==this.revision)throw Error('stale material shadow');
  const mask=this.state.sample(x,y);
  const remaining=this.source.dose.inspect(x,y)?.remaining;
  let damaged=mask>>4;
  if(remaining)for(let i=0;i<4;i++)if(remaining[i]<1&&remaining[i]>0)damaged|=1<<i;
  return layersAt(mask&15,damaged);
 }
}
