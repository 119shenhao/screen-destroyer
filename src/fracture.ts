import type {Damage} from './damage';
import {blotRadius,BLOT_Y_SCALE} from './blot';

type Point=[number,number];
function random(seed:number){
 let state=(Math.floor(seed*1000003)>>>0)||1;
 return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
}
function path(c:CanvasRenderingContext2D,pts:Point[]){
 c.beginPath();c.moveTo(...pts[0]);for(let k=1;k<pts.length;k++)c.lineTo(...pts[k]);
}
function crack(c:CanvasRenderingContext2D,pts:Point[],width:number,alpha:number){
 c.save();c.translate(.65,.78);path(c,pts);c.strokeStyle='rgba(13,19,28,'+alpha*.75+')';c.lineWidth=width+1.0;c.stroke();c.restore();
 path(c,pts);c.strokeStyle='rgba(242,249,255,'+alpha+')';c.lineWidth=width;c.stroke();
}
const point=(a:number,r:number):Point=>[Math.cos(a)*r,Math.sin(a)*r];
const TAU=Math.PI*2;
function interpolate(ray:Point[],t:number):Point{
 const f=Math.max(0,Math.min(ray.length-1,t*(ray.length-1)));const i=Math.min(ray.length-2,Math.floor(f));const k=f-i;
 return [ray[i][0]*(1-k)+ray[i+1][0]*k,ray[i][1]*(1-k)+ray[i+1][1]*k];
}
function impact(c:CanvasRenderingContext2D,x:number,y:number,n:number,seed:number){
 c.save();c.translate(x,y);c.lineCap='round';c.lineJoin='round';
 // Each hit adds a seeded layer. Existing fractures never change direction or disappear.
 for(let level=1;level<=n;level++){
  const rng=random(seed+level*91.73);
  const range=level===1?146:Math.min(245,112+level*19);
  const count=level===1?16:5+(level%3);
  const rays:Point[][]=[];
  const shift=rng()*TAU;
  for(let j=0;j<count;j++){
   const a=shift+(j+(rng()-.5)*.85)*TAU/count;
   const reach=range*(.32+rng()*.86)*(j%5===0?1.35:1);
   const segments=6+Math.floor(rng()*5),pts:Point[]=[point(a,2+rng()*4)];
   let angle=a;
   for(let k=1;k<=segments;k++){
    angle+=(rng()-.5)*.19;
    pts.push(point(angle,reach*k/segments));
   }
   rays.push(pts);
  }
  // Irregular small facets catch light differently; keep the underlying wallpaper visible.
  if(level<=3){
   for(let j=0;j<count;j++){
    const a=rays[j],b=rays[(j+1)%count];
    for(let k=0;k<5;k++){
     const t=.035+k*.095+rng()*.025,u=t+.045+rng()*.07;
     if(rng()<.32)continue;
     const poly=[interpolate(a,t),interpolate(b,t*(.8+rng()*.4)),interpolate(b,u),interpolate(a,u)];
     path(c,poly);c.closePath();c.fillStyle=rng()<.5?'rgba(216,239,255,.12)':'rgba(10,17,26,.16)';c.fill();
    }
   }
  }
  for(let j=0;j<count;j++){
   const ray=rays[j],other=rays[(j+1)%count];
   // Thick inner fracture, then fine jagged continuation to a long tapered tip.
   const width=level===1? .62+rng()*.52:.35+rng()*.49;
   crack(c,ray.slice(0,Math.ceil(ray.length*.62)),width,.62+rng()*.30);
   crack(c,ray.slice(Math.ceil(ray.length*.62)-1),width*.48,.36+rng()*.30);
   for(let k=1;k<ray.length-1;k++){
    if(rng()<.30)continue;
    const root=ray[k],prior=ray[k-1],a=Math.atan2(root[1]-prior[1],root[0]-prior[0]);
    const b=a+(rng()<.5?-1:1)*(.38+rng()*.95),len=(8+rng()*29)*(1-k/ray.length*.65);
    const tip:Point=[root[0]+Math.cos(b)*len,root[1]+Math.sin(b)*len];
    const mid:Point=[(root[0]+tip[0])*.5+(rng()-.5)*6,(root[1]+tip[1])*.5+(rng()-.5)*6];
    crack(c,[root,mid,tip],.23+rng()*.24,.34+rng()*.31);
   }
   // Crosslinks meet the actual radial paths, rather than forming identical circular rings.
   const rings=level===1?7:4;
   for(let k=0;k<rings;k++){
    if(rng()<.23)continue;
    const t=.045+k*(level===1?.106:.15)+rng()*.048;
    const u=interpolate(ray,t),v=interpolate(other,t*(.76+rng()*.43));
    const mid:Point=[(u[0]+v[0])*.5+(rng()-.5)*10,(u[1]+v[1])*.5+(rng()-.5)*10];
    crack(c,[u,mid,v],.3+rng()*.42,.42+rng()*.42);
   }
  }
  // Dense tiny crushed-glass veins and glitter around the contact point.
  const core=11+Math.min(level,5)*3;
  for(let k=0;k<(level===1?52:23);k++){
   const a=rng()*TAU,r=3+rng()*core,b=a+(rng()-.5)*1.15;
   const u=point(a,r),v=point(b,r+2+rng()*13),m:Point=[(u[0]+v[0])*.5+(rng()-.5)*3,(u[1]+v[1])*.5+(rng()-.5)*3];
   crack(c,[u,m,v],.24+rng()*.42,.45+rng()*.43);
   if(rng()<.42){c.fillStyle='rgba(245,251,255,.65)';c.fillRect(u[0],u[1],.6+rng()*1.2,.6+rng());}
  }
 }
 c.restore();
}
export function fractureOverlay(screen:HTMLCanvasElement){
 const layer=document.createElement('canvas');layer.id='fracture-overlay';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';screen.after(layer);
 const c=layer.getContext('2d');let revision=-1;
 return (d:Damage,w:number,h:number)=>{
  if(!c)return;
  if(layer.width===w&&layer.height===h&&revision===d.revision)return;
  layer.width=w;layer.height=h;revision=d.revision;
  const s=w/390;c.scale(s,s);
  for(let i=0;i<d.count;i++){
   const k=i*4;impact(c,d.data[k]*w/s,d.data[k+1]*h/s,d.data[k+2],d.data[k+3]);
  }
  // Erase the union of all dead-display silhouettes AFTER drawing every impact.
  // Otherwise later neighboring strikes can paint glass veins back over an existing black hole.
  c.save();c.globalCompositeOperation='destination-out';c.fillStyle='#000';
  for(let i=0;i<d.count;i++){
   const k=i*4,n=d.data[k+2];if(n<3)continue;
   const x=d.data[k]*390,y=d.data[k+1]*h/s,seed=d.data[k+3];
   c.beginPath();
   for(let j=0;j<=240;j++){
    const a=j*TAU/240,dx=Math.cos(a),dy=Math.sin(a);
    const r=(blotRadius(a,n,seed)+1.6)/Math.hypot(dx,dy*BLOT_Y_SCALE);
    const px=x+dx*r,py=y+dy*r;
    if(j===0)c.moveTo(px,py);else c.lineTo(px,py);
   }
   c.closePath();c.fill();
  }
  c.restore();
 };
}
