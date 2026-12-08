import type {Damage} from './damage';

// An original procedural hammer, drawn separately from the permanent WebGL damage.
export function hammerOverlay(screen:HTMLCanvasElement){
 const canvas=document.createElement('canvas');
 canvas.id='impact-overlay';
 canvas.setAttribute('aria-hidden','true');
 canvas.style.pointerEvents='none';
 screen.after(canvas);
 const ctx=canvas.getContext('2d');
 return (d:Damage,t:number,w:number,h:number)=>{
  if(!ctx)return;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
  const age=t-d.time;
  if(!d.hits||age<0||age>=.7)return;
  const s=w/390;
  ctx.scale(s,s);
  const x=d.last[0]*w/s,y=d.last[1]*h/s;
  let strength=1;
  for(let i=0;i<d.count;i++){
   const k=i*4;
   if(Math.hypot((d.data[k]-d.last[0])*w/s,(d.data[k+1]-d.last[1])*h/s)<55)strength=Math.max(strength,d.data[k+2]);
  }
  function shape(x:number,y:number,w:number,h:number,r:number,fill:string|CanvasGradient,stroke='#242126',lw=2.6){
   if(!ctx)return;
   ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();
  }
  // Contact immediately, then rebound and leave the view. Each new tap restarts the animation.
  if(age<.42){
   const bounce=Math.sin(Math.min(1,age/.30)*Math.PI)*.36;
   const fade=1-Math.max(0,(age-.29)/.13);
   ctx.save();
   ctx.globalAlpha=fade;
   ctx.translate(x,y-4-Math.max(0,age-.07)*32);
   const flip=x>340;
   if(flip)ctx.scale(-1,1);
   ctx.rotate(-.08-bounce);
   ctx.lineJoin='round';
   const wood=ctx.createLinearGradient(0,-7,0,8);
   wood.addColorStop(0,'#ffba5c');wood.addColorStop(.42,'#ed8b39');wood.addColorStop(1,'#a93b24');
   shape(2,-6,96,13,5,wood);
   const grip=ctx.createLinearGradient(0,-7,0,8);
   grip.addColorStop(0,'#fb7551');grip.addColorStop(1,'#a52c27');
   shape(66,-7,33,15,5,grip);
   const steel=ctx.createLinearGradient(-17,0,19,0);
   steel.addColorStop(0,'#4b5059');steel.addColorStop(.23,'#cdd6e0');steel.addColorStop(.48,'#f4f7fa');steel.addColorStop(.76,'#929da9');steel.addColorStop(1,'#414650');
   shape(-17,-23,34,44,6,steel,'#202027',3);
   shape(-17,-24,34,7,3,'#7b8794','#262a31',1.7);
   shape(-19,15,38,8,3,'#9ca6b0','#25272d',2);
   ctx.strokeStyle='#fff9';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-10,-12);ctx.lineTo(-10,10);ctx.stroke();
   ctx.restore();
  }
  if(strength>=2&&age<.62){
   ctx.save();
   ctx.translate(Math.max(43,Math.min(347,x+3)),Math.max(29,y-47-age*24));
   ctx.rotate(-.10);
   ctx.globalAlpha=1-Math.max(0,(age-.35)/.27);
   const scale=1+.17*Math.max(0,1-age*9);ctx.scale(scale,scale);
   ctx.font='1000 26px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
   const word=strength===2?'CRACK!':'BAM!';
   ctx.lineWidth=6;ctx.strokeStyle='#1a1417';ctx.strokeText(word,0,0);
   ctx.fillStyle='#ffce42';ctx.fillText(word,0,0);
   ctx.restore();
  }
 };
}
