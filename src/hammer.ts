import {bakeArt,type ModelPose} from './engine-native/models.ts';
import {nativeScene} from './engine-native/scene.ts';
import type {Damage} from './damage';
import {hammerSwing,hammerPoint,hammerTrail,HAMMER_FACE} from './hammer-motion.ts';

// The hammer pivots around the grip; the steel striking face reaches the touch point at contact.
export function hammerOverlay(screen:HTMLCanvasElement){
 const canvas=document.createElement('canvas');canvas.id='impact-overlay';canvas.setAttribute('aria-hidden','true');canvas.style.pointerEvents='none';screen.after(canvas);
 const host=nativeScene(screen);canvas.width=canvas.height=1;let swingKey=-10,firstContact=-10,contactSerial=0;
 function hammer(c:CanvasRenderingContext2D,headOnly=false){
 const gradient=(x1:number,y1:number,x2:number,y2:number,stops:[number,string][])=>{const g=c.createLinearGradient(x1,y1,x2,y2);for(const [p,color] of stops)g.addColorStop(p,color);return g;};
 function poly(points:[number,number][],fill:string|CanvasGradient,outline='#27292e',width=1.4){
  c.beginPath();c.moveTo(...points[0]);for(let i=1;i<points.length;i++)c.lineTo(...points[i]);c.closePath();c.fillStyle=fill;c.fill();if(width){c.strokeStyle=outline;c.lineWidth=width;c.stroke();}
 }
  c.lineJoin='round';c.lineCap='round';
  // Slight perspective: handle and grip have visible top and side faces.
  if(!headOnly){
  const wood=gradient(0,-8,0,8,[[0,'#f5c27b'],[.24,'#e8a250'],[.65,'#b96b30'],[1,'#71391f']]);
  poly([[0,-6],[104,-7],[111,-3],[110,5],[5,7],[-2,4]],wood);
  c.strokeStyle='#8a4a2a99';c.lineWidth=.7;
  for(let i=0;i<4;i++){c.beginPath();c.moveTo(16,-4+i*2);c.bezierCurveTo(34,-5+i*2,48,0+i*2,66,-4+i*2);c.stroke();}
  const rubber=gradient(0,-8,0,9,[[0,'#e67b4f'],[.29,'#c94d37'],[.65,'#9e3028'],[1,'#5b2422']]);
  poly([[70,-8],[106,-9],[114,-5],[114,5],[108,9],[70,8],[65,5],[65,-4]],rubber);
  for(let i=0;i<5;i++){c.strokeStyle='#652a2877';c.lineWidth=1.2;c.beginPath();c.moveTo(77+i*6,-5);c.lineTo(75+i*6,5);c.stroke();}
  }
  const steel=gradient(-15,-20,17,15,[[0,'#f1f4f5'],[.14,'#c8d0d3'],[.40,'#78828a'],[.58,'#d9e0e3'],[.84,'#828c96'],[1,'#424b52']]);
  // Forged head, chamfered edges and side planes; no emoji or cartoon rectangle.
  poly([[-14,-29],[9,-29],[16,-22],[16,15],[10,23],[-14,23],[-19,17],[-19,-22]],steel,'#262c31',1.7);
  poly([[9,-29],[16,-22],[16,15],[10,23],[7,16],[7,-21]],gradient(7,0,16,0,[[0,'#777f87'],[1,'#3c454d']]),'#333b41',.9);
  poly([[-19,-22],[-14,-29],[9,-29],[7,-21]],'#d9e1e3','#646f76',.8);
  poly([[-19,17],[-14,23],[10,23],[7,16]],'#535d66','#303940',.9);
  poly([[-17,-27],[8,-27],[13,-22],[10,-18],[-16,-18],[-21,-23]],gradient(-18,-27,12,-18,[[0,'#f1f5f7'],[.55,'#b5bfc5'],[1,'#6d7880']]),'#343c42',1.1);
  poly([[-18,15],[9,15],[17,20],[16,27],[-17,27],[-23,22]],gradient(-22,15,16,27,[[0,'#e6ecee'],[.34,'#a9b3ba'],[1,'#4a535c']]),'#272f36',1.2);
  c.strokeStyle='#f8fdffb0';c.lineWidth=1.15;c.beginPath();c.moveTo(-15,-16);c.lineTo(-15,11);c.stroke();
  c.strokeStyle='#f4f8fc90';c.beginPath();c.moveTo(-16,17);c.lineTo(7,17);c.stroke();
 }
 return (d:Damage,t:number,w:number,h:number)=>{
  canvas.width=canvas.height=1;
  host.clearModels('hammer');const selected=screen.parentElement?.dataset.mode==='hammer';
  if(!selected||d.swingTime<0){swingKey=-10;firstContact=-10;canvas.dataset.pose=canvas.dataset.phase='hidden';canvas.dataset.trailInstances='0';return;}
  const swing=t-d.swingTime;
  const s=w/390;const asset=()=>host.modelAtlas.asset('hammer',()=>bakeArt(154,76,30,38,ctx=>{ctx.shadowColor='rgba(0,0,0,.28)';ctx.shadowBlur=4;ctx.shadowOffsetY=2;hammer(ctx);}));
  const W=w/s,H=h/s;
  if(swingKey!==d.swingTime){swingKey=d.swingTime;firstContact=-10;}
  const realContact=d.swingContactTime>=d.swingTime&&swing>=0;
  if(realContact&&t>=d.swingContactTime&&firstContact<0)firstContact=t;
  const X=d.swingAt[0]*W,Y=d.swingAt[1]*H,contactAge=realContact?Math.max(d.swingContactTime,firstContact)-d.swingTime:-1;
  const pose=hammerSwing(X,Y,W,H,swing,contactAge);
  const {phase,...model}=pose;
  if(phase==='idle'){canvas.dataset.pose=canvas.dataset.phase='hidden';canvas.dataset.trailInstances='0';return;}
  const trail=hammerTrail(X,Y,W,H,swing,contactAge),items:ModelPose[]=[];
  if(trail.length){const head=host.modelAtlas.asset('hammer-head-trail',()=>bakeArt(54,70,27,35,ctx=>hammer(ctx,true)));for(const ghost of trail)items.push({asset:head,left:-27,top:-35,w:54,h:70,...ghost});}
  const a=asset();items.push({asset:a,left:-30,top:-38,w:154,h:76,...model});host.setModels('hammer',items);
  canvas.dataset.trailInstances=String(trail.length);
  canvas.dataset.pose='swing';canvas.dataset.phase=phase;
  const [fx,fy]=hammerPoint(pose,HAMMER_FACE);
  canvas.dataset.faceX=String(fx);canvas.dataset.faceY=String(fy);
  canvas.dataset.targetX=String(d.swingAt[0]*W);canvas.dataset.targetY=String(d.swingAt[1]*H);
  canvas.dataset.angle=String(pose.angle);canvas.dataset.mirror=String(pose.sx<0);
  if(phase==='contact'&&firstContact===t){canvas.dataset.contactFrame=JSON.stringify({serial:++contactSerial,faceX:fx,faceY:fy,targetX:d.swingAt[0]*W,targetY:d.swingAt[1]*H,mirror:String(pose.sx<0),trailInstances:trail.length});}
  return;
 };
}
