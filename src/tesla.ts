import {bakeArt,type ModelPose} from './engine-native/models.ts';
import {nativeScene} from './engine-native/scene.ts';
import {renderRatio,renderSize} from './resolution.ts';
const TAU=Math.PI*2;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export const PULSE=.09;
type Point={x:number;y:number};
type Scar=Point&{dose:number;seed:number};
export class TeslaState{
 held=false;x=.5;y=.35;pulses=0;next=0;revision=0;stage=0;
 scars=new Map<string,Scar>();
 start(x:number,y:number,t:number){this.aim(x,y);this.held=true;this.next=t;}
 aim(x:number,y:number){this.x=clamp(x,0,1);this.y=clamp(y,0,1);}
 stop(){this.held=false;}
 step(t:number,w:number,h:number,pulse:(x:number,y:number)=>void){
  if(!this.held||t+1e-8<this.next||w<=0||h<=0)return false;
  this.next=t+PULSE;this.pulses++;pulse(this.x*w,this.y*h);
  const key=Math.round(this.x*390/19)+':'+Math.round(this.y*h/w*390/19);
  let scar=this.scars.get(key);
  if(!scar&&this.scars.size<320){scar={x:this.x,y:this.y,dose:0,seed:Math.random()*TAU};this.scars.set(key,scar);}
  if(scar&&scar.dose<1){scar.dose=Math.min(1,scar.dose+.135);this.revision++;if(scar.dose>=.52)this.stage=3;else if(!this.stage)this.stage=1;}
  return true;
 }
 reset(){this.stop();this.scars.clear();this.pulses=0;this.stage=0;this.revision++;}
}
export function arcPoints(a:Point,b:Point,random:()=>number=Math.random,roughness=1){
 const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),n=Math.max(3,Math.min(36,Math.ceil(d/10))),out=[a];
 for(let i=1;i<n;i++){const u=i/n,j=(random()-.5)*Math.min(24,d*.32)*roughness*Math.sin(Math.PI*u);out.push({x:a.x+dx*u-dy/Math.max(1,d)*j,y:a.y+dy*u+dx/Math.max(1,d)*j});}
 out.push(b);return out;
}
function path(c:CanvasRenderingContext2D,p:Point[]){c.beginPath();c.moveTo(p[0].x,p[0].y);for(const q of p.slice(1))c.lineTo(q.x,q.y);}
function arc(c:CanvasRenderingContext2D,p:Point[],power=1){
 for(const [width,color] of [[8,'rgba(34,85,255,.19)'],[3.8,'rgba(74,160,255,.66)'],[1.25,'rgba(233,249,255,.98)']] as const){path(c,p);c.strokeStyle=color;c.lineWidth=width*power;c.stroke();}
}
function coil(c:CanvasRenderingContext2D,x:number,y:number,angle:number,on:boolean){
 c.save();c.translate(x,y);c.rotate(angle);
 const g=c.createLinearGradient(0,-17,0,17);g.addColorStop(0,'#aabac8');g.addColorStop(.23,'#576b7c');g.addColorStop(.65,'#24313c');g.addColorStop(1,'#101a22');
 c.fillStyle=g;c.strokeStyle='#8b9da8';c.lineWidth=1;c.fillRect(-79,-16,44,32);c.strokeRect(-79,-16,44,32);
 c.fillStyle='#25313d';c.fillRect(-70,11,16,23);c.strokeRect(-70,11,16,23);
 c.fillStyle='#14232e';c.fillRect(-39,-11,31,22);
 for(let i=0;i<7;i++){c.fillStyle=i%2?'#c18c52':'#81502d';c.fillRect(-39+i*4.3,-13,2.7,26);c.fillStyle='#f1c18a';c.fillRect(-39+i*4.3,-12,1,24);}
 c.fillStyle='#647784';c.fillRect(-10,-5,10,10);
 const ball=c.createRadialGradient(-1,-3,1,0,0,9);ball.addColorStop(0,on?'#fff':'#e0eaf0');ball.addColorStop(.42,on?'#79bbff':'#95a9b7');ball.addColorStop(1,'#253849');c.fillStyle=ball;c.beginPath();c.arc(0,0,9,0,TAU);c.fill();
 c.fillStyle=on?'#a9f2ff':'#49687a';c.fillRect(-73,-7,5,5);c.restore();
}
export function createTesla(game:HTMLElement,nav:HTMLElement){
 const button=nav.querySelector<HTMLButtonElement>('#tesla')!,state=new TeslaState();
 function canvas(id:string,z:string){const layer=document.createElement('canvas');layer.id=id;layer.setAttribute('aria-hidden','true');Object.assign(layer.style,{pointerEvents:'none',zIndex:z});game.append(layer);return layer;}
 const damage=canvas('tesla-damage','0'),layer=canvas('tesla-overlay','1'),dc=damage.getContext('2d')!,c=layer.getContext('2d')!;
 const host=nativeScene(game.querySelector<HTMLCanvasElement>('#screen')!);let nativeLast=host.nativeObjects;
 let active=false,dirty=true,seen=-1,arcAt=-1,arcs:Point[][]=[];
 function draw(t:number){
  const w=game.clientWidth,h=game.clientHeight,r=renderRatio(w,h,'model'),W=Math.round(w*r),H=Math.round(h*r);if(!W||!H)return;
  if(layer.width!==W||layer.height!==H){for(const a of [damage,layer]){a.width=W;a.height=H;}dirty=true;seen=-1;}
  const s=W/390,hh=H/s;
  if(seen!==state.revision){
   dc.setTransform(s,0,0,s,0,0);dc.clearRect(0,0,390,hh);
   for(const m of state.scars.values()){
    const x=m.x*390,y=m.y*hh,r=7+21*m.dose;
    const g=dc.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,m.dose>=.52?'rgba(5,8,17,.96)':'rgba(46,26,54,.58)');g.addColorStop(.45,'rgba(39,19,43,'+m.dose*.87+')');g.addColorStop(.76,'rgba(139,67,36,'+m.dose*.53+')');g.addColorStop(1,'rgba(95,42,22,0)');dc.fillStyle=g;dc.fillRect(x-r,y-r,r*2,r*2);
    if(m.dose>=.52){dc.save();dc.beginPath();dc.arc(x,y,r*.76,0,TAU);dc.clip();for(let i=0;i<5;i++){dc.fillStyle=['#1d9cd5','#bc42ad','#54bf75'][i%3];dc.globalAlpha=.45;dc.fillRect(x+(i-2)*3,y-r*.65+Math.sin(m.seed+i)*4,1.1,r*1.3);}dc.restore();}
   }
   seen=state.revision;damage.dataset.scars=String(state.scars.size);damage.dataset.stage=String(state.stage);
  }
  if(nativeLast!==host.nativeObjects){nativeLast=host.nativeObjects;dirty=true;}
  if(!dirty&&!state.held)return;
  c.setTransform(s,0,0,s,0,0);c.clearRect(0,0,390,hh);
  host.clearModels('tesla');if(active){
   const target={x:state.x*390,y:state.y*hh},tip={x:state.x>.57?68:322,y:Math.max(55,hh-82)};
   const angle=state.held?Math.atan2(target.y-tip.y,target.x-tip.x):state.x>.57?-Math.PI*.25:-Math.PI*.75;
   if(host.nativeObjects){const on=state.held,asset=host.modelAtlas.asset('tesla-'+on,()=>bakeArt(98,60,85,22,ctx=>coil(ctx,0,0,0,on)));host.setModels('tesla',[{asset,x:tip.x,y:tip.y,left:-85,top:-22,w:98,h:60,angle,sx:1,sy:1}]);}else coil(c,tip.x,tip.y,angle,state.held);
   if(state.held){
    const frame=Math.floor(t*25);
    if(arcAt!==frame||dirty){arcAt=frame;const main=arcPoints(tip,target);arcs=[main];for(let j=0;j<4;j++){const root=main[Math.min(main.length-1,Math.floor(main.length*(.43+j*.14)))],a=Math.random()*TAU,dist=17+Math.random()*41;arcs.push(arcPoints(root,{x:target.x+Math.cos(a)*dist,y:target.y+Math.sin(a)*dist},Math.random,.72));}}
    c.lineCap='round';c.lineJoin='round';for(let i=0;i<arcs.length;i++)arc(c,arcs[i],i===0?1:.57);
    const glow=c.createRadialGradient(target.x,target.y,0,target.x,target.y,32);glow.addColorStop(0,'rgba(210,242,255,.78)');glow.addColorStop(.22,'rgba(91,165,255,.39)');glow.addColorStop(1,'rgba(57,80,255,0)');c.fillStyle=glow;c.fillRect(target.x-32,target.y-32,64,64);
   }
  }
  layer.dataset.held=String(state.held);layer.dataset.pulses=String(state.pulses);layer.dataset.arcs=String(active&&state.held?arcs.length:0);dirty=false;
 }
 return {button,state,get active(){return active;},setActive(v:boolean){active=v;dirty=true;button.setAttribute('aria-pressed',String(v));},start(x:number,y:number,t:number){state.start(x,y,t);dirty=true;},aim(x:number,y:number){state.aim(x,y);dirty=true;},stop(){state.stop();dirty=true;},step:(t:number,pulse:(x:number,y:number)=>void)=>state.step(t,game.clientWidth,game.clientHeight,pulse),draw,reset(){state.reset();dirty=true;}};
}
export function teslaSamples(rate:number,random:()=>number=Math.random){
 const out=new Float32Array(Math.floor(rate*1.2));let prev=0,crack=0;
 for(let i=0;i<out.length;i++){const t=i/rate,n=random()*2-1;if(random()<.009)crack=.25+random()*.75;crack*=.967;const buzz=(Math.sin(TAU*110*t)+.42*Math.sin(TAU*220*t)+.15*Math.sin(TAU*440*t))*.20;const snap=(n-prev)*crack*.44;prev=n;out[i]=Math.tanh(buzz+snap)*Math.min(1,t/.008,(out.length-1-i)/(rate*.008));}
 out[0]=0;out[out.length-1]=0;return out;
}
