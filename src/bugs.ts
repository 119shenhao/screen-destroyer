// Independent crawling-bug mode. Coordinates and dimensions are CSS pixels.
export const palettes=[
 {name:'amber',light:'#bc824c',mid:'#89512b',dark:'#4d2916',edge:'#2c170d',shield:'#d2a168',leg:'#a66e40'},
 {name:'chestnut',light:'#9b593b',mid:'#713820',dark:'#3d2116',edge:'#24150f',shield:'#b97a50',leg:'#955e39'},
 {name:'dark-brown',light:'#76513d',mid:'#513323',dark:'#302017',edge:'#1c130e',shield:'#926b4b',leg:'#78543a'},
 {name:'near-black',light:'#504139',mid:'#352822',dark:'#211916',edge:'#140f0d',shield:'#74604f',leg:'#634c38'},
 {name:'reddish',light:'#b26a41',mid:'#803c24',dark:'#4b2318',edge:'#2b170e',shield:'#c78b56',leg:'#a76039'}
] as const;
export type Bug={x:number;y:number;angle:number;turn:number;speed:number;size:number;phase:number;flee:number;palette:number;pause:number;untilPause:number;shape:number;antenna:number};
type Mark={x:number;y:number;angle:number;size:number;age:number;palette:number};
const TAU=Math.PI*2;
const rand=(a:number,b:number)=>a+Math.random()*(b-a);
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const bands=[[17,23],[24,30],[31,36],[37,42],[43,49]] as const;
export function spawnBug(w:number,h:number,band=Math.floor(rand(0,bands.length)),palette=Math.floor(rand(0,palettes.length)),edge=false):Bug{
 const [lo,hi]=bands[band],size=rand(lo,hi),m=size*.65;
 let x=rand(Math.min(m,w/2),Math.max(w/2,w-m)),y=rand(Math.min(m,h/2),Math.max(h/2,h-m)),angle=rand(-Math.PI,Math.PI);
 if(edge){const side=Math.floor(rand(0,4));if(side===0)x=Math.min(m,w/2);else if(side===1)x=Math.max(w/2,w-m);else if(side===2)y=Math.min(m,h/2);else y=Math.max(h/2,h-m);angle=Math.atan2(h/2-y,w/2-x)+rand(-.35,.35);}
 return {x,y,angle,turn:rand(-1,1),speed:rand(36,79)*(1.15-size/150),size,phase:rand(0,TAU),flee:0,palette,pause:0,untilPause:rand(.8,4),shape:rand(.85,1.12),antenna:rand(.85,1.2)};
}
export function initialBugs(w:number,h:number):Bug[]{
 const order=[0,1,2,3,4];for(let i=order.length-1;i>0;i--){const j=Math.floor(rand(0,i+1));[order[i],order[j]]=[order[j],order[i]];}
 return order.map((palette,band)=>spawnBug(w,h,band,palette));
}
export function advanceBug(b:Bug,dt:number,w:number,h:number){
 dt=clamp(dt,0,.05);b.flee=Math.max(0,b.flee-dt);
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
 c.save();c.translate(b.x,b.y);c.rotate(b.angle);c.scale(b.size/36,b.size/36*b.shape);const p=palettes[b.palette];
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
  c.strokeStyle=p.dark;c.lineWidth=.75;c.beginPath();c.moveTo(14,side*2);const wave=b.phase*.36+performance.now()*.004;c.bezierCurveTo(20,side*(2+Math.sin(wave)*2),29*b.antenna,side*(8+Math.sin(wave+.8)*4),36*b.antenna,side*(12+Math.sin(wave+1.2)*5));c.stroke();
 }
 const body=c.createLinearGradient(0,-8,0,8);body.addColorStop(0,p.edge);body.addColorStop(.20,p.light);body.addColorStop(.4,p.mid);body.addColorStop(.75,p.dark);body.addColorStop(1,p.edge);
 ellipse(c,-4,0,13,7.2,body);
 const shield=c.createRadialGradient(8,-2,1,8,0,8);shield.addColorStop(0,p.shield);shield.addColorStop(.55,p.mid);shield.addColorStop(1,p.edge);
 ellipse(c,8,0,7,6.7,shield);ellipse(c,14,0,4.4,3.8,p.dark);
 ellipse(c,15,-2.4,1.2,1.1,'#18100c');ellipse(c,15,2.4,1.2,1.1,'#18100c');
 c.strokeStyle=p.edge;c.lineWidth=.8;c.beginPath();c.moveTo(3,0);c.quadraticCurveTo(-7,.6,-16,0);c.stroke();
 c.strokeStyle=p.shield;c.globalAlpha=.24;c.lineWidth=.55;
 for(const side of [-1,1])for(let i=0;i<4;i++){c.beginPath();c.moveTo(-1-i*3,side*1.5);c.lineTo(-5-i*2.7,side*5.2);c.stroke();}
 c.restore();
}
function drawMark(c:CanvasRenderingContext2D,m:Mark){
 c.save();c.translate(m.x,m.y);c.rotate(m.angle);c.globalAlpha=Math.min(1,(5-m.age)/1.4);const s=m.size/36;c.scale(s,s);const p=palettes[m.palette];
 ellipse(c,0,0,16,8,'rgba(105,73,37,.38)');
 for(let i=0;i<8;i++){const a=i*TAU/8;ellipse(c,Math.cos(a)*(10+i%3*3),Math.sin(a)*9,1.6,1.2,'rgba(100,69,33,.47)');}
 c.scale(1.12,.55);ellipse(c,-3,0,13,7,p.dark);ellipse(c,8,0,6,5,p.mid);
 c.strokeStyle='#49301f';c.lineWidth=1.3;
 for(const side of [-1,1])for(let i=0;i<3;i++){c.beginPath();c.moveTo(7-i*7,side*3);c.lineTo(12-i*10,side*13);c.lineTo(5-i*10,side*19);c.stroke();}
 c.restore();
}
export function createBugMode(game:HTMLElement,nav:HTMLElement){
 const overlay=document.createElement('canvas');overlay.id='bug-overlay';overlay.hidden=true;overlay.style.display='none';overlay.setAttribute('aria-hidden','true');
 Object.assign(overlay.style,{pointerEvents:'none',zIndex:'1',position:'absolute',inset:'0'});
 game.append(overlay);const c=overlay.getContext('2d');
 const button=document.createElement('button');button.id='bugs';button.innerHTML='<b>🪳</b>BUGS';button.setAttribute('aria-pressed','false');
 const hammer=nav.querySelector<HTMLButtonElement>('#hammer')!;hammer.after(button);
 const oldStyle=hammer.style.cssText;
 let active=false,frame=0,last=0,w=0,h=0,score=0;let bugs:Bug[]=[],marks:Mark[]=[],respawns:number[]=[];
 function resize(){
  const nw=game.clientWidth,nh=game.clientHeight,ratio=Math.min(devicePixelRatio||1,2);
  if(nw!==w||nh!==h){for(const b of bugs){b.x*=nw/Math.max(1,w);b.y*=nh/Math.max(1,h);}w=nw;h=nh;}
  const pw=Math.round(w*ratio),ph=Math.round(h*ratio);
  if(overlay.width!==pw||overlay.height!==ph){overlay.width=pw;overlay.height=ph;}
  c?.setTransform(ratio,0,0,ratio,0,0);
 }
 function report(){overlay.dataset.active=String(bugs.length);overlay.dataset.squashed=String(score);overlay.dataset.targets=JSON.stringify(bugs.map(b=>[Math.round(b.x),Math.round(b.y)]));overlay.dataset.variants=JSON.stringify(bugs.map(b=>({size:b.size,color:palettes[b.palette].name})));game.dataset.mode=active?'bugs':'hammer';}
 function reset(){resize();bugs=initialBugs(w,h);marks=[];respawns=[];score=0;report();}
 function tick(ms:number){
  if(!active||!c){frame=0;return;}
  resize();const dt=last?Math.min(.05,(ms-last)/1000):0;last=ms;
  for(const b of bugs)advanceBug(b,dt,w,h);
  for(const m of marks)m.age+=dt;marks=marks.filter(m=>m.age<5);
  respawns=respawns.map(t=>t-dt).filter(t=>{if(t>0)return true;bugs.push(spawnBug(w,h,undefined,undefined,true));return false;});
  c.clearRect(0,0,w,h);for(const m of marks)drawMark(c,m);for(const b of bugs)drawBug(c,b);report();
  frame=requestAnimationFrame(tick);
 }
 function setActive(on:boolean){
  if(on===active||!c)return;active=on;overlay.hidden=!on;overlay.style.display=on?'block':'none';
  hammer.setAttribute('aria-pressed',String(!on));button.setAttribute('aria-pressed',String(on));
  hammer.style.cssText=on?'border-color:#ffffff22;background:#ffffff0a':oldStyle;
  button.style.cssText=on?'border-color:#8acbe5;background:#34576c':'';
  if(on){reset();last=0;frame=requestAnimationFrame(tick);}else{cancelAnimationFrame(frame);frame=0;c.clearRect(0,0,w,h);bugs=[];marks=[];respawns=[];report();}
 }
 function tap(x:number,y:number){
  if(!active)return false;
  const hit=bugs.findIndex(b=>hitBug(b,x,y));
  if(hit>=0){const b=bugs.splice(hit,1)[0];marks.push({x:b.x,y:b.y,angle:b.angle,size:b.size,age:0,palette:b.palette});score++;respawns.push(rand(.8,1.5));report();return true;}
  for(const b of bugs)if(Math.hypot(b.x-x,b.y-y)<95){b.angle=Math.atan2(b.y-y,b.x-x);b.flee=.8;b.pause=0;}
  return false;
 }
 report();return {button,hammer,setActive,tap,reset,get active(){return active;}};
}
