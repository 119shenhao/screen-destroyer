import {nativeScene} from './engine-native/scene.ts';
import {weaponFX} from './engine-native/weapon-fx.ts';
import {ink} from './engine-native/shapes.ts';
import type {Damage} from './damage';
type Point=[number,number];
type Shard={id:number;x:number;y:number;vx:number;vy:number;angle:number;spin:number;phase:number;flip:number;size:number;life:number;born:number;shape:Point[];tone:number};
function random(seed:number){
 let n=seed>>>0;
 return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
}
export function shardOverlay(screen:HTMLCanvasElement){
 const layer=document.createElement('canvas');layer.id='glass-shards';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';
 // Detached from the shaking game: airborne glass stays in viewport coordinates.
 Object.assign(layer.style,{position:'fixed',inset:'0',width:'100%',height:'100%',zIndex:'3'});
 document.body.append(layer);
 const host=nativeScene(screen);layer.width=layer.height=1;layer.style.visibility='hidden';layer.dataset.renderer='native-shards';
 let seen=0,resetSeen=-1,particles:Shard[]=[];
 const TAU=Math.PI*2;
 function emit(x:number,y:number,strength:number,time:number,id:number,blast=false){
  const rng=random(id*71939+Math.floor(x*113819+y*38419));
  const count=Math.min((blast?125:38+Math.min(strength,5)*7),Math.max(0,900-particles.length));
  const rect=screen.getBoundingClientRect();
  const viewportW=layer.clientWidth||screen.clientWidth,viewportH=layer.clientHeight||screen.clientHeight;
  x=(rect.left+x*rect.width)/viewportW;y=(rect.top+y*rect.height)/viewportH;
  for(let i=0;i<count;i++){
   const a=(i/count)*TAU+(rng()-.5)*.31;
   const speed=(110+rng()*320)*(blast?1.65:1);
   const size=i<10?8+rng()*9:i<29?3.8+rng()*5.5:1.5+rng()*3.4;
   const vertices=i%4===0?4:3;
   const shape:Point[]=[];
   for(let j=0;j<vertices;j++){
    const theta=j*TAU/vertices+(rng()-.5)*.65;
    const r=.45+rng()*.55;
    shape.push([Math.cos(theta)*r,Math.sin(theta)*r]);
   }
   particles.push({id,x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed-72,angle:rng()*TAU,spin:(rng()-.5)*23,phase:rng()*TAU,flip:6+rng()*13,size,life:1.55+rng()*.48,born:time,shape,tone:rng()});
  }
  // At capacity only the new burst is reduced; never delete still-flying old shards.
 }
 return (d:Damage,t:number,w:number,h:number)=>{
  host.setOverlay('shards',undefined);
  if(resetSeen!==d.resetRevision){particles=[];seen=d.resetRevision;resetSeen=d.resetRevision;}
  if(d.hits===0){particles=[];seen=d.revision;layer.dataset.active='0';layer.dataset.bursts='[]';return;}
  particles=particles.filter(p=>t-p.born<p.life);
  // Events are captured at actual contact, including multiple taps between frames.
  for(const burst of d.bursts)if(burst.revision>seen&&burst.glass!==false)emit(burst.x,burst.y,burst.strength,burst.time,burst.revision,burst.blast);
  seen=d.revision;
  particles=particles.filter(p=>t-p.born<p.life);
  const s=w/390,logicalH=h/s;
  const live:{p:Shard;age:number;x:number;y:number}[]=[];let visible=0;const groups:Record<string,number>={};
  for(const p of particles){const age=Math.max(0,t-p.born),travel=(1-Math.exp(-age*1.5))/1.5,x=p.x*390+p.vx*travel,y=p.y*logicalH+p.vy*travel+520*age*age;if(x<-30||x>420||y<-30||y>logicalH+30)continue;live.push({p,age,x,y});visible++;groups[p.id]=(groups[p.id]||0)+1;}
  if(live.length)host.setOverlay('shards',()=>{const f=weaponFX(host),rect=screen.getBoundingClientRect(),vw=layer.clientWidth||screen.clientWidth,vh=layer.clientHeight||screen.clientHeight,sx=390/Math.max(1,rect.width),sy=f.H/Math.max(1,rect.height),unit=vw/390,uy=vh/logicalH;
   for(const {p,age,x,y} of live){const fade=Math.min(1,(p.life-age)/.20),scale=p.size*(1+.42*Math.sin(Math.min(1,age/.38)*Math.PI)),turn=p.phase+age*p.flip,face=Math.abs(Math.cos(turn)),glint=Math.pow(face,4),a=p.angle+p.spin*age,C=Math.cos(a),S=Math.sin(a),point=(X:number,Y:number):Point=>[(x*unit-rect.left+(C*X*scale*Math.max(.16,face)-S*Y*scale)*unit)*sx,(y*uy-rect.top+(S*X*scale*Math.max(.16,face)+C*Y*scale)*uy)*sy],pts=p.shape.map(q=>point(...q));f.poly(p.shape.map(q=>point(q[0]+.12,q[1]+.13)),ink(0x08111a,fade*.48));f.poly(pts,p.tone<.45?ink(0xd0f1ff,fade*.58):p.tone<.8?ink(0xf6fcff,fade*.48):ink(0x7db3d0,fade*.48));if(p.size>4){const a=p.shape[0],b=p.shape[1],e=p.shape[p.shape.length-1];f.poly([point(...a),point(b[0]*.28,b[1]*.28),point(...e)],ink(0xffffff,fade*(.13+glint*.33)));}f.lines.path([...pts,pts[0]],.95*unit*sx,ink(0x122733,fade*.82));f.lines.path([pts[pts.length-1],pts[0],pts[1]],1.45*unit*sx,ink(0xffffff,fade*(.72+.28*glint)));}
   f.flush();});
  layer.dataset.active=String(visible);layer.dataset.bursts=JSON.stringify(Object.keys(groups).map(Number));
 };
}
