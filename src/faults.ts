import type {Damage} from './damage';
import {nativeScene} from './engine-native/scene.ts';
import {NativeShapes,ink} from './engine-native/shapes.ts';
export function faultOverlay(screen:HTMLCanvasElement){
 const layer=document.createElement('canvas');layer.id='display-faults';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';screen.parentElement!.querySelector('#internal-board')!.after(layer);
 layer.width=layer.height=1;layer.dataset.renderer='native-fault-lines';const host=nativeScene(screen);let revision=-1,W=0,H=0,shape:NativeShapes|undefined;
 return (d:Damage,w:number,h:number)=>{if(W===w&&H===h&&revision===d.faults.revision)return;W=w;H=h;revision=d.faults.revision;const hh=h/w*390;let vertical=0,horizontal=0;
  shape??=new NativeShapes(host.gl);for(const l of d.faults.lines){const c=ink(parseInt(l.color.slice(1),16),l.alpha);if(l.orientation==='vertical'){shape.rect(l.position*390-l.width/2,0,l.width,hh,c);vertical++;}else{shape.rect(0,l.position*hh-l.width/2,390,l.width,c);horizontal++;}}
  shape.retain();host.setStaticPass(layer.id,revision+':'+w+':'+h,!!d.faults.lines.length,()=>shape!.drawRetained(390,hh,host.emptyBoard));layer.dataset.vertical=String(vertical);layer.dataset.horizontal=String(horizontal);layer.dataset.lines=JSON.stringify(d.faults.lines);
 };
}
