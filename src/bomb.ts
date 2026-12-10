import {bakeArt,type ModelPose} from './engine-native/models.ts';
import {nativeScene} from './engine-native/scene.ts';
import {renderRatio,renderSize} from './resolution.ts';
const TAU=Math.PI*2;
export const FUSE=1.2;
type Charge={x:number;y:number;born:number;seed:number};
type Blast=Charge&{at:number};
export class BombState{
 charges:Charge[]=[];blasts:Blast[]=[];count=0;
 place(x:number,y:number,t:number){if(this.charges.length>=24)return false;this.charges.push({x,y,born:t,seed:Math.random()*1000});return true;}
 step(t:number,explode:(x:number,y:number)=>void){
  this.blasts=this.blasts.filter(b=>t-b.at<.85);
  const due=this.charges.filter(b=>t-b.born>=FUSE-1e-9);
  this.charges=this.charges.filter(b=>t-b.born<FUSE-1e-9);
  for(const b of due){this.count++;this.blasts.push({...b,at:t});explode(b.x,b.y);}
 }
 reset(){this.charges=[];this.blasts=[];this.count=0;}
 get animating(){return this.charges.length>0||this.blasts.length>0;}
 shake(t:number){return this.blasts.reduce((v,b)=>Math.max(v,Math.pow(Math.max(0,1-(t-b.at)/.36),2)),0);}
}
function orbArt(c:CanvasRenderingContext2D,red:boolean){
 const g=c.createRadialGradient(-8,-10,1,0,0,22);g.addColorStop(0,red?'#fc967c':'#929ba0');g.addColorStop(.32,red?'#be2920':'#434a51');g.addColorStop(1,red?'#470b07':'#090c11');
 c.shadowColor='#0008';c.shadowBlur=5;c.shadowOffsetY=3;c.beginPath();c.arc(0,0,21,0,TAU);c.fillStyle=g;c.fill();c.shadowBlur=0;c.shadowOffsetY=0;
 c.fillStyle='#626a70';c.fillRect(-5,-25,10,7);c.lineWidth=3;c.strokeStyle='#b89b69';c.beginPath();c.moveTo(0,-25);c.quadraticCurveTo(1,-39,13,-34);c.stroke();
 const f=c.createRadialGradient(13,-34,0,13,-34,9);f.addColorStop(0,'#fff7bf');f.addColorStop(.3,'#ffb844');f.addColorStop(1,'#ff850000');c.fillStyle=f;c.fillRect(4,-43,18,18);
}
function orb(c:CanvasRenderingContext2D,x:number,y:number,age:number,seed:number,body=true){c.save();c.translate(x,y);const s=.72+.28*Math.min(1,age/.10);c.scale(s,s);const red=age>.8&&Math.floor(age*25)%2===0;if(body)orbArt(c,red);
 for(let i=0;i<9;i++){const p=(age*5+i*.137)%1,a=seed+i*2.4;c.globalAlpha=1-p;c.strokeStyle=i%2?'#ffc452':'#fff5d5';c.lineWidth=1.2;c.beginPath();c.moveTo(13+Math.cos(a)*p*19,-34+Math.sin(a)*p*19+6*p*p);c.lineTo(13+Math.cos(a)*(p*19+3),-34+Math.sin(a)*(p*19+3)+6*p*p);c.stroke();}
 c.restore();
}
export function createBomb(game:HTMLElement,nav:HTMLElement){
 const button=nav.querySelector<HTMLButtonElement>('#bomb')!,state=new BombState();
 const layer=document.createElement('canvas');layer.id='bomb-overlay';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';game.append(layer);
 const c=layer.getContext('2d')!,host=nativeScene(game.querySelector<HTMLCanvasElement>('#screen')!);let active=false,dirty=true,nativeLast=host.nativeObjects;
 function draw(t:number){
  if(nativeLast!==host.nativeObjects){nativeLast=host.nativeObjects;dirty=true;}
  if(!dirty&&!state.animating&&!active)return;
  const w=game.clientWidth,h=game.clientHeight,r=renderRatio(w,h,'motion');const W=Math.round(w*r),H=Math.round(h*r);
  if(!W||!H)return;
  if(layer.width!==W||layer.height!==H){layer.width=W;layer.height=H;}
  const s=W/390,hh=H/s;
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,W,H);c.scale(s,s);
  host.clearModels('bomb');const items:ModelPose[]=[];const charge=(x:number,y:number,age:number,seed:number)=>{if(host.nativeObjects){const red=age>.8&&Math.floor(age*25)%2===0,asset=host.modelAtlas.asset('bomb-'+red,()=>bakeArt(62,78,31,48,ctx=>orbArt(ctx,red))),scale=.72+.28*Math.min(1,age/.10);items.push({asset,x,y,left:-31,top:-48,w:62,h:78,angle:0,sx:scale,sy:scale});}orb(c,x,y,age,seed,!host.nativeObjects);};
  if(active&&state.charges.length===0)charge(350,hh-69,0,1);
  for(const b of state.charges)charge(b.x*390,b.y*hh,Math.max(0,t-b.born),b.seed);if(items.length)host.setModels('bomb',items);
  for(const b of state.blasts){
   const a=Math.max(0,t-b.at),x=b.x*390,y=b.y*hh;
   c.save();
   if(a<.13){const f=1-a/.13;c.fillStyle='rgba(255,246,207,'+f*.16+')';c.fillRect(0,0,390,hh);const g=c.createRadialGradient(x,y,0,x,y,45+a*600);g.addColorStop(0,'rgba(255,255,245,'+f+')');g.addColorStop(.3,'rgba(255,209,102,'+f*.85+')');g.addColorStop(1,'rgba(255,114,22,0)');c.fillStyle=g;c.fillRect(x-130,y-130,260,260);}
   for(let i=0;i<3;i++){const p=(a-i*.035)/.34;if(p<0||p>1)continue;c.strokeStyle='rgba(255,235,186,'+(1-p)*.55+')';c.lineWidth=2.7*(1-p)+.5;c.beginPath();c.arc(x,y,8+145*p,0,TAU);c.stroke();}
   for(let i=0;i<22;i++){const q=b.seed+i*2.399,dist=(35+i%7*10)*(1-Math.exp(-a*7)),px=x+Math.cos(q)*dist,py=y+Math.sin(q)*dist-a*22,rad=5+a*20+i%4*2,alpha=Math.sin(Math.PI*Math.min(1,a/.85))*.18;const g=c.createRadialGradient(px,py,0,px,py,rad);g.addColorStop(0,'rgba(45,42,39,'+alpha+')');g.addColorStop(1,'rgba(45,42,39,0)');c.fillStyle=g;c.fillRect(px-rad,py-rad,rad*2,rad*2);}
   c.restore();
  }
  layer.dataset.pending=String(state.charges.length);layer.dataset.explosions=String(state.count);layer.dataset.blasts=String(state.blasts.length);dirty=false;
 }
 return {button,state,get active(){return active;},get animating(){return state.animating;},setActive(v:boolean){active=v;dirty=true;button.setAttribute('aria-pressed',String(v));},place(x:number,y:number,t:number){dirty=true;return state.place(x,y,t);},step(t:number,explode:(x:number,y:number)=>void){if(state.animating)dirty=true;state.step(t,explode);},shake:(t:number)=>state.shake(t),draw,reset(){state.reset();dirty=true;}};
}
export function bombSamples(rate:number,random:()=>number=Math.random){
 const out=new Float32Array(Math.floor(rate*.72));let low=0,mid=0;
 for(let i=0;i<out.length;i++){const t=i/rate,n=random()*2-1;low+=(n-low)*.028;mid+=(n-mid)*.23;const thump=Math.sin(TAU*(95*t-45*t*t))*Math.exp(-t*12)*.8;const body=low*Math.exp(-t*7)*1.8;const crack=(n-mid)*Math.exp(-t*95)*.48;const glass=(mid-low)*Math.exp(-t*19)*.35;out[i]=Math.tanh(thump+body+crack+glass)*Math.min(1,t/.0015,(out.length-1-i)/(rate*.03));}
 out[0]=0;out[out.length-1]=0;return out;
}
