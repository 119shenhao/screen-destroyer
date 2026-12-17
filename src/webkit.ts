// Sprite/desktop baking only. Keep the same circular corners on older WebKit.
export function roundedPath(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){
 if(typeof c.roundRect==='function'){c.roundRect(x,y,w,h,r);return;}
 if(w<0){x+=w;w=-w;}
 if(h<0){y+=h;h=-h;}
 r=Math.max(0,Math.min(r,w/2,h/2));
 c.moveTo(x+r,y);
 c.arcTo(x+w,y,x+w,y+h,r);
 c.arcTo(x+w,y+h,x,y+h,r);
 c.arcTo(x,y+h,x,y,r);
 c.arcTo(x,y,x+w,y,r);
 c.closePath();
}

// Safari 15.0–15.3 has no native dialog top layer. Adapt only our own dialogs.
const stack:HTMLDialogElement[]=[];
export function prepareDialog(dialog:HTMLDialogElement){
 if(typeof dialog.showModal==='function')return;
 dialog.classList.add('fallback-dialog');
 dialog.setAttribute('role','dialog');
 dialog.setAttribute('aria-modal','true');
 dialog.tabIndex=-1;
 const shade=document.createElement('div');
 shade.className='fallback-shade';
 if(dialog.id==='portrait-required')shade.classList.add('fallback-portrait');
 let focus:HTMLElement|null=null;
 Object.defineProperty(dialog,'open',{get:()=>dialog.hasAttribute('open')});
 const cancel=(e:KeyboardEvent)=>{
  if(stack[stack.length-1]!==dialog)return;
  if(e.key==='Escape'){
   e.preventDefault();
   const event=new Event('cancel',{cancelable:true});
   dialog.dispatchEvent(event);
   if(!event.defaultPrevented)dialog.oncancel?.call(dialog,event);
   if(!event.defaultPrevented)dialog.close();
  }
  if(e.key==='Tab'){
   const choices=Array.from(dialog.querySelectorAll<HTMLElement>('button,input,textarea,select,[tabindex]'))
    .filter(el=>!el.matches(':disabled')&&el.tabIndex>=0&&el.getClientRects().length);
   const index=choices.indexOf(document.activeElement as HTMLElement);
   e.preventDefault();
   if(choices.length)choices[(index+(e.shiftKey?-1:1)+choices.length)%choices.length].focus();
  }
 };
 dialog.showModal=()=>{
  if(dialog.open)return;
  focus=document.activeElement as HTMLElement|null;
  stack.push(dialog);
  shade.style.zIndex=String(2000000+stack.length*2);
  dialog.style.zIndex=String(2000001+stack.length*2);
  document.body.append(shade);
  dialog.setAttribute('open','');
  document.addEventListener('keydown',cancel,true);
  dialog.focus({preventScroll:true});
 };
 dialog.close=()=>{
  if(!dialog.open)return;
  stack.splice(stack.indexOf(dialog),1);
  dialog.removeAttribute('open');
  shade.remove();
  document.removeEventListener('keydown',cancel,true);
  (stack[stack.length-1]??focus)?.focus({preventScroll:true});
  dialog.dispatchEvent(new Event('close'));
 };
}
