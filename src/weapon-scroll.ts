// Native horizontal scrolling remains the source of truth; controls are
// siblings of the weapon buttons and never participate in weapon selection.
import {loadSettings,updateSettings} from './settings-save.ts';
export const HINT_DELAY=850,HINT_DURATION=1050,HINT_DISTANCE=44;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export function scrollGeometry(view:number,total:number,offset:number){
 const max=Math.max(0,total-view),x=clamp(offset,0,max),overflow=view>0&&max>1;
 return {max,x,overflow,previous:overflow&&x>1,next:overflow&&x<max-1,
  width:total>0?clamp(view/total,0,1):1,left:total>0?x/total:0};
}
export function hintOffset(elapsed:number,max:number){
 const u=clamp(elapsed/HINT_DURATION,0,1);
 return Math.min(HINT_DISTANCE,Math.max(0,max))*Math.pow(Math.sin(Math.PI*u),2);
}
export function arrowTarget(view:number,total:number,offset:number,direction:-1|1){
 const g=scrollGeometry(view,total,offset);
 return clamp(g.x+direction*Math.min(view*.78,224),0,g.max);
}
const names:Record<string,[string,string]>={
 en:['Previous weapons','More weapons'],'zh-Hans':['前面的武器','更多武器'],'zh-Hant':['前面的武器','更多武器'],ja:['前の武器','他の武器'],ko:['이전 무기','다른 무기'],'es-MX':['Armas anteriores','Más armas'],'pt-BR':['Armas anteriores','Mais armas'],fr:['Armes précédentes','Plus d’armes'],de:['Vorherige Waffen','Weitere Waffen'],it:['Armi precedenti','Altre armi'],ru:['Предыдущее оружие','Больше оружия'],ar:['الأسلحة السابقة','المزيد من الأسلحة'],he:['כלי נשק קודמים','כלי נשק נוספים'],hi:['पिछले हथियार','और हथियार'],id:['Senjata sebelumnya','Senjata lainnya'],tr:['Önceki silahlar','Daha fazla silah'],vi:['Vũ khí trước','Thêm vũ khí'],th:['อาวุธก่อนหน้า','อาวุธเพิ่มเติม'],nl:['Vorige wapens','Meer wapens'],pl:['Poprzednia broń','Więcej broni'],sv:['Föregående vapen','Fler vapen'],nb:['Forrige våpen','Flere våpen'],da:['Forrige våben','Flere våben'],fi:['Edelliset aseet','Lisää aseita'],uk:['Попередня зброя','Більше зброї'],cs:['Předchozí zbraně','Další zbraně'],ro:['Arme anterioare','Mai multe arme'],hu:['Előző fegyverek','További fegyverek'],el:['Προηγούμενα όπλα','Περισσότερα όπλα'],ms:['Senjata sebelumnya','Lebih banyak senjata'],fil:['Mga naunang armas','Iba pang armas'],bn:['আগের অস্ত্র','আরও অস্ত্র']
};
export function initWeaponScroll(menu:HTMLElement){
 const found=menu.querySelector<HTMLElement>('.weapon-row');if(!found)return;
 // Capture an explicitly non-null element for nested event handlers.
 const row:HTMLElement=found;
 const shell=document.createElement('div');shell.className='weapon-strip';
 row.before(shell);shell.append(row);row.id='weapon-scroll-row';
 const arrow=(side:'left'|'right')=>{
  const b=document.createElement('button');b.type='button';b.className='weapon-scroll-arrow '+side;b.id='weapon-scroll-'+side;
  b.hidden=true;b.setAttribute('aria-controls',row.id);
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M9 5l7 7-7 7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  shell.append(b);return b;
 };
 const left=arrow('left'),right=arrow('right');
 const track=document.createElement('div'),thumb=document.createElement('div');
 track.className='weapon-scroll-track';track.setAttribute('aria-hidden','true');thumb.className='weapon-scroll-thumb';track.append(thumb);shell.append(track);
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 let seen=false,timer=0,frame=0,animating=false;
 void loadSettings().then(state=>{
  if(!seen&&state?.hint){seen=true;clear();shell.dataset.hint='seen';}
 });
 shell.dataset.hint=seen?'seen':'idle';
 function remember(){seen=true;updateSettings({hint:true});}
 function labels(){const pair=names[document.documentElement.lang]??names.en;left.setAttribute('aria-label',pair[0]);right.setAttribute('aria-label',pair[1]);}
 function geometry(){return scrollGeometry(row.clientWidth,row.scrollWidth,row.scrollLeft);}
 function update(){
  const g=geometry(),visible=!menu.hidden&&g.overflow;
  left.hidden=!visible||!g.previous;right.hidden=!visible||!g.next;track.style.visibility=visible?'visible':'hidden';
  thumb.style.width=(100*g.width)+'%';thumb.style.left=(100*g.left)+'%';
  shell.dataset.overflow=String(visible);
 }
 function clear(){if(timer)window.clearTimeout(timer);timer=0;if(frame)cancelAnimationFrame(frame);frame=0;animating=false;}
 function cancel(consume:boolean){
  const wasAnimating=animating;clear();
  if(consume&&!seen){remember();shell.dataset.hint='skipped';}
  else if(wasAnimating)shell.dataset.hint='cancelled';
  update();
 }
 function canHint(){return !seen&&!menu.hidden&&!document.hidden&&document.documentElement.dataset.portraitBlocked!=='true'&&!reduced.matches&&geometry().overflow&&row.scrollLeft<=1;}
 function schedule(){
  if(!canHint()||timer||animating)return;
  timer=window.setTimeout(()=>{
   timer=0;if(!canHint())return;
   remember();animating=true;shell.dataset.hint='running';let start=-1,peak=0;
   const tick=(time:number)=>{
    frame=0;if(!animating)return;
    if(menu.hidden||document.hidden||document.documentElement.dataset.portraitBlocked==='true'||reduced.matches){cancel(false);return;}
    if(start<0)start=time;
    const elapsed=time-start;
    row.scrollLeft=hintOffset(elapsed,geometry().max);
    peak=Math.max(peak,row.scrollLeft);shell.dataset.hintPeak=String(peak);update();
    if(elapsed>=HINT_DURATION){row.scrollLeft=0;animating=false;shell.dataset.hint='done';update();return;}
    frame=requestAnimationFrame(tick);
   };
   frame=requestAnimationFrame(tick);
  },HINT_DELAY);
 }
 function move(direction:-1|1){
  cancel(true);row.scrollTo({left:arrowTarget(row.clientWidth,row.scrollWidth,row.scrollLeft,direction),behavior:reduced.matches?'auto':'smooth'});update();
 }
 left.addEventListener('click',()=>move(-1));right.addEventListener('click',()=>move(1));
 row.addEventListener('scroll',update,{passive:true});
 // A touch, wheel or key anywhere in the game wins over the onboarding demo.
 // Capture occurs before any weapon selection handler.
 for(const event of ['pointerdown','touchstart','wheel','keydown'] as const)document.addEventListener(event,()=>cancel(true),{capture:true,passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel(false);else{update();schedule();}});
 document.addEventListener('game-orientation-change',()=>{if(document.documentElement.dataset.portraitBlocked==='true')cancel(false);else{update();schedule();}});
 reduced.addEventListener('change',()=>{if(reduced.matches)cancel(false);else schedule();});
 document.addEventListener('game-language-change',labels);
 const resize=new ResizeObserver(()=>{update();schedule();});resize.observe(row);resize.observe(menu);
 new MutationObserver(()=>{if(menu.hidden)cancel(false);else{update();schedule();}}).observe(menu,{attributes:true,attributeFilter:['hidden']});
 labels();update();schedule();
}
