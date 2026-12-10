import {ModelBatch,type ModelPose,bakeArt} from './models.ts';
import {paintBulletHole,type BulletHole} from '../bullet-hole.ts';
import type {NativeScene} from './scene.ts';
export class BulletMarks{
 private batch:ModelBatch;private host:NativeScene;private items:ModelPose[]=[];private n=0;private H=0;
 constructor(host:NativeScene){this.host=host;this.batch=new ModelBatch(host.gl);}
 update(id:string,holes:readonly BulletHole[],h:number){if(this.n===holes.length&&this.H===h&&this.n>0)return;const oldN=this.n;this.n=holes.length;this.H=h;
  if(!holes.length){this.batch.clearAssets();this.items=[];this.host.setStaticPass(id,'empty',false,()=>{});return;}
  if(oldN>holes.length){this.batch.clearAssets();this.items=[];}
  this.items=holes.map(a=>{const asset=this.batch.asset(String(a.id)+':'+a.seed,()=>bakeArt(100,100,50,50,c=>paintBulletHole(c,{...a,x:0,y:0},390)));return {asset,x:a.x*390,y:a.y*h,left:-50,top:-50,w:100,h:100,angle:0,sx:1,sy:1};});
  this.host.setStaticPass(id,holes.length+':'+h+':'+holes[holes.length-1].seed,true,()=>this.batch.draw(this.items,390,this.H));
 }
}
