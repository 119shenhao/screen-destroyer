// Fictional arcade screen weapon. All positions refer to the virtual screen, not the real world.
const TAU=Math.PI*2;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const rand=(a:number,b:number)=>a+Math.random()*(b-a);
type Hole={id:number;x:number;y:number;hits:number;seed:number};
type Fleck={x:number;y:number;vx:number;vy:number;size:number;angle:number;spin:number;born:number;life:number;kind:'glass'|'case'|'smoke'};
export class ShotDamage{
 holes:Hole[]=[];shots=0;revision=0;stage=0;
 private id=1000000;
 impact(x:number,y:number,w:number,h:number){
  x=clamp(x,0,1);y=clamp(y,0,1);
  let hit:Hole|undefined,best=11;
  for(const a of this.holes){const distance=Math.hypot((a.x-x)*390,(a.y-y)*390*h/w);if(distance<best){best=distance;hit=a;}}
  if(!hit){hit={id:this.id++,x,y,hits:0,seed:Math.random()};this.holes.push(hit);if(this.holes.length>220)this.holes.shift();}
  hit.hits++;this.shots++;this.revision++;this.stage=Math.max(this.stage,Math.min(4,hit.hits));return hit;
 }
 reset(){this.holes=[];this.shots=0;this.stage=0;this.revision++;this.id=1000000;}
}
function seeded(seed:number){let n=(seed*4294967295)>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
export function shotSamples(rate:number,random:()=>number=Math.random,glass=true){
 const out=new Float32Array(Math.ceil(rate*.19));let lp=0,prev=0;
 const tone=82+random()*45;
 for(let j=0;j<out.length;j++){
  const t=j/rate,noise=random()*2-1;lp+=(noise-lp)*.13;const hi=noise-prev;prev=noise;
  const crack=(noise*.65+hi*.18)*Math.exp(-t*72)+Math.sin(TAU*t*tone)*Math.exp(-t*32)*.48;
  const metal=(Math.sin(TAU*1860*t)+Math.sin(TAU*2917*t)*.4)*Math.exp(-Math.max(0,t-.012)*100)*(t>.012?.11:0);
  const grit=glass?(noise-lp)*Math.exp(-Math.max(0,t-.008)*45)*(t>.008?.20:0):0;
  const tail=lp*Math.exp(-t*23)*.48;
  out[j]=Math.tanh((crack+metal+grit+tail)*1.2)*Math.min(1,j/(rate*.0008),(out.length-1-j)/(rate*.012));
 }return out;
}
export function playShot(ctx:AudioContext,glass:boolean){
 const s=shotSamples(ctx.sampleRate,Math.random,glass),buffer=ctx.createBuffer(1,s.length,ctx.sampleRate);buffer.getChannelData(0).set(s);
 const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffer;gain.gain.value=.42;src.connect(gain).connect(ctx.destination);src.start();
}
// Screen-space pose for the fictional weapon graphic. Mirror its local vertical axis
// when pointing left so the grip and magazine always hang below the receiver.
export function smgPose(w:number,h:number,aimX:number,aimY:number,side:'left'|'right',age:number,entry=1){
 const s=Math.min(w/390,h/350),baseX=side==='left'?36*s:w-36*s;
 const baseY=h+(12+22*(1-clamp(entry,0,1)))*s;
 const dx=aimX*w-baseX,dy=aimY*h-baseY,a=Math.atan2(dy,dx);
 const recoil=Math.max(0,1-age/.10)*11*s;
 const x=baseX-Math.cos(a)*recoil,y=baseY-Math.sin(a)*recoil;
 return {s,a,x,y,mx:x+Math.cos(a)*154*s,my:y+Math.sin(a)*154*s,mirror:side==='right'?-1:1,side};
}
export function createSMG(game:HTMLElement,nav:HTMLElement){
 const state=new ShotDamage();
 const damage=document.createElement('canvas'),weapon=document.createElement('canvas');damage.id='shot-damage';weapon.id='smg-overlay';
 for(const layer of [damage,weapon]){layer.style.pointerEvents='none';layer.setAttribute('aria-hidden','true');}
 const faults=game.querySelector('#display-faults');if(faults)faults.before(damage);else game.append(damage);
 game.append(weapon);weapon.style.zIndex='1';
 const c=damage.getContext('2d'),g=weapon.getContext('2d');
 const button=document.createElement('button');button.id='smg';button.innerHTML='<b>▰</b>SMG';button.setAttribute('aria-pressed','false');nav.querySelector('#hammer')!.after(button);
 let active=false,last=-10,aimX=.5,aimY=.35,flashSeed=.5,particles:Fleck[]=[],revision=-1,shotCount=0;
 let side:'left'|'right'='right',sideChanged=-10;
 function setActive(on:boolean){active=on;button.setAttribute('aria-pressed',String(on));button.style.cssText=on?'border-color:#8acbe5;background:#34576c':'';if(!on){last=-10;particles=particles.filter(p=>p.kind==='glass');}}
 function aim(x:number,y:number){
  aimX=x;aimY=y;
  const next=x>.5?'left':x<.5?'right':side;
  if(next!==side){side=next;sideChanged=performance.now()/1000;}
 }
 function pose(w:number,h:number,t:number){
  const u=clamp((t-sideChanged)/.13,0,1),entry=1-(1-u)**3;
  return smgPose(w,h,aimX,aimY,side,t-last,entry);
 }
 function fire(x:number,y:number,w:number,h:number,t:number,screenHit:boolean){
  aim(x,y);last=t;flashSeed=Math.random();shotCount++;
  const P=pose(w,h,t),s=P.s;
  if(screenHit){
   for(let n=0;n<9;n++){const a=rand(0,TAU),v=rand(65,240)*s;particles.push({x:x*w,y:y*h,vx:Math.cos(a)*v,vy:Math.sin(a)*v-30*s,size:rand(.65,3)*s,angle:rand(0,TAU),spin:rand(-13,13),born:t,life:rand(.25,.62),kind:'glass'});}
  }
  particles.push({x:P.x+Math.cos(P.a)*72*s,y:P.y+Math.sin(P.a)*72*s,vx:(P.side==='left'?-1:1)*rand(75,145)*s,vy:rand(-150,-70)*s,size:5*s,angle:rand(0,TAU),spin:rand(9,18),born:t,life:.65,kind:'case'});
  particles.push({x:P.mx,y:P.my,vx:Math.cos(P.a)*25*s,vy:-35*s,size:8*s,angle:0,spin:0,born:t,life:.44,kind:'smoke'});
  if(particles.length>230)particles.splice(0,particles.length-230);
  weapon.dataset.shots=String(shotCount);
 }
 function paintHoles(w:number,h:number){
  if(!c)return;
  const s=w/390;c.setTransform(s,0,0,s,0,0);const H=h/s;c.clearRect(0,0,390,H);
  // The tiny irregular dark core and edge frosting remain until repair.
  for(const a of state.holes){
   const rng=seeded(a.seed),x=a.x*390,y=a.y*H,n=Math.min(a.hits,10),rad=2.5+n*.65;
   c.save();c.translate(x,y);
   const halo=c.createRadialGradient(0,0,rad*.4,0,0,rad*2.4);halo.addColorStop(0,'rgba(224,243,250,.82)');halo.addColorStop(.55,'rgba(213,235,244,.32)');halo.addColorStop(1,'rgba(230,245,255,0)');c.fillStyle=halo;c.fillRect(-rad*3,-rad*3,rad*6,rad*6);
   const rays=6+Math.floor(rng()*5);
   for(let j=0;j<rays;j++){const a=j*TAU/rays+rng()*.4,len=rad*(1.6+rng()*2.1);c.beginPath();c.moveTo(Math.cos(a)*rad,Math.sin(a)*rad);c.lineTo(Math.cos(a+.12)*len*.57,Math.sin(a+.12)*len*.57);c.lineTo(Math.cos(a)*len,Math.sin(a)*len);c.strokeStyle='rgba(247,251,255,.74)';c.lineWidth=.65;c.stroke();}
   c.beginPath();for(let j=0;j<14;j++){const a=j*TAU/14,R=rad*(.74+rng()*.38);const px=Math.cos(a)*R,py=Math.sin(a)*R;if(j===0)c.moveTo(px,py);else c.lineTo(px,py);}c.closePath();
   c.fillStyle=n>=4?'#0a1615':'#08090d';c.fill();c.strokeStyle='rgba(190,215,225,.8)';c.lineWidth=.7;c.stroke();
   if(n>=4){c.save();c.clip();c.fillStyle='#20382a';c.fillRect(-rad,-rad,rad*2,rad*2);c.strokeStyle='#ad9560';c.lineWidth=.65;for(let k=0;k<3;k++){c.beginPath();c.moveTo(-rad,-rad+k*rad*.8);c.lineTo(0,-rad+k*rad*.8);c.lineTo(rad*.5,rad*.1+k);c.stroke();}c.fillStyle='#11191b';c.fillRect(-rad*.25,-rad*.4,rad*.8,rad*.8);c.restore();}
   c.restore();
  }
  damage.dataset.holes=String(state.holes.length);damage.dataset.shots=String(state.shots);damage.dataset.stage=String(state.stage);
 }
 function paintGun(ctx:CanvasRenderingContext2D,w:number,h:number,t:number){
  const P=pose(w,h,t);ctx.save();ctx.translate(P.x,P.y);ctx.rotate(P.a);ctx.scale(P.s,P.s*P.mirror);ctx.lineJoin='round';
  const metal=ctx.createLinearGradient(0,-23,0,22);metal.addColorStop(0,'#777e84');metal.addColorStop(.17,'#383e43');metal.addColorStop(.5,'#24282c');metal.addColorStop(.9,'#11171b');metal.addColorStop(1,'#4f575e');
  const poly=(pts:number[][],fill:string|CanvasGradient)=>{ctx.beginPath();pts.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='#101417';ctx.lineWidth=1.2;ctx.stroke();};
  // Original compact game silhouette with metal facets, no replica of a specific model.
  poly([[-18,-10],[21,-12],[39,-20],[111,-20],[132,-12],[133,12],[106,20],[42,19],[25,12],[-18,10]],metal);
  poly([[15,13],[45,12],[38,48],[21,55],[13,44]],'#252b30');
  poly([[55,16],[76,16],[80,58],[62,60],[56,43]],metal);
  poly([[119,-8],[149,-7],[154,-5],[154,5],[149,7],[119,8]],metal);
  poly([[43,-23],[54,-23],[55,-19],[43,-19]],'#191e22');poly([[114,-23],[124,-23],[124,-16],[114,-16]],'#24292e');
  ctx.fillStyle='#11171a';ctx.fillRect(54,-12,33,10);ctx.fillStyle='#777d80';ctx.fillRect(57,-11,21,3);
  for(let j=0;j<7;j++){ctx.fillStyle='#14191c';ctx.fillRect(92+j*4,-12,2,23);}
  ctx.strokeStyle='#9da4a8';ctx.lineWidth=.75;ctx.beginPath();ctx.moveTo(40,-18);ctx.lineTo(110,-18);ctx.lineTo(130,-10);ctx.stroke();
  ctx.strokeStyle='#5d666c';for(let j=0;j<5;j++){ctx.beginPath();ctx.moveTo(19,24+j*5);ctx.lineTo(37,23+j*5);ctx.stroke();}
  const age=t-last;if(age>=0&&age<.065){
   const rng=seeded(flashSeed),fade=1-age/.065;ctx.save();ctx.translate(154,0);ctx.globalAlpha=fade;ctx.shadowColor='#ffac3c';ctx.shadowBlur=18;
   ctx.beginPath();for(let j=0;j<14;j++){const a=j*TAU/14,R=j%2?4+rng()*7:12+rng()*17;const x=Math.cos(a)*R*1.35+8,y=Math.sin(a)*R*.7;if(!j)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.closePath();ctx.fillStyle='#ffb33d';ctx.fill();ctx.shadowBlur=7;ctx.fillStyle='#fff8cb';ctx.beginPath();ctx.ellipse(8,0,13,5,0,0,TAU);ctx.fill();ctx.restore();
  }
  ctx.restore();
 }
 function draw(t:number){
  const w=game.clientWidth,h=game.clientHeight,ratio=Math.min(devicePixelRatio||1,1.5);if(!w||!h)return;
  const pw=Math.round(w*ratio),ph=Math.round(h*ratio);
  if(damage.width!==pw||damage.height!==ph||revision!==state.revision){damage.width=pw;damage.height=ph;paintHoles(pw,ph);revision=state.revision;}
  if(!g)return;
  if(weapon.width!==pw||weapon.height!==ph){weapon.width=pw;weapon.height=ph;}
  g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,w,h);
  particles=particles.filter(p=>t-p.born<p.life);
  for(const p of particles){const age=Math.max(0,t-p.born);g.save();g.translate(p.x+p.vx*age,p.y+p.vy*age+(p.kind==='smoke'?0:220*age*age));g.rotate(p.angle+p.spin*age);g.globalAlpha=(1-age/p.life)*(p.kind==='smoke'?.22:1);
   if(p.kind==='smoke'){g.fillStyle='#c3ccd0';g.beginPath();g.arc(0,0,p.size*(1+age*5),0,TAU);g.fill();}
   else if(p.kind==='case'){g.fillStyle='#b79a54';g.fillRect(-p.size,-p.size*.35,p.size*2,p.size*.7);g.fillStyle='#e7d398';g.fillRect(-p.size,-p.size*.35,p.size*.35,p.size*.7);}
   else{g.fillStyle='#edfaff';g.beginPath();g.moveTo(-p.size,0);g.lineTo(p.size,-p.size*.5);g.lineTo(p.size*.4,p.size);g.closePath();g.fill();}
   g.restore();
  }
  if(active){paintGun(g,w,h,t);const P=pose(w,h,t);weapon.dataset.side=P.side;weapon.dataset.pose=JSON.stringify({x:P.x,y:P.y,mx:P.mx,my:P.my,angle:P.a,mirror:P.mirror,target:[aimX*w,aimY*h]});}
  weapon.dataset.active=String(active);weapon.dataset.particles=String(particles.length);weapon.dataset.firing=String(active&&t-last<.10);
 }
 function reset(){state.reset();particles=[];last=-10;shotCount=0;weapon.dataset.shots='0';}
 weapon.dataset.shots='0';
 return {button,state,setActive,aim,fire,draw,reset,get active(){return active;},get animating(){return particles.length>0||(active&&performance.now()/1000-sideChanged<.13);},get last(){return last;}};
}
