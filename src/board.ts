import {GPUVector} from './gpu-vector.ts';
import type {Damage} from './damage';
import {GPUMesh,hex} from './gpu-mesh.ts';
import {sharedGPUBoard} from './gpu-board.ts';
type Point=[number,number];
function rng(seed:number){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function polygon(c:CanvasRenderingContext2D,pts:Point[]){
 c.beginPath();c.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)c.lineTo(...pts[i]);c.closePath();
}
// All openings reveal the same stationary, screen-aligned synthetic internal hardware.
export function makeBoard(w:number,h:number,s:number){
 const b=document.createElement('canvas');b.width=w;b.height=h;
 const c=b.getContext('2d');if(!c)return b;
 const detail=s*.56;c.scale(detail,detail);const W=w/detail,H=h/detail;
 const random=rng(87623);
 const bg=c.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#245340');bg.addColorStop(.55,'#153d2f');bg.addColorStop(1,'#244e3c');
 c.fillStyle=bg;c.fillRect(0,0,W,H);
 // Fine solder-mask texture and routed copper tracks.
 c.lineJoin='round';c.lineCap='round';
 for(let j=0;j<Math.ceil(H/42);j++)for(let i=0;i<Math.ceil(W/46);i++){
  const x=i*46,y=j*42;
  for(let k=0;k<4;k++){
   const yy=y+5+k*7,xx=x+5+k*5;
   c.beginPath();c.moveTo(x-5,yy);c.lineTo(xx,yy);c.lineTo(xx+9,yy+9);c.lineTo(x+49,yy+9);
   c.strokeStyle='#112f25';c.lineWidth=2.2;c.stroke();
   c.strokeStyle=k%3===0?'#b79a49':'#77966c';c.lineWidth=.9;c.stroke();
   c.fillStyle='#d8b76a';c.beginPath();c.arc(xx,yy,1.5,0,Math.PI*2);c.fill();
   c.fillStyle='#26372a';c.beginPath();c.arc(xx,yy,.6,0,Math.PI*2);c.fill();
  }
  const cx=x+16,cy=y+15,ww=19+random()*10,hh=15+random()*7;
  if((i+j)%3!==0){
   c.fillStyle='#0d251f';c.fillRect(cx-2,cy-2,ww+4,hh+5);
   c.fillStyle='#c8bb8b';
   for(let k=2;k<ww-1;k+=3.8){c.fillRect(cx+k,cy-3,1.8,4);c.fillRect(cx+k,cy+hh-1,1.8,4);}
   for(let k=2;k<hh-1;k+=3.8){c.fillRect(cx-3,cy+k,4,1.7);c.fillRect(cx+ww-1,cy+k,4,1.7);}
   const chip=c.createLinearGradient(cx,cy,cx+ww,cy+hh);chip.addColorStop(0,'#555d60');chip.addColorStop(.23,'#262c2e');chip.addColorStop(1,'#141a1e');
   c.fillStyle=chip;c.fillRect(cx,cy,ww,hh);c.strokeStyle='#7c8584';c.lineWidth=.6;c.strokeRect(cx+.5,cy+.5,ww-1,hh-1);
   c.fillStyle='#929a94';c.fillRect(cx+3,cy+3,2,2);
   c.fillStyle='#67716d';c.fillRect(cx+6,cy+hh*.45,ww*.42,.9);c.fillRect(cx+6,cy+hh*.45+3,ww*.29,.8);
  }
  for(let k=0;k<3;k++){
   const rx=x+4+k*7,ry=y+35;
   c.fillStyle='#d3b378';c.fillRect(rx,ry,5,3.2);c.fillStyle=k%2?'#b3a083':'#34373a';c.fillRect(rx+1,ry,3,3.2);
  }
 }
 return b;
}
function outline(x:number,y:number,r:number,seed:number):Point[]{
 const random=rng(Math.floor(seed*193573));
 const pts:Point[]=[];
 for(let j=0;j<34;j++){
  const a=j*Math.PI*2/34,rr=r*(.79+random()*.37);
  pts.push([x+Math.cos(a)*rr,y+Math.sin(a)*rr*.84]);
 }
 return pts;
}
export function boardOverlay(screen:HTMLCanvasElement,fracture:HTMLCanvasElement){
 const layer=document.createElement('canvas');layer.id='internal-board';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';fracture.after(layer);
 const pass=new GPUVector(screen.parentElement!,layer,30,20),board=sharedGPUBoard(pass.gl);let revision=-1;
 return (d:Damage,w:number,h:number)=>{
  if(w<1||h<1)return;
  if(layer.width===w&&layer.height===h&&revision===d.revision)return;
  if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h;}
  revision=d.revision;
  const s=w/390;let holes=0;
  // Texture is generated lazily, once per render size, on this GPU context.
  let texture:WebGLTexture|undefined;
  for(let i=0;i<d.count;i++){if(d.data[i*4+2]>=4&&!d.blastSlots[i]){texture=board.getTexture(w,h,s);break;}}
  if(!texture){pass.setContentVisible(false);layer.dataset.holes='0';return;}
  const c=pass.beginNative(w,h);pass.setContentVisible(true);
  for(let i=0;i<d.count;i++){
   const k=i*4,n=d.data[k+2];if(n<4||d.blastSlots[i]||!texture)continue;
   holes++;
   const x=d.data[k]*390,y=d.data[k+1]*h/s,seed=d.data[k+3],r=8.5+(n-4)*1.6;
   const outer=outline(x,y,r+2.4,seed),inner=outline(x,y,r,seed);
   c.fan([x,y],outer,hex(0x111419));c.path(outer,.7,hex(0x52565b),true);
   c.board(texture,[x,y],r,inner);
   c.path(inner,.65,hex(0x797b79),true);
   for(let j=0;j<outer.length;j+=2){
    const a=outer[j],b=outer[(j+1)%outer.length],p=inner[j];
    c.triangle(a,b,p,hex(j%4===0?0x777b7e:0x31363c));
    c.path([a,p],.35,hex(0x858c90));
   }
  }
  pass.finish();layer.dataset.holes=String(holes);
 };
}
