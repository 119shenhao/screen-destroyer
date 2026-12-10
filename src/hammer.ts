import {GPUVector} from './gpu-vector.ts';
import type {Damage} from './damage';
import {GPUMesh,triangles,hex,type Point,type Color} from './gpu-mesh.ts';

type Gradient={a:Point;b:Point;stops:[number,Color][]};
type Fill=string|Gradient;
const color=(s:string,alpha=1):Color=>{
 const n=parseInt(s.slice(1),16);return s.length===9?hex(n>>>8,(n&255)/255*alpha):hex(n,alpha);
};
const gradient=(x1:number,y1:number,x2:number,y2:number,stops:[number,string][]):Gradient=>({a:[x1,y1],b:[x2,y2],stops:stops.map(([p,c])=>[p,color(c)])});
const mix=(a:Color,b:Color,t:number):Color=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t];
function clip(poly:Point[],project:(p:Point)=>number,t:number,above:boolean):Point[]{
 const out:Point[]=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],u=project(a),v=project(b),ia=above?u>=t:u<=t,ib=above?v>=t:v<=t;
  if(ia)out.push(a);if(ia!==ib){const k=(t-u)/(v-u);out.push([a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]);}
 }
 return out;
}
function drawHammer(c:GPUMesh,x:number,y:number,angle:number,scale:number,mirror:number,alpha:number,shadow=false){
 const co=Math.cos(angle),si=Math.sin(angle);
 const world=([u,v]:Point):Point=>[x+mirror*scale*(u*co-v*si),y+scale*(u*si+v*co)];
 const solid=(s:string)=>shadow?hex(0x000000,alpha*.22):color(s,alpha);
 const line=(pts:Point[],s:string,width:number)=>{if(!shadow)c.path(pts.map(world),width*scale,solid(s));};
 function poly(points:Point[],fill:Fill,outline='#27292e',width=1.4){
  if(shadow||typeof fill==='string')c.polygon(points.map(world),solid(typeof fill==='string'?fill:'#000000'));
  else{
   const dx=fill.b[0]-fill.a[0],dy=fill.b[1]-fill.a[1],den=dx*dx+dy*dy||1;
   const project=(p:Point)=>((p[0]-fill.a[0])*dx+(p[1]-fill.a[1])*dy)/den;
   for(const tri of triangles(points)){
    const values=tri.map(project),lo=Math.min(...values),hi=Math.max(...values);
    const stops:[number,Color][]=[[Math.min(-1,lo-1),fill.stops[0][1]],...fill.stops,[Math.max(2,hi+1),fill.stops[fill.stops.length-1][1]]];
    for(let i=1;i<stops.length;i++){
     const [a,ca]=stops[i-1],[b,cb]=stops[i],pts=clip(clip(tri,project,a,true),project,b,false);
     for(let j=1;j+1<pts.length;j++){
      const p=[pts[0],pts[j],pts[j+1]],w=p.map(world),colors=p.map(v=>{const k=mix(ca,cb,Math.max(0,Math.min(1,(project(v)-a)/(b-a))));k[3]*=alpha;return k;});
      c.triangle(w[0],w[1],w[2],v=>colors[w.indexOf(v)]);
     }
    }
   }
  }
  if(width&&!shadow)c.path(points.map(world),width*scale,solid(outline),true);
 }
 const wood=gradient(0,-8,0,8,[[0,'#f5c27b'],[.24,'#e8a250'],[.65,'#b96b30'],[1,'#71391f']]);
 poly([[0,-6],[104,-7],[111,-3],[110,5],[5,7],[-2,4]],wood);
 for(let i=0;i<4;i++){
  const pts:Point[]=[];for(let j=0;j<=12;j++){const t=j/12,u=1-t;pts.push([u*u*u*16+3*u*u*t*34+3*u*t*t*48+t*t*t*66,u*u*u*(-4+i*2)+3*u*u*t*(-5+i*2)+3*u*t*t*(i*2)+t*t*t*(-4+i*2)]);}
  line(pts,'#8a4a2a99',.7);
 }
 const rubber=gradient(0,-8,0,9,[[0,'#e67b4f'],[.29,'#c94d37'],[.65,'#9e3028'],[1,'#5b2422']]);
 poly([[70,-8],[106,-9],[114,-5],[114,5],[108,9],[70,8],[65,5],[65,-4]],rubber);
 for(let i=0;i<5;i++)line([[77+i*6,-5],[75+i*6,5]],'#652a2877',1.2);
 const steel=gradient(-15,-20,17,15,[[0,'#f1f4f5'],[.14,'#c8d0d3'],[.40,'#78828a'],[.58,'#d9e0e3'],[.84,'#828c96'],[1,'#424b52']]);
 poly([[-14,-29],[9,-29],[16,-22],[16,15],[10,23],[-14,23],[-19,17],[-19,-22]],steel,'#262c31',1.7);
 poly([[9,-29],[16,-22],[16,15],[10,23],[7,16],[7,-21]],gradient(7,0,16,0,[[0,'#777f87'],[1,'#3c454d']]),'#333b41',.9);
 poly([[-19,-22],[-14,-29],[9,-29],[7,-21]],'#d9e1e3','#646f76',.8);
 poly([[-19,17],[-14,23],[10,23],[7,16]],'#535d66','#303940',.9);
 poly([[-17,-27],[8,-27],[13,-22],[10,-18],[-16,-18],[-21,-23]],gradient(-18,-27,12,-18,[[0,'#f1f5f7'],[.55,'#b5bfc5'],[1,'#6d7880']]),'#343c42',1.1);
 poly([[-18,15],[9,15],[17,20],[16,27],[-17,27],[-23,22]],gradient(-22,15,16,27,[[0,'#e6ecee'],[.34,'#a9b3ba'],[1,'#4a535c']]),'#272f36',1.2);
 line([[-15,-16],[-15,11]],'#f8fdffb0',1.15);
 line([[-16,17],[7,17]],'#f4f8fc90',1.15);
}
// Retain the original pivot, impact timing, handedness and swing trajectory.
export function hammerOverlay(screen:HTMLCanvasElement){
 const canvas=document.createElement('canvas');canvas.id='impact-overlay';canvas.setAttribute('aria-hidden','true');canvas.style.pointerEvents='none';screen.after(canvas);
 const pass=new GPUVector(screen.parentElement!,canvas,90,90);let staticKey='';
 return (d:Damage,t:number,w:number,h:number)=>{
  if(w<1||h<1)return;
  const active=screen.parentElement?.dataset.mode==='hammer',swing=t-d.swingTime,staticPose=!active?'hidden':swing<0||swing>=.34?'idle':'',key=staticPose+':'+w+':'+h;
  if(staticPose&&staticKey===key&&canvas.width===w&&canvas.height===h)return;staticKey=staticPose?key:'';
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const c=pass.beginNative(w,h);pass.setContentVisible(active);
  if(!active){canvas.dataset.pose='hidden';pass.finish();return;}
  const s=w/390,H=h/s;
  if(swing<0||swing>=.34){
   const scale=Math.min(1,H/350),x=390-103*scale,y=H-92*scale;
   drawHammer(c,x,y+2,.70,scale,1,1,true);drawHammer(c,x,y,.70,scale,1,1);
   canvas.dataset.pose='idle';pass.finish();return;
  }
  canvas.dataset.pose='swing';
  const x=d.swingAt[0]*390,y=d.swingAt[1]*H,contact=.070;
  const pre=Math.max(0,1-swing/contact),post=Math.max(0,(swing-contact)/(.34-contact));
  const lift=swing<contact?36*pre*pre:42*Math.sin(post*Math.PI*.5),angle=swing<contact?-.12-.80*pre:-.12-.54*Math.sin(post*Math.PI*.8);
  const fade=1-Math.max(0,(post-.53)/.47),scale=1+.10*pre,mirror=x>275?-1:1;
  const px=x+mirror*scale*25*Math.sin(angle),py=y-lift-scale*25*Math.cos(angle);
  if(swing<contact&&pre<.8)drawHammer(c,px,py-10,angle-.18,scale,mirror,.13);
  drawHammer(c,px,py+2,angle,scale,mirror,fade,true);drawHammer(c,px,py,angle,scale,mirror,fade);
  pass.finish();
 };
}
