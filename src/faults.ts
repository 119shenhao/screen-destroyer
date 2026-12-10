import {GPUVector} from './gpu-vector.ts';
import type {Damage} from './damage';
// Only render persistent fault objects; never generate lines from the visual damage stage.
export function faultOverlay(screen:HTMLCanvasElement){
 const layer=document.createElement('canvas');layer.id='display-faults';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';
 screen.parentElement!.querySelector('#internal-board')!.after(layer);
 const c=new GPUVector(screen.parentElement!,layer,30,40);let revision=-1;
 return (d:Damage,w:number,h:number)=>{
  if(!c)return;
  if(layer.width===w&&layer.height===h&&revision===d.faults.revision)return;
  if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h;}revision=d.faults.revision;
  if(!d.faults.lines.length){c.setContentVisible(false);layer.dataset.vertical='0';layer.dataset.horizontal='0';layer.dataset.lines='[]';return;}
  c.setContentVisible(true);const s=w/390,H=h/s;c.setTransform(s,0,0,s,0,0);c.clearRect(0,0,390,H);
  let vertical=0,horizontal=0;
  for(const line of d.faults.lines){
   c.fillStyle=line.color;c.globalAlpha=line.alpha;
   if(line.orientation==='vertical'){
    c.fillRect(line.position*390-line.width/2,0,line.width,H);vertical++;
   }else{
    c.fillRect(0,line.position*H-line.width/2,390,line.width);horizontal++;
   }
  }
  c.globalAlpha=1;c.finish();layer.dataset.vertical=String(vertical);layer.dataset.horizontal=String(horizontal);
  layer.dataset.lines=JSON.stringify(d.faults.lines);
 };
}
