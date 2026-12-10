import type {Damage} from './damage';
import {nativeScene} from './engine-native/scene.ts';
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
// All physical board and hole geometry is composed by MaterialField, not a
// separate 16-hit legacy overlay. Keep the registered diagnostic layer.
export function boardOverlay(screen:HTMLCanvasElement,fracture:HTMLCanvasElement){
 const layer=document.createElement('canvas');layer.id='internal-board';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';fracture.after(layer);layer.width=layer.height=1;layer.dataset.renderer='native-board-rim';
 const host=nativeScene(screen);host.setStaticPass(layer.id,'canonical-material',false,()=>{});
 let revision=-1;return (d:Damage,_w:number,_h:number)=>{if(revision===d.revision)return;revision=d.revision;layer.dataset.holes=String([...d.records.values()].filter(p=>!p.blast&&p.strength>=5).length);};
}
