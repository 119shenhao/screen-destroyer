// Keep the existing #screen pointer/touch pipeline separate. Based on the CLS
// second-touch guard: ordinary DOM taps and scrolling remain native.
const TAP_MS=500,TAP_RADIUS=10,DOUBLE_RADIUS=24;
type Point={clientX:number;clientY:number};
type Tap=Point&{endedAt:number};
type Scroll={element:HTMLElement;left:number;top:number;horizontal:boolean;vertical:boolean};
type Gesture=Point&{id:number;startedAt:number;moved:boolean;blocked:boolean;activation:HTMLElement|null;scroll:Scroll|null};
const near=(a:Point,b:Point,r:number)=>(a.clientX-b.clientX)**2+(a.clientY-b.clientY)**2<=r*r;
const nativeControl=(element:Element)=>!!element.closest('input,select,textarea,[contenteditable]:not([contenteditable="false"])');
const domTarget=(target:EventTarget|null)=>target instanceof Element&&!target.closest('#screen')&&!nativeControl(target)?target:null;
const activationFor=(target:Element)=>target.closest<HTMLElement>('button,a[href],label,[role="button"]');
function scroller(target:Element,view:Window):Scroll|null{
 for(let element:Element|null=target;element;element=element.parentElement){
  if(!(element instanceof HTMLElement))continue;
  const style=view.getComputedStyle(element),horizontal=/^(auto|scroll|overlay)$/.test(style.overflowX)&&element.scrollWidth>element.clientWidth,vertical=/^(auto|scroll|overlay)$/.test(style.overflowY)&&element.scrollHeight>element.clientHeight;
  if(horizontal||vertical)return {element,left:element.scrollLeft,top:element.scrollTop,horizontal,vertical};
 }
 return null;
}
export function installDomTouchGuard(doc:Document){
 let last:Tap|null=null,gesture:Gesture|null=null,ghost:(Point&{activation:HTMLElement;until:number})|null=null;
 const view=doc.defaultView!;
 const clear=()=>{last=gesture=ghost=null;};
 for(const type of ['contextmenu','selectstart','dblclick','gesturestart','gesturechange'] as const)doc.addEventListener(type,e=>{
  if(domTarget(e.target)&&e.cancelable)e.preventDefault();
 },{capture:true});
 doc.addEventListener('touchstart',e=>{
  if(!e.isTrusted)return;
  const previous=last;clear();
  const target=domTarget(e.target),touch=e.changedTouches[0];
  if(!target||e.touches.length!==1||!touch)return;
  const blocked=!!(previous&&e.timeStamp-previous.endedAt<=TAP_MS&&near(touch,previous,DOUBLE_RADIUS)&&e.cancelable);
  if(blocked)e.preventDefault();
  gesture={clientX:touch.clientX,clientY:touch.clientY,id:touch.identifier,startedAt:e.timeStamp,moved:false,blocked,activation:blocked?activationFor(target):null,scroll:blocked?scroller(target,view):null};
 },{capture:true,passive:false});
 doc.addEventListener('touchmove',e=>{
  const g=gesture;if(!e.isTrusted||!g)return;
  const touch=e.touches[0];
  if(e.touches.length!==1||!touch||touch.identifier!==g.id){clear();return;}
  if(!near(touch,g,TAP_RADIUS))g.moved=true;
  // Only an exceptional swipe beginning as a second tap needs manual scrolling.
  // Ordinary swipes use the browser (including native inertia and RTL behavior).
  if(g.blocked&&g.moved&&g.scroll){
   const s=g.scroll;
   if(s.horizontal)s.element.scrollLeft=s.left+g.clientX-touch.clientX;
   if(s.vertical)s.element.scrollTop=s.top+g.clientY-touch.clientY;
  }
 },{capture:true,passive:true});
 doc.addEventListener('touchend',e=>{
  if(!e.isTrusted)return;
  const g=gesture;gesture=null;
  const touch=e.changedTouches[0];
  if(!g||!touch||touch.identifier!==g.id||e.touches.length!==0)return;
  if(g.blocked&&e.cancelable)e.preventDefault();
  if(g.moved||e.timeStamp-g.startedAt>=TAP_MS||!near(touch,g,TAP_RADIUS))return;
  const end=doc.elementFromPoint(touch.clientX,touch.clientY);
  if(!end||!domTarget(end))return;
  last={clientX:touch.clientX,clientY:touch.clientY,endedAt:e.timeStamp};
  const button=g.activation;
  if(g.blocked&&button&&button.isConnected&&button.contains(end)&&!button.matches(':disabled,[aria-disabled="true"]')){
   ghost={activation:button,clientX:touch.clientX,clientY:touch.clientY,until:e.timeStamp+400};
   // Synchronous within the trusted touchend: preserve menu and picker activation.
   button.click();
  }
 },{capture:true,passive:false});
 doc.addEventListener('touchcancel',clear,{capture:true,passive:true});
 doc.addEventListener('click',e=>{
  if(!ghost||!e.isTrusted||e.timeStamp>ghost.until||!(e.target instanceof Node)||!ghost.activation.contains(e.target)||!near(e,ghost,TAP_RADIUS))return;
  const event=e as MouseEvent&{pointerType?:string;sourceCapabilities?:{firesTouchEvents:boolean}|null};
  const touch=event.pointerType?event.pointerType==='touch':event.sourceCapabilities!=null?event.sourceCapabilities.firesTouchEvents:e.detail>0&&view.matchMedia('(pointer: coarse)').matches;
  if(touch){ghost=null;e.preventDefault();e.stopImmediatePropagation();}
 },true);
 doc.addEventListener('visibilitychange',clear);
 view.addEventListener('pagehide',clear);
}
