import {clipStats} from './clip.ts';
import {getLocale} from './i18n';

const ms=(value:number)=>value.toFixed(1);
export function mountPerformance(settings:HTMLElement,canvas:HTMLCanvasElement){
 const toggle=document.createElement('button'),hud=document.createElement('output');
 toggle.id='developer-performance';toggle.type='button';
 hud.id='performance-hud';hud.hidden=true;hud.setAttribute('aria-live','off');
 hud.style.cssText='position:fixed;z-index:1000;left:6px;top:calc(env(safe-area-inset-top) + 6px);pointer-events:none;background:#091428e8;color:#d0ffdb;font:600 11px/1.45 monospace;padding:7px;border-radius:6px;white-space:pre-wrap;max-width:94vw;overflow-wrap:anywhere;direction:ltr';
 settings.append(toggle);document.body.append(hud);
 let enabled=false,previous=0,refresh=0,peak=0,long=0,errors=0,reason='',lastLong='';
 const intervals:number[]=[];
 const zh=()=>getLocale().startsWith('zh');
 const label=()=>{
  const tw=getLocale()==='zh-Hant';
  toggle.textContent=(tw?'效能監測':zh()?'性能监测':'Performance')+' · '+(enabled?'ON':'OFF');
  toggle.setAttribute('aria-pressed',String(enabled));
 };
 toggle.onclick=()=>{
  enabled=!enabled;hud.hidden=!enabled;label();previous=refresh=peak=long=0;lastLong='';intervals.length=0;
 };
 label();document.addEventListener('game-language-change',label);
 const fail=(error:unknown)=>{
  errors++;reason=String(error).slice(0,110);
  if(enabled)hud.textContent='JS × '+errors+' · '+reason;
 };
 window.addEventListener('error',e=>fail(e.message));
 window.addEventListener('unhandledrejection',e=>fail(e.reason));
 document.addEventListener('visibilitychange',()=>{previous=0;});
 const build=document.querySelector<HTMLMetaElement>('meta[name="build-commit"]')?.content.slice(0,7)??'dev';
 return {
  get enabled(){return enabled;},fail,
  idle(){previous=0;},
  record(start:number,logic:number,material:number,holes:number,growth:number,draw:number,input:number,count:number){
   if(!enabled)return;
   const delta=previous?start-previous:0;
   previous=start;
   if(delta>0){intervals.push(delta);if(intervals.length>90)intervals.shift();}
   const total=logic+draw,slow=Math.max(delta,total,input);
   if(slow>50){
    long++;
    lastLong=[input,logic,material,holes,growth,draw].map(ms).join('/');
    if(long<=3||long%30===0)console.info('Slow frame ms',ms(slow),lastLong);
   }
   peak=Math.max(peak,slow);
   if(start<refresh)return;
   refresh=start+300;
   const sorted=intervals.slice().sort((a,b)=>a-b),p95=sorted[Math.ceil(sorted.length*.95)-1]??0;
   const fps=Math.round(1000*intervals.length/(intervals.reduce((a,b)=>a+b,0)||1));
   const cn=zh();
   hud.textContent=[
    build+'  '+fps+' FPS  P95 '+ms(p95)+' ms',
    (cn?'输入/逻辑/材质/洞口/扩洞/绘制':'Input/Logic/Material/Holes/Growth/Draw')+' ms',
    [input,logic,material,holes,growth,draw].map(ms).join('/'),
    (cn?'长帧':'Slow')+' '+long+'  max '+ms(peak)+' ms  '+count+(cn?' 洞':' holes'),
    (cn?'静态上传 ':'Upload ')+Math.round(Number(canvas.dataset.nativeStaticUpload??0)/1024)+' KiB  JS '+errors+
    '  Clip '+clipStats.retries+'/'+clipStats.fallbacks,
    lastLong?'⚠ '+lastLong:'',reason
   ].filter(Boolean).join('\n');
  }
 };
}
