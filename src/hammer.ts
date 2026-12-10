import {bakeArt,type ModelPose} from './engine-native/models.ts';
import {nativeScene} from './engine-native/scene.ts';
import type {Damage} from './damage';

// The hammer pivots around the grip; the steel striking face reaches the touch point at contact.
export function hammerOverlay(screen:HTMLCanvasElement){
 const canvas=document.createElement('canvas');canvas.id='impact-overlay';canvas.setAttribute('aria-hidden','true');canvas.style.pointerEvents='none';screen.after(canvas);
 const context=canvas.getContext('2d');
 if(!context)return ()=>{};
 const c:CanvasRenderingContext2D=context,host=nativeScene(screen);
 function hammer(c:CanvasRenderingContext2D){
 const gradient=(x1:number,y1:number,x2:number,y2:number,stops:[number,string][])=>{const g=c.createLinearGradient(x1,y1,x2,y2);for(const [p,color] of stops)g.addColorStop(p,color);return g;};
 function poly(points:[number,number][],fill:string|CanvasGradient,outline='#27292e',width=1.4){
  c.beginPath();c.moveTo(...points[0]);for(let i=1;i<points.length;i++)c.lineTo(...points[i]);c.closePath();c.fillStyle=fill;c.fill();if(width){c.strokeStyle=outline;c.lineWidth=width;c.stroke();}
 }
  c.lineJoin='round';c.lineCap='round';
  // Slight perspective: handle and grip have visible top and side faces.
  const wood=gradient(0,-8,0,8,[[0,'#f5c27b'],[.24,'#e8a250'],[.65,'#b96b30'],[1,'#71391f']]);
  poly([[0,-6],[104,-7],[111,-3],[110,5],[5,7],[-2,4]],wood);
  c.strokeStyle='#8a4a2a99';c.lineWidth=.7;
  for(let i=0;i<4;i++){c.beginPath();c.moveTo(16,-4+i*2);c.bezierCurveTo(34,-5+i*2,48,0+i*2,66,-4+i*2);c.stroke();}
  const rubber=gradient(0,-8,0,9,[[0,'#e67b4f'],[.29,'#c94d37'],[.65,'#9e3028'],[1,'#5b2422']]);
  poly([[70,-8],[106,-9],[114,-5],[114,5],[108,9],[70,8],[65,5],[65,-4]],rubber);
  for(let i=0;i<5;i++){c.strokeStyle='#652a2877';c.lineWidth=1.2;c.beginPath();c.moveTo(77+i*6,-5);c.lineTo(75+i*6,5);c.stroke();}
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
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,w,h);
  host.clearModels('hammer');const selected=screen.parentElement?.dataset.mode==='hammer';
  if(!selected){canvas.dataset.pose='hidden';return;}
  const swing=t-d.swingTime;
  const s=w/390;c.scale(s,s);const asset=()=>host.modelAtlas.asset('hammer',()=>bakeArt(154,76,30,38,ctx=>{ctx.shadowColor='rgba(0,0,0,.28)';ctx.shadowBlur=4;ctx.shadowOffsetY=2;hammer(ctx);}));
  if(swing<0||swing>=.34){
   // Use exactly the same model as the impact animation; grip sits near lower-right corner.
   const W=w/s,H=h/s,scale=Math.min(1,H/350);
   if(host.nativeObjects){host.setModels('hammer',[{asset:asset(),x:W-103*scale,y:H-92*scale,left:-30,top:-38,w:154,h:76,angle:.70,sx:scale,sy:scale}]);canvas.dataset.pose='idle';return;}
   c.save();c.translate(W-103*scale,H-92*scale);c.rotate(.70);c.scale(scale,scale);
   c.shadowColor='rgba(0,0,0,.28)';c.shadowBlur=4;c.shadowOffsetY=2;
   hammer(c);c.restore();canvas.dataset.pose='idle';return;
  }
  canvas.dataset.pose='swing';
  const x=d.swingAt[0]*w/s,y=d.swingAt[1]*h/s;
  const contact=.070;
  const pre=Math.max(0,1-swing/contact),post=Math.max(0,(swing-contact)/(.34-contact));
  const lift=swing<contact?36*pre*pre:42*Math.sin(post*Math.PI*.5);
  const angle=swing<contact?-.12-.80*pre: -.12-.54*Math.sin(post*Math.PI*.8);
  const fade=1-Math.max(0,(post-.53)/.47);
  if(host.nativeObjects){const m=x>275?-1:1,K=1+.10*pre,items:ModelPose[]=[],a=asset();const stamp=(distance:number,rotation:number,alpha:number)=>({asset:a,x:x+m*Math.sin(angle)*distance*K,y:y-lift-Math.cos(angle)*distance*K,left:-30,top:-38,w:154,h:76,angle:rotation*m,sx:K*m,sy:K,alpha});if(swing<contact&&pre<.8)items.push(stamp(35,angle-.18,.13));items.push(stamp(25,angle,fade));host.setModels('hammer',items);return;}
  c.save();c.translate(x,y);if(x>275)c.scale(-1,1);
  c.translate(0,-lift);c.rotate(angle);c.scale(1+.10*pre,1+.10*pre);
  // Anchor at the lower steel face, exactly at the impact point on contact.
  c.translate(0,-25);
  if(swing<contact&&pre<.8){
   c.save();c.globalAlpha=.13;c.translate(0,-10);c.rotate(-.18);hammer(c);c.restore();
  }
  c.globalAlpha=fade;c.shadowColor='rgba(0,0,0,.30)';c.shadowBlur=4;c.shadowOffsetY=2;
  hammer(c);c.restore();
 };
}
