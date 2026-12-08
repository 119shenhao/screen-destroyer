// Persistent crawling insects, independent of selected tool. Coordinates are CSS pixels.
export const palettes=[
 {name:'amber',light:'#bc824c',mid:'#89512b',dark:'#4d2916',edge:'#2c170d',shield:'#d2a168',leg:'#a66e40'},
 {name:'chestnut',light:'#9b593b',mid:'#713820',dark:'#3d2116',edge:'#24150f',shield:'#b97a50',leg:'#955e39'},
 {name:'dark-brown',light:'#76513d',mid:'#513323',dark:'#302017',edge:'#1c130e',shield:'#926b4b',leg:'#78543a'},
 {name:'near-black',light:'#504139',mid:'#352822',dark:'#211916',edge:'#140f0d',shield:'#74604f',leg:'#634c38'},
 {name:'reddish',light:'#b26a41',mid:'#803c24',dark:'#4b2318',edge:'#2b170e',shield:'#c78b56',leg:'#a76039'}
] as const;
export type Bug={x:number;y:number;angle:number;turn:number;speed:number;size:number;phase:number;flee:number;palette:number;pause:number;untilPause:number;shape:number;antenna:number;injury?:{remaining:number;total:number;headless:boolean;steer:number;nextTurn:number}};
type Spray={angle:number;distance:number;radius:number;stretch:number;duration:number;spin:number;rotation:number;kind:'drop'|'shell'|'leg';tone:number};
type Mark={x:number;y:number;angle:number;size:number;age:number;palette:number;pattern:number;spray:Spray[];rim:number[];flatten:number;shift:number;body:'full'|'head'|'stain'|'collapse';headless:boolean};
const TAU=Math.PI*2;
const rand=(a:number,b:number)=>a+Math.random()*(b-a);
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const bands=[[17,23],[24,30],[31,36],[37,42],[43,49]] as const;
export function spawnBug(w:number,h:number,band=Math.floor(rand(0,bands.length)),palette=Math.floor(rand(0,palettes.length)),point?:{x:number;y:number}):Bug{
 const [lo,hi]=bands[band],size=rand(lo,hi),m=size*.65;
 const x=point?clamp(point.x,0,w):rand(Math.min(m,w/2),Math.max(w/2,w-m));
 const y=point?clamp(point.y,0,h):rand(Math.min(m,h/2),Math.max(h/2,h-m));
 return {x,y,angle:rand(-Math.PI,Math.PI),turn:rand(-1,1),speed:rand(36,79)*(1.15-size/150),size,phase:rand(0,TAU),flee:0,palette,pause:0,untilPause:rand(.8,4),shape:rand(.85,1.12),antenna:rand(.85,1.2)};
}
function shuffleFive(){
 const order=[0,1,2,3,4];for(let i=order.length-1;i>0;i--){const j=Math.floor(rand(0,i+1));[order[i],order[j]]=[order[j],order[i]];}
 return order;
}
export function advanceBug(b:Bug,dt:number,w:number,h:number){
 dt=clamp(dt,0,.05);b.flee=Math.max(0,b.flee-dt);
 if(b.injury){
  const j=b.injury;j.remaining=Math.max(0,j.remaining-dt);
  j.nextTurn-=dt;
  if(j.nextTurn<=0){j.steer=rand(-9,9);j.nextTurn=rand(.09,.34);}
  const energy=clamp(j.remaining/j.total,0,1),stop=clamp(j.remaining/.65,0,1);
  b.angle+=(j.steer+Math.sin(b.phase*.74)*3.1)*dt;
  const m=b.size*.46,mx=Math.min(m,w/2),my=Math.min(m,h/2);
  const speed=(b.speed*(1.15+2.3*energy)+30)*stop*(.68+.32*Math.abs(Math.sin(b.phase*.4)));
  let x=b.x+Math.cos(b.angle)*speed*dt,y=b.y+Math.sin(b.angle)*speed*dt;
  if(x<mx||x>w-mx){b.angle=Math.PI-b.angle+rand(-.22,.22);}
  if(y<my||y>h-my){b.angle=-b.angle+rand(-.22,.22);}
  b.x=clamp(x,mx,w-mx);b.y=clamp(y,my,h-my);b.phase+=dt*(18+36*energy)*stop;
  return;
 }
 if(b.flee>0){b.pause=0;b.untilPause=rand(1,3);}else{if(b.pause>0){b.pause=Math.max(0,b.pause-dt);return;}b.untilPause-=dt;if(b.untilPause<=0){b.pause=rand(.12,.55);b.untilPause=rand(1.1,4.8);return;}}
 b.turn=clamp(b.turn+rand(-1,1)*dt*4,-1.7,1.7);
 const m=b.size*.62,cx=w/2,cy=h/2;
 if(b.x<m||b.x>w-m||b.y<m||b.y>h-m){
  const target=Math.atan2(cy-b.y,cx-b.x),diff=Math.atan2(Math.sin(target-b.angle),Math.cos(target-b.angle));
  b.angle+=clamp(diff,-4*dt,4*dt);
 }else b.angle+=b.turn*dt;
 const speed=b.speed*(b.flee>0?2.15:1)*(.83+.17*Math.sin(b.phase*.31));
 b.x=clamp(b.x+Math.cos(b.angle)*speed*dt,Math.min(m,cx),Math.max(w-m,cx));
 b.y=clamp(b.y+Math.sin(b.angle)*speed*dt,Math.min(m,cy),Math.max(h-m,cy));
 b.phase+=dt*(b.flee>0?30:19);
}
export function hitBug(b:Bug,x:number,y:number){
 const dx=x-b.x,dy=y-b.y,c=Math.cos(b.angle),s=Math.sin(b.angle);
 return ((dx*c+dy*s)/(b.size*.63+9))**2+((-dx*s+dy*c)/(b.size*.37*b.shape+9))**2<=1;
}
function ellipse(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=fill;c.fill();
}
function drawBug(c:CanvasRenderingContext2D,b:Bug){
 c.save();c.translate(b.x,b.y);c.rotate(b.angle+(b.injury?Math.sin(b.phase*1.3)*.09:0));c.scale(b.size/36,b.size/36*b.shape);const p=palettes[b.palette];
 c.save();c.translate(1.5,2.5);ellipse(c,0,0,17,8,'rgba(0,0,0,.23)');c.restore();
 c.lineCap='round';c.lineJoin='round';
 for(const side of [-1,1]){
  for(let i=0;i<3;i++){
   const x=8-i*8,step=Math.sin(b.phase+i*Math.PI+(side===1?0:Math.PI));
   const knee=x+(i===0?5:i===2?-6:0)+step*3;
   const toe=knee+(i===0?5:-5)+step*2.7;
   c.strokeStyle=p.dark;c.lineWidth=1.6;c.beginPath();c.moveTo(x,side*3);c.lineTo(knee,side*9);c.lineTo(toe,side*(14+step*1.8));c.stroke();
   c.strokeStyle=p.leg;c.lineWidth=.65;c.beginPath();c.moveTo(x,side*3);c.lineTo(knee,side*9);c.stroke();
  }
  if(!b.injury?.headless){c.strokeStyle=p.dark;c.lineWidth=.75;c.beginPath();c.moveTo(14,side*2);const wave=b.phase*.36+performance.now()*.004;c.bezierCurveTo(20,side*(2+Math.sin(wave)*2),29*b.antenna,side*(8+Math.sin(wave+.8)*4),36*b.antenna,side*(12+Math.sin(wave+1.2)*5));c.stroke();}
 }
 const body=c.createLinearGradient(0,-8,0,8);body.addColorStop(0,p.edge);body.addColorStop(.20,p.light);body.addColorStop(.4,p.mid);body.addColorStop(.75,p.dark);body.addColorStop(1,p.edge);
 ellipse(c,-4,0,13,7.2,body);
 const shield=c.createRadialGradient(8,-2,1,8,0,8);shield.addColorStop(0,p.shield);shield.addColorStop(.55,p.mid);shield.addColorStop(1,p.edge);
 ellipse(c,8,0,b.injury?.headless?5.2:7,6.7,shield);
 if(!b.injury?.headless){ellipse(c,14,0,4.4,3.8,p.dark);ellipse(c,15,-2.4,1.2,1.1,'#18100c');ellipse(c,15,2.4,1.2,1.1,'#18100c');}
 else{ellipse(c,12,0,2.5,3.1,'#765027');ellipse(c,12.7,0,1.35,1.6,'#34261a');}
 if(b.injury){c.strokeStyle=p.edge;c.lineWidth=1.3;c.beginPath();c.moveTo(5,-5);c.lineTo(0,-1);c.lineTo(-2,2);c.lineTo(-7,4);c.stroke();ellipse(c,3,-2,3,1.6,'rgba(159,114,47,.55)');}
 c.strokeStyle=p.edge;c.lineWidth=.8;c.beginPath();c.moveTo(3,0);c.quadraticCurveTo(-7,.6,-16,0);c.stroke();
 c.strokeStyle=p.shield;c.globalAlpha=.24;c.lineWidth=.55;
 for(const side of [-1,1])for(let i=0;i<4;i++){c.beginPath();c.moveTo(-1-i*3,side*1.5);c.lineTo(-5-i*2.7,side*5.2);c.stroke();}
 c.restore();
}
// Sample all variation once per impact. Landed drops never jitter between frames.
export function makeSquash(b:Bug,body:Mark['body']='full'):Mark{
 const pattern=Math.floor(rand(0,4)),direction=rand(0,TAU),spray:Spray[]=[];
 const scale=b.size/36, count=Math.round(rand(12,25)*Math.sqrt(scale));
 for(let i=0;i<count;i++){
  const a=pattern===0?rand(0,TAU):pattern===1?direction+rand(-.62,.62):pattern===2?direction+(i%2)*Math.PI+rand(-.52,.52):direction+(i%3)*TAU/3+rand(-.42,.42);
  spray.push({angle:a,distance:rand(13,pattern===1?65:52)*scale,radius:rand(.8,3.6)*scale,stretch:rand(1.1,3.1),duration:rand(.13,.42),spin:0,rotation:a,kind:'drop',tone:Math.floor(rand(0,3))});
 }
 // Some strikes leave an intact crushed shell; others scatter irregular chitin and leg fragments.
 if(Math.random()<.72){
  const n=Math.floor(rand(2,7));
  for(let i=0;i<n;i++)spray.push({angle:rand(0,TAU),distance:rand(19,54)*scale,radius:rand(1.5,4.1)*scale,stretch:rand(1.3,2.4),duration:rand(.21,.48),spin:rand(-8,8),rotation:rand(0,TAU),kind:i%3===0?'leg':'shell',tone:i%3});
 }
 const head=body==='head',offset=head?b.size*14/36:0;
 return {x:b.x+Math.cos(b.angle)*offset,y:b.y+Math.sin(b.angle)*offset,angle:b.angle,size:b.size,age:0,palette:b.palette,pattern,spray:body==='collapse'?[]:spray,rim:Array.from({length:16},()=>rand(.65,1.38)),flatten:rand(.42,.67),shift:rand(-3,3),body,headless:!!b.injury?.headless};
}
function drawMark(c:CanvasRenderingContext2D,m:Mark){
 const fade=Math.max(0,Math.min(1,(5-m.age)/1.4)),s=m.size/36,p=palettes[m.palette];
 const grow=.35+.65*(1-Math.pow(1-clamp(m.age/.095,0,1),3));
 c.save();c.translate(m.x,m.y);c.globalAlpha=fade;
 // An asymmetric translucent wet stain expands rapidly under the collapsed shell.
 c.save();c.rotate(m.angle);const stainScale=m.body==='head'?.57:m.body==='stain'?.73:1;c.scale(s*grow*stainScale,s*grow*stainScale);
 c.beginPath();
 for(let j=0;j<m.rim.length;j++){
  const a=j*TAU/m.rim.length,rad=m.rim[j],x=Math.cos(a)*20*rad,y=Math.sin(a)*12*rad;
  if(j===0)c.moveTo(x,y);else c.lineTo(x,y);
 }
 c.closePath();c.fillStyle='rgba(151,118,42,.48)';c.fill();c.strokeStyle='rgba(89,65,25,.34)';c.lineWidth=.75;c.stroke();
 ellipse(c,-3,1,12,6,'rgba(205,176,80,.42)');
 c.restore();
 // Projectiles leave from the point of contact, decelerate and then stay on the glass.
 for(const f of m.spray){
  const u=clamp(m.age/f.duration,0,1),travel=1-Math.pow(1-u,2.4),air=Math.sin(u*Math.PI);
  const x=Math.cos(f.angle)*f.distance*travel,y=Math.sin(f.angle)*f.distance*travel-air*(f.kind==='drop'?2:7)*s;
  c.save();c.translate(x,y);c.rotate(f.rotation+f.spin*u);c.globalAlpha=fade;
  if(f.kind==='drop'){
   const color=['rgba(169,135,47,.76)','rgba(211,181,83,.68)','rgba(105,75,28,.68)'][f.tone];
   ellipse(c,0,0,f.radius*(1+(f.stretch-1)*(1-u*.65)),f.radius*.75,color);
   if(f.radius>1.4)ellipse(c,-f.radius*.35,-f.radius*.28,f.radius*.42,f.radius*.19,'rgba(255,236,167,.45)');
  }else if(f.kind==='shell'){
   const z=f.radius;c.beginPath();c.moveTo(-z*f.stretch,-z*.35);c.lineTo(-z*.25,-z);c.lineTo(z*f.stretch,-z*.25);c.lineTo(z*.65,z*.85);c.lineTo(-z*.7,z*.45);c.closePath();
   c.fillStyle=f.tone===1?p.mid:p.dark;c.fill();c.strokeStyle=p.edge;c.lineWidth=.55;c.stroke();c.strokeStyle=p.light;c.lineWidth=.7;c.beginPath();c.moveTo(-z,-z*.35);c.lineTo(z*.65,-z*.5);c.stroke();
  }else{
   const z=f.radius;c.lineCap='round';c.strokeStyle=p.dark;c.lineWidth=Math.max(.7,z*.34);c.beginPath();c.moveTo(-z*f.stretch,-z*.5);c.lineTo(0,z*.3);c.lineTo(z*f.stretch,z*.7);c.stroke();
  }
  c.restore();
 }
 if(m.body==='stain'){c.restore();return;}
 c.rotate(m.angle);c.scale(s,s);
 if(m.body==='head'){
  ellipse(c,0,0,5,3.2,p.dark);ellipse(c,-1,-1,3,1.5,p.mid);
  for(const side of [-1,1]){c.strokeStyle=p.edge;c.lineWidth=.75;c.beginPath();c.moveTo(2,side*1.4);c.quadraticCurveTo(8,side*3,12,side*7);c.stroke();}
  c.restore();return;
 }
 const collapse=clamp(m.age/.055,0,1);
 c.translate(m.shift*collapse,0);c.scale(1+.18*collapse,1-(1-m.flatten)*collapse);
 ellipse(c,-3,0,13,7,p.dark);ellipse(c,m.headless?5:8,0,m.headless?4.5:6,5,p.mid);
 c.strokeStyle=p.edge;c.lineWidth=1.15;c.beginPath();c.moveTo(-15,-1);c.lineTo(-4,2);c.lineTo(1,-2);c.lineTo(8,1);c.stroke();
 c.strokeStyle=p.dark;c.lineWidth=1.3;
 for(const side of [-1,1])for(let j=0;j<3;j++){c.beginPath();c.moveTo(7-j*7,side*3);c.lineTo(12-j*10,side*13);c.lineTo(5-j*10,side*19);c.stroke();}
 c.restore();
}
// One initial pair, no automatic replenishment. Tool selection never changes scene contents.
export class BugScene{
 bugs:Bug[]=[];marks:Mark[]=[];squashed=0;
 private sizes:number[]=[];private colors:number[]=[];
 private started=false;
 start(w:number,h:number){
  if(this.started||w<=0||h<=0)return;
  this.started=true;
  const colors=shuffleFive();
  this.bugs.push(spawnBug(w,h,4,colors[0],{x:w*.28,y:h*.36}),spawnBug(w,h,0,colors[1],{x:w*.72,y:h*.65}));
 }
 place(x:number,y:number,w:number,h:number){
  if(!this.sizes.length)this.sizes=shuffleFive();
  if(!this.colors.length)this.colors=shuffleFive();
  const b=spawnBug(w,h,this.sizes.pop()!,this.colors.pop()!,{x,y});this.bugs.push(b);return b;
 }
 strike(x:number,y:number,random:()=>number=Math.random){
  let hit=-1,best=Infinity;
  for(let i=0;i<this.bugs.length;i++){
   const b=this.bugs[i],distance=Math.hypot(b.x-x,b.y-y);
   if(distance<best&&hitBug(b,x,y)){hit=i;best=distance;}
  }
  if(hit>=0){
   const b=this.bugs[hit];
   if(b.size>=37&&!b.injury){
    const headless=random()<.66,total=2.8+random()*1.6;
    b.injury={remaining:total,total,headless,steer:rand(-8,8),nextTurn:.12};
    this.marks.push(makeSquash(b,headless?'head':'stain'));
    b.angle+=rand(-1.8,1.8);b.pause=0;
   }else{this.bugs.splice(hit,1);this.marks.push(makeSquash(b));this.squashed++;}

  }
  for(const b of this.bugs)if(Math.hypot(b.x-x,b.y-y)<95){b.angle=Math.atan2(b.y-y,b.x-x);b.flee=.8;b.pause=0;}
  return hit>=0;
 }
 advance(dt:number,w:number,h:number){
  for(let i=this.bugs.length-1;i>=0;i--){const b=this.bugs[i];advanceBug(b,dt,w,h);if(b.injury&&b.injury.remaining<=0){this.bugs.splice(i,1);this.marks.push(makeSquash(b,'collapse'));this.squashed++;}}
  for(const m of this.marks)m.age+=dt;
  this.marks=this.marks.filter(m=>m.age<5);
 }
 reset(){this.bugs=[];this.marks=[];this.squashed=0;this.sizes=[];this.colors=[];}
}
export function createBugMode(game:HTMLElement,nav:HTMLElement){
 const overlay=document.createElement('canvas');overlay.id='bug-overlay';overlay.hidden=true;overlay.style.display='none';overlay.setAttribute('aria-hidden','true');
 Object.assign(overlay.style,{pointerEvents:'none',zIndex:'1',position:'absolute',inset:'0'});
 const impact=game.querySelector<HTMLElement>('#impact-overlay');
 if(impact){game.insertBefore(overlay,impact);impact.style.zIndex='1';}else game.append(overlay);
 const c=overlay.getContext('2d');
 const button=document.createElement('button');button.id='bugs';button.innerHTML='<b>🪳</b>BUGS';button.setAttribute('aria-pressed','false');
 const hammer=nav.querySelector<HTMLButtonElement>('#hammer')!;hammer.after(button);
 const oldStyle=hammer.style.cssText;
 let selected=false,frame=0,last=0,w=0,h=0;
 const scene=new BugScene();
 function resize(){
  const nw=game.clientWidth,nh=game.clientHeight,ratio=Math.min(devicePixelRatio||1,2);
  if(nw!==w||nh!==h){for(const b of [...scene.bugs,...scene.marks]){b.x*=nw/Math.max(1,w);b.y*=nh/Math.max(1,h);}w=nw;h=nh;}
  const pw=Math.round(w*ratio),ph=Math.round(h*ratio);
  if(overlay.width!==pw||overlay.height!==ph){overlay.width=pw;overlay.height=ph;}
  c?.setTransform(ratio,0,0,ratio,0,0);
 }
 function report(){overlay.dataset.active=String(scene.bugs.length);overlay.dataset.squashed=String(scene.squashed);overlay.dataset.injured=String(scene.bugs.filter(b=>b.injury).length);overlay.dataset.headless=String(scene.bugs.filter(b=>b.injury?.headless).length);overlay.dataset.spray=String(scene.marks.reduce((n,m)=>n+m.spray.filter(f=>f.kind==='drop').length,0));overlay.dataset.fragments=String(scene.marks.reduce((n,m)=>n+m.spray.filter(f=>f.kind!=='drop').length,0));overlay.dataset.bursts=JSON.stringify(scene.marks.map(m=>({pattern:m.pattern,age:m.age,drops:m.spray.filter(f=>f.kind==='drop').length,fragments:m.spray.filter(f=>f.kind!=='drop').length})));overlay.dataset.targets=JSON.stringify(scene.bugs.map(b=>[Math.round(b.x),Math.round(b.y)]));overlay.dataset.variants=JSON.stringify(scene.bugs.map(b=>({size:b.size,color:palettes[b.palette].name,injured:!!b.injury,headless:!!b.injury?.headless})));game.dataset.mode=selected?'bugs':'hammer';}
 function visibility(on:boolean){overlay.hidden=!on;overlay.style.display=on?'block':'none';}
 function wake(){if(!frame&&c){visibility(true);last=0;frame=requestAnimationFrame(tick);}}
 function reset(){cancelAnimationFrame(frame);frame=0;last=0;scene.reset();c?.clearRect(0,0,w,h);visibility(false);report();}
 function tick(ms:number){
  if(!c){frame=0;return;}
  resize();const dt=last?Math.max(0,Math.min(.05,(ms-last)/1000)):0;last=ms;
  scene.advance(dt,w,h);
  c.clearRect(0,0,w,h);for(const m of scene.marks)drawMark(c,m);for(const b of scene.bugs)drawBug(c,b);report();
  if(scene.bugs.length||scene.marks.length)frame=requestAnimationFrame(tick);else{frame=0;visibility(false);}
 }
 function setActive(on:boolean){
  selected=on;
  hammer.setAttribute('aria-pressed',String(!on));button.setAttribute('aria-pressed',String(on));
  hammer.style.cssText=on?'border-color:#ffffff22;background:#ffffff0a':oldStyle;
  button.style.cssText=on?'border-color:#8acbe5;background:#34576c':'';
  report();
 }
 function place(x:number,y:number){if(!c)return;resize();scene.place(x,y,w,h);report();wake();}
 function strike(x:number,y:number){resize();const hit=scene.strike(x,y);report();if(hit)wake();return hit;}
 resize();if(c){scene.start(w,h);if(scene.bugs.length)wake();}
 report();return {button,hammer,setActive,place,strike,reset,get active(){return selected;}};
}
