import type {Damage} from './damage';
import {nativeScene} from './engine-native/scene.ts';
import {NativeShapes,ink} from './engine-native/shapes.ts';
import {markTiles} from './engine-native/geometry-chunks.ts';
export function faultOverlay(screen:HTMLCanvasElement){
 const layer=document.createElement('canvas');layer.id='display-faults';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';screen.parentElement!.querySelector('#internal-board')!.after(layer);
 layer.width=layer.height=1;layer.dataset.renderer='native-fault-lines';const host=nativeScene(screen);let revision=-1,W=0,H=0,shape:NativeShapes|undefined;
 let previous=0,tail:unknown;
 return (d:Damage,w:number,h:number)=>{if(W===w&&H===h&&revision===d.faults.revision)return;
  const list=d.faults.lines,tiles=new Set<string>();
  const append=W===w&&H===h&&previous<=list.length&&(!previous||list[previous-1]===tail);
  W=w;H=h;revision=d.faults.revision;const hh=h/w*390;let vertical=0,horizontal=0;
  shape??=new NativeShapes(host.gl);for(let i=0;i<list.length;i++){
   const l=list[i],v=l.orientation==='vertical';
   if(append&&i<previous){if(v)vertical++;else horizontal++;continue;}
   const radius=l.width/2+2;
   markTiles(tiles,v?{x:l.position*390-radius,y:0,w:radius*2,h:hh}:
    {x:0,y:l.position*hh-radius,w:390,h:radius*2});
   const c=ink(parseInt(l.color.slice(1),16),l.alpha);if(l.orientation==='vertical'){shape.rect(l.position*390-l.width/2,0,l.width,hh,c);vertical++;}else{shape.rect(0,l.position*hh-l.width/2,390,l.width,c);horizontal++;}}
  const changed=append?list.length-previous:list.length;
  previous=list.length;tail=list[list.length-1];
  const bytes=shape.retain(append);
  host.reportStaticWork(layer.id,changed,bytes);
  host.setStaticPass(layer.id,revision+':'+w+':'+h,!!d.faults.lines.length,()=>shape!.drawRetained(390,hh,host.emptyBoard),append?tiles:undefined);layer.dataset.vertical=String(vertical);layer.dataset.horizontal=String(horizontal);layer.dataset.lines=JSON.stringify(d.faults.lines);
 };
}
