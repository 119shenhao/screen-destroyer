// Attached virtual insect combustion. Timers follow the insect, not the screen.
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export const BODY_BURN_MIN=1,BODY_BURN_MAX=2,BODY_SMOKE_MIN=1,BODY_SMOKE_MAX=2,BODY_HEAT_RATE=.43;
export type BodyBurn={remaining:number;duration:number;smoke:number;smokeDuration:number;clock:number;seed:number};
export function igniteBody(old:BodyBurn|undefined,random:()=>number=Math.random):BodyBurn{
 if(old&&old.remaining>0){old.remaining=old.duration;return old;}
 const duration=BODY_BURN_MIN+(BODY_BURN_MAX-BODY_BURN_MIN)*clamp(random());
 const smokeDuration=BODY_SMOKE_MIN+(BODY_SMOKE_MAX-BODY_SMOKE_MIN)*clamp(random());
 return {remaining:duration,duration,smoke:0,smokeDuration,clock:0,seed:random()};
}
export function extinguishBody(b:BodyBurn|undefined){
 if(!b||b.remaining<=0)return;
 b.remaining=0;b.smoke=b.smokeDuration;
}
export function advanceBodyBurn(b:BodyBurn|undefined,dt:number){
 if(!b||dt<=0)return 0;
 const active=Math.min(dt,b.remaining);
 b.clock+=dt;
 if(active>0){b.remaining=Math.max(0,b.remaining-active);if(b.remaining<=1e-8){b.remaining=0;b.smoke=b.smokeDuration;}}
 if(b.remaining===0)b.smoke=Math.max(0,b.smoke-(dt-active));
 return active*BODY_HEAT_RATE;
}
export function bodyFirePower(b:BodyBurn|undefined){
 return b&&b.remaining>0?Math.min(1,b.remaining/.22):0;
}
export function bodySmokePower(b:BodyBurn|undefined){
 if(!b)return 0;
 return b.remaining>0?.85:Math.pow(clamp(b.smoke/b.smokeDuration),.65)*.78;
}
// Small cached turbulent plumes; no additional scene canvas or per-insect
// particle simulation. The source moves with the body, flames rise in world Y.
const W=48,H=64,FRAMES=16,TAU=Math.PI*2;
const smooth=(v:number)=>{v=clamp(v);return v*v*(3-2*v);};
export function renderBodyFlame(out:Uint8ClampedArray,frame:number){
 const t=frame/FRAMES*TAU;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const u=1-y/(H-1),v=x/(W-1)*2-1;
  const curl=Math.sin(u*12-t)*.15*u+Math.sin(u*22+t*2)*.07;
  const width=(.12+.5*Math.sin(Math.PI*Math.pow(u,.68)))*(1-u*.67);
  const n=Math.sin(x*.38+y*.26+t)*.1+Math.sin(x*.79-y*.48-t*2)*.07;
  const body=1-Math.abs(v-curl)/Math.max(.05,width);
  const envelope=smooth(u/.08)*smooth((1-u)/.18);
  const a=smooth((body+n)*2.3)*envelope;
  const hot=clamp(body*.78+(1-u)*.48+n);
  const k=(y*W+x)*4;
  out[k]=Math.round(195+60*hot);out[k+1]=Math.round(31+211*hot);out[k+2]=Math.round(3+182*hot*hot*hot);out[k+3]=Math.round(a*245);
 }
}
const frames:HTMLCanvasElement[]=[];
export function bodyFlameTexture(frame:number){
 if(frames[frame])return frames[frame];
 const cv=document.createElement('canvas');cv.width=W;cv.height=H;const ctx=cv.getContext('2d');
 if(ctx){const data=ctx.createImageData(W,H);renderBodyFlame(data.data,frame);ctx.putImageData(data,0,0);}
 frames[frame]=cv;return cv;
}
export function paintBodyBurn(c:CanvasRenderingContext2D,b:BodyBurn|undefined,x:number,y:number,size:number,angle:number){
 const power=bodyFirePower(b);if(!b||power<=0)return;
 const scale=size/36;c.save();c.globalAlpha=power;c.imageSmoothingEnabled=true;
 for(let i=0;i<3;i++){
  const along=(i-1)*9*scale,px=x+Math.cos(angle)*along,py=y+Math.sin(angle)*along;
  const frame=Math.floor((b.clock*24+b.seed*FRAMES+i*5)%FRAMES);
  const w=(22+i%2*5)*scale,h=(32+i%2*8)*scale*(.78+.22*power);
  c.drawImage(bodyFlameTexture(frame),px-w/2,py-h+5*scale,w,h);
 }
 c.restore();
}
