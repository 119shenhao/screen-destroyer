export type Orientation='vertical'|'horizontal';
export type FaultLine=Readonly<{id:number;impactId:number;orientation:Orientation;position:number;width:number;color:string;alpha:number;bornAtHit:number}>;
const PALETTE=['#29eaff','#60ff19','#f326d9','#fff02a','#ffffff','#590ad1','#18ff8c'] as const;
const WEIGHTS=[.18,.27,.16,.12,.13,.10,.04];
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export class FaultState{
 private stored:FaultLine[]=[];
 private nextId=1;
 revision=0;
 private readonly random:()=>number;
 constructor(random:()=>number=Math.random){this.random=random;}
 get lines():readonly FaultLine[]{return this.stored;}
 clear(){this.stored=[];this.nextId=1;this.revision++;}
 private range(a:number,b:number){return a+(b-a)*this.random();}
 private color(){
  let p=this.random();
  for(let i=0;i<WEIGHTS.length;i++){p-=WEIGHTS[i];if(p<0)return PALETTE[i];}
  return PALETTE[PALETTE.length-1];
 }
 private add(impactId:number,hit:number,orientation:Orientation,center:number,extent:number,width:number,color:string,offset:number,spread:number){
  const existing=this.stored.filter(l=>l.orientation===orientation);
  // Limit total drawing cost by screen capacity, not by local damage stage.
  if(existing.length>=(orientation==='vertical'?180:70))return;
  const min=width/2+.2,max=extent-min;
  if(max<=min)return;
  let position=0,found=false;
  for(let attempt=0;attempt<28;attempt++){
   const delta=attempt===0?offset:this.range(-spread,spread);
   const candidate=clamp(center+delta,min,max)/extent;
   // Permit adjacent colored stripes but do not repaint an existing stripe.
   if(existing.every(l=>Math.abs(candidate-l.position)*extent>=(width+l.width)/2+.25)){
    position=candidate;found=true;break;
   }
  }
  if(!found)return;
  this.stored.push(Object.freeze({id:this.nextId++,impactId,orientation,position,width,color,alpha:orientation==='vertical'?.99:.96,bornAtHit:hit}));
  this.revision++;
 }
 // Bombs create a single fault event, independent of hammer hit accumulation.
 onBlast(impactId:number,x:number,y:number,w:number,h:number){
  if(w<=0||h<=0)return;
  const H=h/w*390,count=Math.floor(this.random()*4);
  for(let j=0;j<count;j++){
   // The first stripe is vertical; subsequent stripes are usually vertical too.
   const vertical=j===0||this.random()<.85;
   const width=vertical?this.range(.9,2.6):this.range(.8,1.4);
   this.add(impactId,7,vertical?'vertical':'horizontal',vertical?x*390:y*H,vertical?390:H,width,this.color(),this.range(-32,32),44);
  }
 }
 onImpact(impactId:number,localHits:number,x:number,y:number,w:number,h:number){
  if(localHits<=3||w<=0||h<=0)return;
  const H=h/w*390,px=x*390,py=y*H;
  const v=(width:number,color:string,offset:number,spread:number)=>this.add(impactId,localHits,'vertical',px,390,width,color,offset,spread);
  const row=(width:number,color:string,offset:number,spread:number)=>this.add(impactId,localHits,'horizontal',py,H,width,color,offset,spread);
  if(localHits===4){v(this.range(1.35,1.75),PALETTE[0],this.range(-20,-13),24);return;}
  if(localHits===5){
   v(this.range(2.55,3.25),PALETTE[1],this.range(15,23),30);
   row(this.range(1.0,1.4),PALETTE[2],this.range(-5,9),24);return;
  }
  const spread=Math.min(85,28+(localHits-6)*3.5);
  const n=this.random();
  const count=n<.12?0:n<.80?1:2;
  for(let j=0;j<count;j++){
   const chance=this.random();
   const width=chance<.55?this.range(.9,1.45):chance<.88?this.range(1.55,2.15):this.range(2.35,3.3);
   const color=this.color();
   const near=this.stored.filter(l=>l.impactId===impactId&&l.orientation==='vertical');
   let offset=this.range(-spread,spread);
   // Sometimes cluster the new stripe right beside an existing stripe.
   if(near.length&&this.random()<.38){
    const l=near[Math.floor(this.random()*near.length)];
    offset=l.position*390-px+(this.random()<.5?-1:1)*((l.width+width)/2+this.range(.4,3.3));
   }
   v(width,color,offset,spread);
  }
  const vertical=this.stored.filter(l=>l.orientation==='vertical').length;
  const horizontal=this.stored.length-vertical;
  if(horizontal<Math.floor(vertical*.55)&&this.random()<.36){
   row(this.range(.8,1.45),this.color(),this.range(-36,36),44);
  }
 }
}
