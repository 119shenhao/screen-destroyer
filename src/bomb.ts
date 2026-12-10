import {weaponFX,muzzle} from './engine-native/weapon-fx.ts';
import {ink,type Point} from './engine-native/shapes.ts';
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
export function createBomb(game:HTMLElement,nav:HTMLElement){
 const button=nav.querySelector<HTMLButtonElement>('#bomb')!,state=new BombState();
 const layer=document.createElement('canvas');layer.id='bomb-overlay';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';game.append(layer);
 layer.width=layer.height=1;const host=nativeScene(game.querySelector<HTMLCanvasElement>('#screen')!);let active=false,dirty=true;
 function draw(t:number){
  if(!dirty&&!state.animating&&!active)return;
  const w=game.clientWidth,h=game.clientHeight,r=renderRatio(w,h,'motion');const W=Math.round(w*r),H=Math.round(h*r);
  if(!W||!H)return;
  layer.width=layer.height=1;const hh=h/w*390;host.clearModels('bomb');host.setOverlay('bomb',undefined);
  const items:ModelPose[]=[],sparks:{x:number;y:number;s:number;age:number;seed:number}[]=[],charge=(x:number,y:number,age:number,seed:number)=>{const red=age>.8&&Math.floor(age*25)%2===0,asset=host.modelAtlas.asset('bomb-'+red,()=>bakeArt(62,78,31,48,ctx=>orbArt(ctx,red))),scale=.72+.28*Math.min(1,age/.10);items.push({asset,x,y,left:-31,top:-48,w:62,h:78,angle:0,sx:scale,sy:scale});sparks.push({x,y,s:scale,age,seed});};
  if(active&&!state.charges.length)charge(350,hh-69,0,1);for(const b of state.charges)charge(b.x*390,b.y*hh,Math.max(0,t-b.born),b.seed);if(items.length)host.setModels('bomb',items);
  if(sparks.length||state.blasts.length)host.setOverlay('bomb',()=>{const f=weaponFX(host);for(const b of sparks)for(let i=0;i<9;i++){const p=(b.age*5+i*.137)%1,a=b.seed+i*2.4,X=b.x+(13+Math.cos(a)*p*19)*b.s,Y=b.y+(-34+Math.sin(a)*p*19+6*p*p)*b.s;f.lines.path([[X,Y],[X+Math.cos(a)*3*b.s,Y+Math.sin(a)*3*b.s]],1.2*b.s,ink(i%2?0xffc452:0xfff5d5,1-p));}f.flush();
   for(const b of state.blasts){const a=Math.max(0,t-b.at),x=b.x*390,y=b.y*hh;if(a<.13){const k=1-a/.13;f.shapes.rect(0,0,390,hh,ink(0xfff6cf,k*.16));f.shapes.radial(x,y,45+a*600,[[0,ink(0xfffff5,k)],[.3,ink(0xffd166,k*.85)],[1,ink(0xff7216,0)]]);}
    for(let i=0;i<3;i++){const p=(a-i*.035)/.34;if(p<0||p>1)continue;f.ring(x,y,8+145*p,2.7*(1-p)+.5,ink(0xffebba,(1-p)*.55));}f.flush();
    for(let i=0;i<22;i++){const q=b.seed+i*2.399,dist=(35+i%7*10)*(1-Math.exp(-a*7)),px=x+Math.cos(q)*dist,py=y+Math.sin(q)*dist-a*22,r=5+a*20+i%4*2,alpha=Math.sin(Math.PI*Math.min(1,a/.85))*.18;f.shapes.radial(px,py,r,[[0,ink(0x2d2a27,alpha)],[1,ink(0x2d2a27,0)]],20);}f.flush();
   }
  });
  layer.dataset.pending=String(state.charges.length);layer.dataset.explosions=String(state.count);layer.dataset.blasts=String(state.blasts.length);dirty=false;
 }
 return {button,state,get active(){return active;},get animating(){return state.animating;},setActive(v:boolean){active=v;dirty=true;button.setAttribute('aria-pressed',String(v));},place(x:number,y:number,t:number){dirty=true;return state.place(x,y,t);},step(t:number,explode:(x:number,y:number)=>void){if(state.animating)dirty=true;state.step(t,explode);},shake:(t:number)=>state.shake(t),draw,reset(){state.reset();dirty=true;}};
}
export function bombSamples(rate:number,random:()=>number=Math.random){
 const out=new Float32Array(Math.floor(rate*.72));let low=0,mid=0;
 for(let i=0;i<out.length;i++){const t=i/rate,n=random()*2-1;low+=(n-low)*.028;mid+=(n-mid)*.23;const thump=Math.sin(TAU*(95*t-45*t*t))*Math.exp(-t*12)*.8;const body=low*Math.exp(-t*7)*1.8;const crack=(n-mid)*Math.exp(-t*95)*.48;const glass=(mid-low)*Math.exp(-t*19)*.35;out[i]=Math.tanh(thump+body+crack+glass)*Math.min(1,t/.0015,(out.length-1-i)/(rate*.03));}
 out[0]=0;out[out.length-1]=0;return out;
}
