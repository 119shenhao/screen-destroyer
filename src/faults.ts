import type {Damage} from './damage';
// Only render persistent fault objects; never generate lines from the visual damage stage.
export function faultOverlay(screen:HTMLCanvasElement){
 const layer=document.createElement('canvas');layer.id='display-faults';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';
 screen.parentElement!.querySelector('#internal-board')!.after(layer);
 const c=layer.getContext('2d');let revision=-1;
 return (d:Damage,w:number,h:number)=>{
  if(!c)return;
  if(layer.width===w&&layer.height===h&&revision===d.faults.revision)return;
  layer.width=w;layer.height=h;revision=d.faults.revision;
  const s=w/390,H=h/s;c.scale(s,s);
  let vertical=0,horizontal=0;
  for(const line of d.faults.lines){
   c.fillStyle=line.color;c.globalAlpha=line.alpha;
   if(line.orientation==='vertical'){
    c.fillRect(line.position*390-line.width/2,0,line.width,H);vertical++;
   }else{
    c.fillRect(0,line.position*H-line.width/2,390,line.width);horizontal++;
   }
  }
  c.globalAlpha=1;layer.dataset.vertical=String(vertical);layer.dataset.horizontal=String(horizontal);
  layer.dataset.lines=JSON.stringify(d.faults.lines);
 };
}
