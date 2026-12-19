import {renderSize} from './resolution.ts';
import {homeTexture} from './home.ts';
import {prepareDialog} from './webkit.ts';
import {t} from './i18n.ts';
import {editorLabels} from './wallpaper-labels.ts';
import {layout,center,clamp,type Crop} from './wallpaper-crop.ts';
import './wallpaper-editor.css';

type Point={x:number,y:number};
export function editWallpaper(image:HTMLCanvasElement,crop:Crop,icons:boolean,save:(crop:Crop,icons:boolean)=>Promise<void>){
 const [title,cancel,hint,soft,low,reset]=editorLabels();
 const dialog=document.createElement('dialog');
 dialog.id='wallpaper-editor';
 dialog.setAttribute('aria-label',title);
 dialog.innerHTML='<div class="crop-stage"></div><header><button id="crop-cancel"></button><strong></strong><button id="crop-done"></button></header><footer><output aria-live="polite"></output><aside></aside><div><label><input type="checkbox" id="crop-icons"><span></span></label><button id="crop-reset"></button></div></footer>';
 document.body.append(dialog);
 prepareDialog(dialog);
 const stage=dialog.querySelector<HTMLElement>('.crop-stage')!;
 const done=dialog.querySelector<HTMLButtonElement>('#crop-done')!;
 const toggle=dialog.querySelector('input')!;
 const status=dialog.querySelector('output')!;
 const undo=dialog.querySelector<HTMLButtonElement>('#crop-reset')!;
 const back=dialog.querySelector<HTMLButtonElement>('#crop-cancel')!;
 dialog.querySelector('strong')!.textContent=title;
 dialog.querySelector('aside')!.textContent=hint;
 dialog.querySelector('span')!.textContent=t('wallpaperIcons');
 back.textContent=cancel;done.textContent=t('done');undo.textContent=reset;
 toggle.checked=icons;
 stage.append(image);
 dialog.showModal();
 let w=stage.clientWidth,h=stage.clientHeight,busy=false;
 let overlay:HTMLCanvasElement|undefined;
 const points=new Map<number,Point>();
 function draw(){
  const box=layout(image,crop,w,h);
  crop.x=(box.x+w/2)/box.width;crop.y=(box.y+h/2)/box.height;
  image.style.transform='translate3d('+(-box.x)+'px,'+(-box.y)+'px,0) scale('+box.scale+')';
  const veryLow=box.quality<.25;
  done.disabled=busy;
  status.textContent=(veryLow?low:box.quality<.5?soft:'')+'  '+Math.round(w/box.scale)+' × '+Math.round(h/box.scale)+' px';
  status.dataset.quality=veryLow?'low':box.quality<.5?'soft':'ok';
  stage.dataset.zoom=String(crop.z);
 }
 function releaseOverlay(){
  if(!overlay)return;
  overlay.remove();overlay.width=overlay.height=0;overlay=undefined;
 }
 function resize(){
  points.clear();
  w=stage.clientWidth;h=stage.clientHeight;
  if(!w||!h)return;
  releaseOverlay();
  const target=renderSize(w,h,'detail');
  overlay=homeTexture(target.width,target.height,w,h,true,undefined,true);
  overlay.hidden=!toggle.checked;stage.append(overlay);draw();
 }
 toggle.onchange=()=>{if(overlay)overlay.hidden=!toggle.checked;};
 undo.onclick=()=>{if(!busy){crop=center();draw();}};
 function move(from:Point,to:Point,factor:number){
  const box=layout(image,crop,w,h);
  const z=clamp(crop.z*factor,1,4),ratio=z/crop.z;
  crop={x:((box.x+from.x)*ratio-to.x+w/2)/(box.width*ratio),
        y:((box.y+from.y)*ratio-to.y+h/2)/(box.height*ratio),z};
  draw();
 }
 function fingers(){
  const [a,b]=[...points.values()];
  return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:{...a,d:1};
 }
 let tap:Point|undefined,last:Point|undefined,when=0,start=0;
 const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
 stage.onpointerdown=e=>{
  if(busy||points.size>=2)return;
  stage.setPointerCapture(e.pointerId);
  const p={x:e.clientX,y:e.clientY};
  points.set(e.pointerId,p);tap=points.size===1?p:undefined;start=e.timeStamp;
 };
 stage.onpointermove=e=>{
  if(!points.has(e.pointerId)||busy)return;
  const prev=fingers(),p={x:e.clientX,y:e.clientY};
  if(tap&&distance(p,tap)>8)tap=undefined;
  points.set(e.pointerId,p);
  const next=fingers();move(prev,next,next.d/prev.d);
 };
 stage.onpointerup=e=>{
  if(!points.delete(e.pointerId))return;
  if(tap&&e.timeStamp-start<320){
   if(last&&e.timeStamp-when<350&&distance(last,tap)<25){undo.click();last=undefined;}
   else{last=tap;when=e.timeStamp;}
  }
  tap=undefined;
 };
 stage.onlostpointercapture=stage.onpointercancel=e=>{if(points.delete(e.pointerId))tap=undefined;};
 stage.onwheel=e=>{
  e.preventDefault();if(busy)return;
  const p={x:e.clientX,y:e.clientY};move(p,p,Math.exp(-e.deltaY*.002));
 };
 resize();window.addEventListener('resize',resize);
 return new Promise<void>(resolve=>{
  function exit(){
   window.removeEventListener('resize',resize);
   dialog.close();dialog.remove();releaseOverlay();image.remove();resolve();
  }
  back.onclick=()=>{if(!busy)exit();};
  dialog.oncancel=e=>{e.preventDefault();if(!busy)exit();};
  done.onclick=async()=>{
   if(busy||done.disabled)return;
   busy=toggle.disabled=undo.disabled=back.disabled=done.disabled=true;
   try{await save({...crop},toggle.checked);exit();}
   catch{
    busy=toggle.disabled=undo.disabled=back.disabled=false;
    draw();status.textContent=t('photoError');
   }
  };
 });
}
