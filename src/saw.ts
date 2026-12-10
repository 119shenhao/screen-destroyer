import {bakeArt,type ModelPose} from './engine-native/models.ts';
import type {EffectStamp} from './engine-native/effect-sprites.ts';
import {nativeScene} from './engine-native/scene.ts';
import {renderRatio,renderSize} from './resolution.ts';
import {FireSimulation,type FireSource} from './fire-particles.ts';
import {collectFire} from './engine-native/combustion.ts';
import {drillFireVolume} from './drill-audio.ts';
import {paintGlassFleck,glassAlpha} from './glass-spray.ts';
const TAU=2*Math.PI,clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const CELL=5,MAX_CELLS=6500;
export const SAW_SLOW=236.25,SAW_FAST=405;
// Use the measured pointer interval, including slower mobile frames, without counting a long idle pause.
export function sawMoveSpeed(distance:number,elapsed:number){return distance/clamp(elapsed,.008,.10);}
const HOT_CELL=18;
export function sawStage(depth:number){return depth>=1.8?4:depth>=1?3:depth>=.4?2:depth>0?1:0;}
export type Cut={ix:number;iy:number;x:number;y:number;depth:number;stage:number;angle:number;seed:number};
type Line={vertical:boolean;at:number;color:string;width:number};
export class SawDamage{
 cells=new Map<string,Cut>();lines:Line[]=[];stage=0;revision=0;H=844;
 private lastFault=-10;private dirty=new Set<string>();full=true;
 get count(){return this.cells.size;}
 reset(){this.cells.clear();this.lines=[];this.stage=0;this.lastFault=-10;this.revision++;this.dirty.clear();this.full=true;}
 takeDirty(){const d=[...this.dirty];this.dirty.clear();return d;}
 private mark(c:Cut){for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)this.dirty.add(Math.floor(c.x/64)+i+','+(Math.floor(c.y/64)+j));this.revision++;}
 contact(ax:number,ay:number,bx:number,by:number,w:number,h:number,dt:number,t:number,through=false,materialAt:(x:number,y:number)=>number=()=>0){
  if(w<=0||h<=0||dt<=0)return [] as Cut[];
  if(!this.count)this.H=h/w*390;
  const X=clamp(ax,0,1)*390,Y=clamp(ay,0,1)*this.H,U=clamp(bx,0,1)*390,V=clamp(by,0,1)*this.H;
  const dist=Math.hypot(U-X,V-Y),steps=Math.max(1,Math.ceil(dist/(CELL*.38))),seen=new Set<string>(),out:Cut[]=[];
  const angle=dist>.3?Math.atan2(V-Y,U-X):undefined;
  for(let j=0;j<=steps;j++){
   const x=X+(U-X)*j/steps,y=Y+(V-Y)*j/steps,ix=Math.round(x/CELL),iy=Math.round(y/CELL),key=ix+','+iy;
   if(seen.has(key))continue;seen.add(key);
   const material=materialAt(ix*CELL/390,iy*CELL/this.H);if(material>=4)continue;
   let c=this.cells.get(key);
   if(!c){if(this.count>=MAX_CELLS)continue;c={ix,iy,x:ix*CELL,y:iy*CELL,depth:0,stage:0,angle:angle??0,seed:Math.random()};this.cells.set(key,c);}
   const old=c.stage;
   c.depth=Math.max(c.depth,material>=3?1:material>=2?.4:0);
   c.depth=through?Math.max(c.depth,2.2):Math.min(2.5,c.depth+Math.max(.008,Math.min(.05,dt)*Math.min(1,CELL/Math.max(CELL,dist))));
   c.stage=sawStage(c.depth);if(angle!==undefined&&old===0)c.angle=angle;
   this.stage=Math.max(this.stage,c.stage);if(old!==c.stage)this.mark(c);
   if(old<2&&c.stage>=2&&this.lines.length<22&&t-this.lastFault>.25){
    const vertical=this.lines.length%3!==2,extent=vertical?390:this.H;
    const at=clamp((vertical?c.x:c.y)+(c.seed-.5)*24,2,extent-2);
    if(!this.lines.some(l=>l.vertical===vertical&&Math.abs(l.at-at)<3)){
     this.lines.push({vertical,at,color:['#29eaff','#63ef26','#f326d9','#fff02a'][this.lines.length%4],width:.75+c.seed*1.2});
     this.full=true;this.lastFault=t;
    }
   }
   out.push(c);
  }
  return out;
 }
}
// A stroke owns its carry state. Existing remote fires never prime a new cut.
export class SawStroke{
 carry=false;private overload=0;
 reset(){this.carry=false;this.overload=0;}
 contact(d: SawDamage,ax:number,ay:number,bx:number,by:number,w:number,h:number,dt:number,t:number,speed:number,materialAt:(x:number,y:number)=>number=()=>0){
  if(speed>SAW_FAST)this.reset();
  else if(this.carry){
   this.overload=speed>SAW_SLOW?this.overload+Math.max(0,dt):Math.max(0,this.overload-dt*2);
   if(this.overload>=.18)this.reset();
  }
  const cuts=d.contact(ax,ay,bx,by,w,h,dt,t,this.carry,materialAt);
  const tip=cuts[cuts.length-1];
  if(speed<=SAW_SLOW&&tip?.stage===4&&Math.round(bx*390/CELL)===tip.ix&&Math.round(by*d.H/CELL)===tip.iy)this.carry=true;
  return cuts;
 }
}
export function sawShake(t:number,spin:number,material:number){
 const k=clamp(spin,0,1)*(material>=3?1.35:1);
 return {x:(Math.sin(t*TAU*29)*3.2+Math.sin(t*TAU*17)*1.1)*k,y:(Math.cos(t*TAU*33)*1.8+Math.sin(t*TAU*21)*.8)*k,scale:1+.025*k};
}
export function sawFleck(angle:number,scale:number,spark:boolean,random:()=>number=Math.random){
 const a=angle+(random()-.5)*1.7,speed=(spark?350+random()*290:270+random()*180)*scale;
 return {vx:Math.cos(a)*speed,vy:Math.sin(a)*speed-22*scale,size:(1.3+random()*2.1)*scale,life:.42+random()*.24,angle:random()*TAU,spin:(random()-.5)*27};
}
function cutStroke(g:CanvasRenderingContext2D,c:Cut,width:number,color:string){
 const dx=Math.cos(c.angle)*3.8,dy=Math.sin(c.angle)*3.8;g.lineCap='round';g.lineWidth=width;g.strokeStyle=color;
 g.beginPath();g.moveTo(c.x-dx,c.y-dy);g.lineTo(c.x+dx,c.y+dy);g.stroke();
}
function paintCuts(g:CanvasRenderingContext2D,cells:Cut[]){
 // Material passes keep dark display cores free of glass even at overlapping turns.
 for(const c of cells){
  cutStroke(g,c,c.stage===1?6: c.stage===2?13:19,'rgba(39,57,67,.78)');
  cutStroke(g,c,c.stage===1?3.2:c.stage===2?10:15,'#d1e5eb');
  if(c.stage===1){
   for(const sign of [-1,1]){const a=c.angle+sign*(.7+c.seed*.6),L=6+c.seed*9;
    g.beginPath();g.moveTo(c.x,c.y);g.lineTo(c.x+Math.cos(a)*L*.58,c.y+Math.sin(a)*L*.58);g.lineTo(c.x+Math.cos(a+.25)*L,c.y+Math.sin(a+.25)*L);g.strokeStyle='rgba(232,250,255,.78)';g.lineWidth=.75;g.stroke();}
  }
 }
 for(const c of cells)if(c.stage>=2){
  cutStroke(g,c,c.stage===2?9:14,c.stage===2?'#463347':'#181d1b');
  cutStroke(g,c,c.stage===2?7:11,'#0d1116');
 }
 for(const c of cells)if(c.stage>=3){
  cutStroke(g,c,8,c.stage===4?'#342b22':'#385645');
  if(c.stage===3){g.strokeStyle=c.seed>.5?'#b8a36a':'#769d6a';g.lineWidth=.9;g.beginPath();g.moveTo(c.x-2,c.y+2);g.lineTo(c.x,c.y-2);g.lineTo(c.x+2,c.y-2);g.stroke();if(c.seed>.79){g.fillStyle='#1b2526';g.fillRect(c.x-2,c.y-1.4,4,2.8);}}
  else{cutStroke(g,c,5,'#151315');}
 }
}
type Fleck=ReturnType<typeof sawFleck>&{x:number;y:number;ox:number;oy:number;age:number;kind:'glass'|'spark'|'dust'|'bug'};
type Smoke={x:number;y:number;age:number;life:number;vx:number;vy:number;size:number};
type Hot={x:number;y:number;smoke:number;fire:number;nextSmoke:number};
export function createSaw(game:HTMLElement,nav:HTMLElement){
 const state=new SawDamage(),damage=document.createElement('canvas'),tool=document.createElement('canvas');
 damage.id='saw-damage';tool.id='saw-overlay';for(const cv of [damage,tool]){cv.style.pointerEvents='none';cv.setAttribute('aria-hidden','true');}
 const faults=game.querySelector('#display-faults');if(faults)faults.before(damage);else game.append(damage);game.append(tool);tool.style.zIndex='1';
 const c=damage.getContext('2d'),g=tool.getContext('2d'),button=nav.querySelector<HTMLButtonElement>('#saw')!;
 const fire=new FireSimulation(),hot=new Map<string,Hot>(),stroke=new SawStroke();let smoke:Smoke[]=[],flecks:Fleck[]=[];
 let active=false,held=false,x=.5,y=.35,lx=x,ly=y,spin=0,material=0,phase=0,last=0,lastDraw=0,revision=-1,fireVolume=0,glassBurst=false,nextGlass=0,nextSpark=0,angle=0;
 let inputSpeed=0,lastMotion=0,lastAim=0,pendingFast=false,tipHot='';
 const sprite=document.createElement('canvas');sprite.width=sprite.height=64;const sc=sprite.getContext('2d');
 if(sc){const z=sc.createRadialGradient(32,32,1,32,32,31);z.addColorStop(0,'rgba(70,73,77,.75)');z.addColorStop(.5,'rgba(110,113,117,.37)');z.addColorStop(1,'rgba(130,135,140,0)');sc.fillStyle=z;sc.fillRect(0,0,64,64);}
 function aim(nx:number,ny:number,t=performance.now()/1000){
  const w=game.clientWidth,h=game.clientHeight,dist=Math.hypot((nx-x)*390,(ny-y)*h*390/Math.max(1,w));
  if(held&&dist>.01){inputSpeed=sawMoveSpeed(dist,t-lastAim);lastMotion=t;if(inputSpeed>SAW_FAST)pendingFast=true;}
  lastAim=t;x=nx;y=ny;
 }
 function setActive(on:boolean){active=on;button.setAttribute('aria-pressed',String(on));if(!on){stop();spin=0;}else{x=.5;y=.35;}}
 function start(nx:number,ny:number,t:number){stroke.reset();held=false;aim(nx,ny,t);lx=x;ly=y;last=t;lastAim=t;lastMotion=0;inputSpeed=0;pendingFast=false;tipHot='';held=true;material=0;nextGlass=t;nextSpark=t;}
 function stop(){held=false;stroke.reset();pendingFast=false;inputSpeed=0;tipHot='';}
 function heat(cut:Cut,t:number){
  if(cut.stage<3)return;
  const key=Math.round(cut.x/HOT_CELL)+','+Math.round(cut.y/HOT_CELL);
  let a=hot.get(key);if(!a){a={x:cut.x/390,y:cut.y/state.H,smoke:0,fire:0,nextSmoke:t};hot.set(key,a);}
  a.smoke=Math.max(a.smoke,t+(cut.stage===4?5:2.4));if(cut.stage===4)a.fire=t+3.5;
  return key;
 }
 function step(t:number,hitBug:(x:number,y:number)=>boolean,materialAt:(x:number,y:number)=>number=()=>0){
  glassBurst=false;const dt=last?clamp(t-last,0,.05):0;last=t;
  spin=clamp(spin+dt*(held?5:-4.5),0,1);phase=(phase+dt*spin*200)%10000;
  if(!held||!active||dt<=0)return;
  const w=game.clientWidth,h=game.clientHeight,s=Math.min(w/390,h/350);
  const dx=(x-lx)*w,dy=(y-ly)*h;if(Math.hypot(dx,dy)>1)angle=Math.atan2(dy,dx);
  const speed=pendingFast?Math.max(SAW_FAST+1,inputSpeed):t-lastMotion<.10?inputSpeed:0;pendingFast=false;
  const hit=hitBug(x*w,y*h);tipHot='';
  if(hit){material=5;stroke.reset();}else{
   const cuts=stroke.contact(state,lx,ly,x,y,w,h,dt,t,speed,materialAt);
   if(cuts.length){material=cuts[cuts.length-1].stage;for(const cut of cuts)heat(cut,t);
    const tip=cuts[cuts.length-1];if(tip.stage===4)tipHot=heat(tip,t)??'';
   }else{material=0;stroke.reset();}
  }
  lx=x;ly=y;
  if(material===1&&t>=nextGlass){glassBurst=true;nextGlass=t+.075;}
  const emitted=material>0?Math.min(6,Math.ceil(dt*125)):0;
  // The return run of the chain carries debris toward the motor; the wider spray clears the touch point.
  const baseX=x>.5?0:w,baseY=h,throwAngle=Math.atan2(baseY-y*h,baseX-x*w)-.55;
  for(let i=0;i<emitted;i++){
   const kind=material===1?'glass':material===5?'bug':material>=3&&Math.random()<(stroke.carry?.82:.62)?'spark':'dust';
   const p=sawFleck(throwAngle,s,kind==='spark');
   flecks.push({...p,x:x*w,y:y*h,ox:x*w,oy:y*h,age:0,kind});
  }
  if(flecks.length>200)flecks.splice(0,flecks.length-200);
 }
 function drawDamage(w:number,h:number,ratio:number){
  const pw=Math.round(w*ratio),ph=Math.round(h*ratio),resized=damage.width!==pw||damage.height!==ph;
  if(resized){damage.width=pw;damage.height=ph;}
  if(!c||(!resized&&revision===state.revision))return;
  const sx=pw/390,sy=ph/state.H;c.setTransform(sx,0,0,sy,0,0);
  const dirty=state.takeDirty(),all=[...state.cells.values()];
  function region(X:number,Y:number,W:number,H:number,cells:Cut[]){
   c!.save();c!.beginPath();c!.rect(X,Y,W,H);c!.clip();c!.clearRect(X,Y,W,H);
   for(const l of state.lines){c!.fillStyle=l.color;c!.globalAlpha=.85;if(l.vertical)c!.fillRect(l.at,0,l.width,state.H);else c!.fillRect(0,l.at,390,l.width);}
   c!.globalAlpha=1;paintCuts(c!,cells);c!.restore();
  }
  if(resized||state.full){region(0,0,390,state.H,all);state.full=false;}
  else for(const key of dirty){const [ix,iy]=key.split(',').map(Number),X=ix*64,Y=iy*64;if(X>=390||Y>=state.H||X+64<=0||Y+64<=0)continue;
   const cells:Cut[]=[];for(let a=Math.floor((X-25)/CELL);a<=Math.ceil((X+89)/CELL);a++)for(let b=Math.floor((Y-25)/CELL);b<=Math.ceil((Y+89)/CELL);b++){const item=state.cells.get(a+','+b);if(item)cells.push(item);}
   region(X,Y,64,64,cells);
  }
  revision=state.revision;
 }
 const host=nativeScene(game.querySelector<HTMLCanvasElement>('#screen')!);
 function model(g:CanvasRenderingContext2D,w:number,h:number,t:number){
  const s=Math.min(w/390,h/350),right=held?x<=.5:true,bx=right?w-36*s:36*s,by=h-12*s;
  const tx=held?x*w:w*.47,ty=held?y*h:h*.72,a=Math.atan2(ty-by,tx-bx);
  const tipX=held?tx:bx+Math.cos(a)*195*s,tipY=held?ty:by+Math.sin(a)*195*s;
  g.save();g.translate(tipX,tipY);g.rotate(a+Math.PI);g.scale(s,s*(right?1:-1));
  const tools=(g:CanvasRenderingContext2D)=>{  const grad=(x1:number,y1:number,x2:number,y2:number,colors:string[])=>{const z=g.createLinearGradient(x1,y1,x2,y2);colors.forEach((v,i)=>z.addColorStop(i/(colors.length-1),v));return z;};
  const round=(x:number,y:number,w:number,h:number,r:number,fill:string|CanvasGradient,stroke='#242a2e',lw=1)=>{g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill();g.strokeStyle=stroke;g.lineWidth=lw;g.stroke();};
return {grad,round};};const barArt=(g:CanvasRenderingContext2D)=>{const {grad,round}=tools(g);  // Steel guide bar and continuous moving chain around its rounded nose.
  round(0,-13,122,26,13,grad(0,-13,0,13,['#42494d','#9da9b1','#454b51']),'#24282b',2);
  round(5,-8,116,16,8,grad(0,-8,0,8,['#aab7bf','#e0e7eb','#77868e']),'#8d979d');
};const motorArt=(g:CanvasRenderingContext2D)=>{const {grad,round}=tools(g);  g.strokeStyle='#252b2d';g.lineWidth=8;g.lineJoin='round';g.beginPath();g.moveTo(132,-19);g.lineTo(141,-38);g.lineTo(177,-36);g.lineTo(186,-15);g.stroke();
  g.strokeStyle='#50575c';g.lineWidth=2;g.stroke();
  round(115,-22,78,48,9,grad(115,-22,115,26,['#ffc078','#e17b25','#a84a12']),'#542e18',1.7);
  round(130,-12,41,27,4,grad(130,-12,130,15,['#42494d','#22292e']),'#783b17');
  for(let i=0;i<5;i++){g.strokeStyle='#7c858a';g.lineWidth=1.3;g.beginPath();g.moveTo(135+i*6,-6);g.lineTo(135+i*6,9);g.stroke();}
  round(113,-19,10,42,3,'#41494f','#20292e');round(177,-13,14,25,4,'#30363b');
  g.strokeStyle='#282e32';g.lineWidth=9;g.beginPath();g.moveTo(188,6);g.lineTo(213,11);g.lineTo(218,32);g.lineTo(181,32);g.lineTo(175,24);g.stroke();
  g.strokeStyle='#61686a';g.lineWidth=2;g.stroke();};
  const angle=a+Math.PI,mirror=right?1:-1,C=Math.cos(angle),S=Math.sin(angle),u=390/w,items:ModelPose[]=[],pose=(asset:ReturnType<typeof host.modelAtlas.asset>,px:number,py:number,left:number,top:number,w:number,h:number,rot=0)=>({asset,x:(tipX+C*px*s-S*py*s*mirror)*u,y:(tipY+S*px*s+C*py*s*mirror)*u,left,top,w,h,angle:angle+rot*mirror,sx:s*u,sy:s*mirror*u});
  if(host.nativeObjects){items.push(pose(host.modelAtlas.asset('saw-guide',()=>bakeArt(128,32,3,16,barArt)),0,0,-3,-16,128,32));}else barArt(g);
  const pathLength=2*96+TAU*11;
  for(let i=0;i<Math.floor(pathLength/6);i++){
   let d=(i*6+phase)%pathLength,px=0,py=0,rot=0;
   if(d<96){px=13+d;py=-11;}
   else if((d-=96)<Math.PI*11){const z=-Math.PI/2+d/11;px=109+Math.cos(z)*11;py=Math.sin(z)*11;rot=z+Math.PI/2;}
   else if((d-=Math.PI*11)<96){px=109-d;py=11;rot=Math.PI;}
   else{d-=96;const z=Math.PI/2+d/11;px=13+Math.cos(z)*11;py=Math.sin(z)*11;rot=z+Math.PI/2;}
   if(host.nativeObjects){const color=i%2?'#d5dfe5':'#818b92',asset=host.modelAtlas.asset('saw-link-'+i%2,()=>bakeArt(8,9,4,5,ctx=>{ctx.fillStyle='#30363a';ctx.fillRect(-2.5,-2,5,4);ctx.fillStyle=color;ctx.fillRect(-1.8,-3.8,3.5,2.2);}));items.push(pose(asset,px,py,-4,-5,8,9,rot));}else{
   g.save();g.translate(px,py);g.rotate(rot);g.fillStyle='#30363a';g.fillRect(-2.5,-2,5,4);g.fillStyle=i%2?'#d5dfe5':'#818b92';g.fillRect(-1.8,-3.8,3.5,2.2);g.restore();
   }
  }
  const jx=held?Math.sin(t*TAU*35)*spin:0,jy=held?Math.cos(t*TAU*30)*spin:0;if(host.nativeObjects){items.push(pose(host.modelAtlas.asset('saw-motor',()=>bakeArt(120,88,-108,46,motorArt)),jx,jy,108,-46,120,88));host.setModels('saw',items);}else{g.translate(jx,jy);motorArt(g);}g.restore();
 }
 function draw(t:number){host.clearModels('saw');
  const w=game.clientWidth,h=game.clientHeight,ratio=renderRatio(w,h,'motion');if(!w||!h)return;
  drawDamage(w,h,renderRatio(w,h,'model'));damage.dataset.cells=String(state.count);damage.dataset.stage=String(state.stage);damage.dataset.lines=String(state.lines.length);
  if(!g)return;const pw=Math.round(w*ratio),ph=Math.round(h*ratio);if(tool.width!==pw||tool.height!==ph){tool.width=pw;tool.height=ph;}
  g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
  const fireDt=lastDraw?clamp(t-lastDraw,0,.12):0,dt=Math.min(.05,fireDt);lastDraw=t;const s=Math.min(w/390,h/350);
  let far=0;flecks=flecks.filter(p=>p.age<p.life);const gpu:EffectStamp[]=[],u=390/w;
  for(const p of flecks){p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=260*s*dt;g.globalAlpha=glassAlpha(p.age,p.life);
   if(host.nativeObjects){const alpha=glassAlpha(p.age,p.life);if(p.kind==='glass'&&alpha>.4&&Math.hypot(p.x-p.ox,p.y-p.oy)>45*s&&p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h)far++;if(p.kind==='glass')gpu.push({kind:'glass',x:p.x*u,y:p.y*u,w:p.size*2.5*u,h:p.size*2.5*u,alpha,angle:p.angle+p.spin*p.age});else if(p.kind==='spark'){const dx=p.vx*.021,dy=p.vy*.021;gpu.push({kind:'white',x:(p.x-dx*.5)*u,y:(p.y-dy*.5)*u,w:Math.hypot(dx,dy)*u,h:p.size*.56*u,alpha,angle:Math.atan2(dy,dx),tint:p.age<.12?[1,240/255,165/255]:[239/255,140/255,43/255]});}else gpu.push({kind:'white',x:(p.x+p.size*.5)*u,y:(p.y+p.size*.5)*u,w:p.size*u,h:p.size*u,alpha,angle:0,tint:p.kind==='bug'?[173/255,135/255,84/255]:[157/255,166/255,155/255]});continue;}
   if(p.kind==='glass'){if(g.globalAlpha>.4&&Math.hypot(p.x-p.ox,p.y-p.oy)>45*s&&p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h)far++;
    g.save();g.translate(p.x,p.y);g.rotate(p.angle+p.spin*p.age);paintGlassFleck(g,p.size);g.restore();}
   else if(p.kind==='spark'){g.strokeStyle=p.age<.12?'#fff0a5':'#ef8c2b';g.lineWidth=p.size*.56;g.beginPath();g.moveTo(p.x,p.y);g.lineTo(p.x-p.vx*.021,p.y-p.vy*.021);g.stroke();}
   else{g.fillStyle=p.kind==='bug'?'#ad8754':'#9da69b';g.fillRect(p.x,p.y,p.size,p.size);}
  }g.globalAlpha=1;
  let fires=0,smokers=0;const sources:FireSource[]=[];
  for(const [key,a] of hot){if(t>=a.smoke&&t>=a.fire){hot.delete(key);continue;}
   const X=a.x*w,Y=a.y*h;
   if(t<a.smoke){smokers++;if(t>=a.nextSmoke){a.nextSmoke=t+.095;smoke.push({x:X,y:Y,age:0,life:1.5+Math.random()*.6,vx:(Math.random()-.5)*18*s,vy:-(25+Math.random()*22)*s,size:(14+Math.random()*9)*s});}}
   if(t<a.fire){fires++;const tip=held&&key===tipHot;const fade=clamp((a.fire-t)/.85,0,1);sources.push({id:key,x:X,y:Y,scale:s,rate:tip?160:120,fade});}
  }
  if(smoke.length>85)smoke.splice(0,smoke.length-85);smoke=smoke.filter(p=>p.age<p.life);
  for(const p of smoke){p.age+=dt;p.x+=p.vx*dt+Math.sin(p.age*4)*dt*5*s;p.y+=p.vy*dt;const u=p.age/p.life,size=p.size*(1+u*2.4);const alpha=Math.min(1,u*8)*(1-u)*.54;if(host.nativeObjects)gpu.push({kind:'saw-smoke',x:p.x*390/w,y:p.y*390/w,w:size*390/w,h:size*390/w,alpha,angle:0});else{g.globalAlpha=alpha;g.drawImage(sprite,p.x-size/2,p.y-size/2,size,size);}}g.globalAlpha=1;
  host.setForeground('saw',gpu);fire.step(sources,fireDt);collectFire(game,'saw',fire.particles);fireVolume=drillFireVolume(fires,fire.particles.length);
  if(active)model(g,w,h,t);
  tool.dataset.active=String(active);tool.dataset.running=String(held);tool.dataset.spin=spin.toFixed(3);tool.dataset.material=String(material);tool.dataset.farGlass=String(far);tool.dataset.smoke=String(smokers);tool.dataset.flames=String(fires);tool.dataset.fireParticles=String(fire.particles.length);tool.dataset.phase=phase.toFixed(2);tool.dataset.burnCarry=String(stroke.carry);tool.dataset.moveSpeed=(t-lastMotion<.10?inputSpeed:0).toFixed(1);damage.dataset.throughCells=String([...state.cells.values()].filter(c=>c.stage===4).length);
 }
 function reset(){state.reset();stop();held=false;spin=0;material=0;phase=0;last=0;flecks=[];smoke=[];hot.clear();fire.reset();fireVolume=0;glassBurst=false;}
 function burnSources(t:number){const w=game.clientWidth,h=game.clientHeight,s=Math.min(w/390,h/350),out:{x:number;y:number;radius:number;strength:number}[]=[];for(const a of hot.values())if(a.fire>t)out.push({x:a.x*w,y:a.y*h,radius:19*s,strength:clamp((a.fire-t)/.85,0,1)});return out;}
 return {state,button,aim,start,stop,setActive,step,draw,reset,burnSources,get active(){return active;},get held(){return held;},get spin(){return spin;},get material(){return material;},get burnCarry(){return stroke.carry;},get fireVolume(){return fireVolume;},get glassBurst(){return glassBurst;},get animating(){return held||spin>.001||flecks.length>0||smoke.length>0||hot.size>0||fire.particles.length>0;}};
}
