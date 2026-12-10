import type {Damage} from './damage';
import {rgba,type Point} from './gpu-mesh.ts';
import {GPUVector} from './gpu-vector.ts';
import {GPUShardBatch,shardIndices} from './gpu-shards.ts';
type Shard={id:number;x:number;y:number;vx:number;vy:number;angle:number;spin:number;phase:number;flip:number;size:number;life:number;born:number;shape:Point[];indices:number[];tone:number};
function random(seed:number){
 let n=seed>>>0;
 return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
}
export function shardOverlay(screen:HTMLCanvasElement){
 const layer=document.createElement('canvas');layer.id='glass-shards';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';
 // Detached from the shaking game: airborne glass stays in viewport coordinates.
 Object.assign(layer.style,{position:'fixed',inset:'0',width:'100%',height:'100%',zIndex:'3'});
 document.body.append(layer);
 const pass=new GPUVector(screen.parentElement!,layer,110,110);
 // A shader/compiler limitation on an older driver must not prevent the game starting.
 let batch:GPUShardBatch|undefined;try{batch=new GPUShardBatch(pass.gl);}catch{layer.dataset.shardFallback='true';}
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
   particles.push({id,x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed-72,angle:rng()*TAU,spin:(rng()-.5)*23,phase:rng()*TAU,flip:6+rng()*13,size,life:1.55+rng()*.48,born:time,shape,indices:shardIndices(shape),tone:rng()});
  }
  // At capacity only the new burst is reduced; never delete still-flying old shards.
 }
 return (d:Damage,t:number,w:number,h:number)=>{
  if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h;}
  if(w<1||h<1)return;
  if(resetSeen!==d.resetRevision){particles=[];seen=d.resetRevision;resetSeen=d.resetRevision;}
  if(d.hits===0){particles=[];seen=d.revision;layer.dataset.active='0';layer.dataset.bursts='[]';pass.setContentVisible(false);return;}
  let live=0;for(const p of particles)if(t-p.born<p.life)particles[live++]=p;particles.length=live;
  // Events are captured at actual contact, including multiple taps between frames.
  for(const burst of d.bursts)if(burst.revision>seen&&burst.glass!==false)emit(burst.x,burst.y,burst.strength,burst.time,burst.revision,burst.blast);
  seen=d.revision;
  live=0;for(const p of particles)if(t-p.born<p.life)particles[live++]=p;particles.length=live;
  if(!particles.length){pass.setContentVisible(false);layer.dataset.active='0';layer.dataset.bursts='[]';return;}
  const c=pass.beginNative(w,h),s=w/390,logicalH=h/s;
  let visible=0;batch?.begin();
  const groups:Record<string,number>={};
  for(const p of particles){
   const age=Math.max(0,t-p.born);
   const travel=(1-Math.exp(-age*1.5))/1.5;
   const x=p.x*390+p.vx*travel,y=p.y*logicalH+p.vy*travel+520*age*age;
   if(x<-30||x>420||y<-30||y>logicalH+30)continue;
   visible++;groups[p.id]=(groups[p.id]||0)+1;
   const fade=Math.min(1,(p.life-age)/.20);
   const scale=p.size*(1+.42*Math.sin(Math.min(1,age/.38)*Math.PI));
   const turn=p.phase+age*p.flip;
   const face=Math.abs(Math.cos(turn)),glint=Math.pow(face,4);
   const angle=p.angle+p.spin*age,cos=Math.cos(angle),sin=Math.sin(angle),sx=scale*Math.max(.16,face);
   if(batch){batch.add(x,y,sx,scale,cos,sin,fade,glint,p.shape,p.indices,p.tone,p.size>4);continue;}
   const world=([u,v]:Point,dx=0,dy=0):Point=>{const a=(u+dx)*sx,b=(v+dy)*scale;return [x+a*cos-b*sin,y+a*sin+b*cos];};
   const pts=p.shape.map(p=>world(p));
   c.polygon(p.shape.map(p=>world(p,.12,.13)),rgba(8,17,26,.48*fade));
   c.polygon(pts,p.tone<.45?rgba(208,241,255,.58*fade):p.tone<.8?rgba(246,252,255,.48*fade):rgba(125,179,208,.48*fade));
   c.path(pts,.95,rgba(18,39,51,.82*fade),true);
   const a=p.shape[0],b=p.shape[1],e=p.shape[p.shape.length-1];
   c.path([world(e),world(a),world(b)],1.45,rgba(255,255,255,(.72+.28*glint)*fade));
   if(p.size>4)c.triangle(world(a),world([b[0]*.28,b[1]*.28]),world(e),rgba(255,255,255,(.13+glint*.33)*fade));
  }
  c.flush();if(batch){batch.draw(390,logicalH);layer.dataset.gpuInstances=String(visible);}pass.finish();pass.setContentVisible(visible>0);layer.dataset.active=String(visible);layer.dataset.bursts=JSON.stringify(Object.keys(groups).map(Number));
 };
}
