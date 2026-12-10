import {bakeArt,type ModelPose} from './engine-native/models.ts';
import {paintForgedHammer,HAMMER_ART_REV} from './engine-native/weapon-art.ts';
import {nativeScene} from './engine-native/scene.ts';
import type {Damage} from './damage';
import {hammerSwing,hammerPoint,hammerTrail,HAMMER_FACE} from './hammer-motion.ts';

// The hammer pivots around the grip; the steel striking face reaches the touch point at contact.
export function hammerOverlay(screen:HTMLCanvasElement){
 const canvas=document.createElement('canvas');canvas.id='impact-overlay';canvas.setAttribute('aria-hidden','true');canvas.style.pointerEvents='none';screen.after(canvas);
 const host=nativeScene(screen);canvas.width=canvas.height=1;let swingKey=-10,firstContact=-10,contactSerial=0;
 return (d:Damage,t:number,w:number,h:number)=>{
  canvas.width=canvas.height=1;
  host.clearModels('hammer');const selected=screen.parentElement?.dataset.mode==='hammer';
  if(!selected||d.swingTime<0){swingKey=-10;firstContact=-10;canvas.dataset.pose=canvas.dataset.phase='hidden';canvas.dataset.trailInstances='0';return;}
  const swing=t-d.swingTime;
  const s=w/390;const asset=()=>host.modelAtlas.asset(HAMMER_ART_REV,()=>bakeArt(154,76,30,38,ctx=>{ctx.shadowColor='rgba(0,0,0,.28)';ctx.shadowBlur=4;ctx.shadowOffsetY=2;paintForgedHammer(ctx);}));
  const W=w/s,H=h/s;
  if(swingKey!==d.swingTime){swingKey=d.swingTime;firstContact=-10;}
  const realContact=d.swingContactTime>=d.swingTime&&swing>=0;
  if(realContact&&t>=d.swingContactTime&&firstContact<0)firstContact=t;
  const X=d.swingAt[0]*W,Y=d.swingAt[1]*H,contactAge=realContact?Math.max(d.swingContactTime,firstContact)-d.swingTime:-1;
  const pose=hammerSwing(X,Y,W,H,swing,contactAge);
  const {phase,...model}=pose;
  if(phase==='idle'){canvas.dataset.pose=canvas.dataset.phase='hidden';canvas.dataset.trailInstances='0';return;}
  const trail=hammerTrail(X,Y,W,H,swing,contactAge),items:ModelPose[]=[];
  if(trail.length){const head=host.modelAtlas.asset(HAMMER_ART_REV+'-head-trail',()=>bakeArt(54,70,27,35,ctx=>paintForgedHammer(ctx,true)));for(const ghost of trail)items.push({asset:head,left:-27,top:-35,w:54,h:70,...ghost});}
  const a=asset();items.push({asset:a,left:-30,top:-38,w:154,h:76,...model});host.setModels('hammer',items);
  canvas.dataset.trailInstances=String(trail.length);
  canvas.dataset.art=HAMMER_ART_REV;canvas.dataset.pose='swing';canvas.dataset.phase=phase;
  const [fx,fy]=hammerPoint(pose,HAMMER_FACE);
  canvas.dataset.faceX=String(fx);canvas.dataset.faceY=String(fy);
  canvas.dataset.targetX=String(d.swingAt[0]*W);canvas.dataset.targetY=String(d.swingAt[1]*H);
  canvas.dataset.angle=String(pose.angle);canvas.dataset.mirror=String(pose.sx<0);
  if(phase==='contact'&&firstContact===t){canvas.dataset.contactFrame=JSON.stringify({serial:++contactSerial,faceX:fx,faceY:fy,targetX:d.swingAt[0]*W,targetY:d.swingAt[1]*H,mirror:String(pose.sx<0),trailInstances:trail.length});}
  return;
 };
}
