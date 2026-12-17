import {clipStats,geometryExperimentSnapshot} from './clip.ts';
import {materialProfiler as mp,type MaterialSpan} from './material-profiler.ts';
import {getLocale} from './i18n';

const ms=(value:number)=>value.toFixed(1);
export function mountPerformance(settings:HTMLElement,canvas:HTMLCanvasElement){
 const toggle=document.createElement('button'),hud=document.createElement('output');
 toggle.id='developer-performance';toggle.type='button';
 hud.id='performance-hud';hud.hidden=true;hud.setAttribute('aria-live','off');
 hud.style.cssText='position:fixed;z-index:1000;left:6px;top:calc(env(safe-area-inset-top) + 6px);pointer-events:none;background:#091428e8;color:#d0ffdb;font:600 11px/1.45 monospace;padding:7px;border-radius:6px;white-space:pre-wrap;max-width:94vw;overflow-wrap:anywhere;direction:ltr';
 settings.insertBefore(toggle,settings.querySelector('#developer-panel'));document.body.append(hud);
 let enabled=false,previous=0,refresh=0,peak=0,long=0,errors=0,reason='',lastLong='';
 let prior=[0,0,0,0,0],work='',worst=0;
 const intervals:number[]=[];
 const zh=()=>getLocale().startsWith('zh');
 const label=()=>{
  const tw=getLocale()==='zh-Hant';
  toggle.textContent=(tw?'效能監測':zh()?'性能监测':'Performance')+' · '+(enabled?'ON':'OFF');
  toggle.setAttribute('aria-pressed',String(enabled));
 };
 toggle.onclick=()=>{
  enabled=!enabled;mp.setEnabled(enabled);hud.hidden=!enabled;label();previous=refresh=peak=long=worst=0;work=lastLong='';intervals.length=0;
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
  resetSamples(){mp.reset();previous=refresh=peak=long=worst=0;work=lastLong='';intervals.length=0;prior=[0,0,0,0,0];},
  idle(){previous=0;},
  record(start:number,logic:number,material:number,holes:number,growth:number,draw:number,input:number,count:number,inputMaterial:number){
   if(!enabled)return;
   const delta=previous?start-previous:0;
   previous=start;
   if(delta>0){intervals.push(delta);if(intervals.length>90)intervals.shift();}
   // RAF delta ends at this callback's START. Match it to the previous
   // callback and the input received in between. The residual includes
   // vsync, scheduling and other work, and is not a GPU timer.
   if(delta>50){
    long++;
    const gap=Math.max(0,delta-input-prior[0]-prior[4]);
    const detail=[input,prior[0],prior[1]+inputMaterial,...prior.slice(2)].map(ms).join('/');
    if(delta>peak){
     peak=delta;
     lastLong=detail+' '+(zh()?'间隔余量 ':'other ')+ms(gap)+' ms';
    }
    if(long<=3||long%30===0)console.info('Slow frame ms',ms(delta),detail,'gap',ms(gap));
   }
   peak=Math.max(peak,delta);
   prior=[logic,Math.max(0,material-inputMaterial),holes,growth,draw];
   if(logic+draw>worst){
    worst=logic+draw;
    work=prior.map(ms).join('/')+' · '+Math.round(Number(canvas.dataset.nativeStaticUpload??0)/1024)+' KiB';
   }
   if(start<refresh)return;
   refresh=start+300;
   const sorted=intervals.slice().sort((a,b)=>a-b),p95=sorted[Math.ceil(sorted.length*.95)-1]??0;
   const fps=Math.round(1000*intervals.length/(intervals.reduce((a,b)=>a+b,0)||1));
   const cn=zh();
   const {metrics,peaks}=mp.snapshot(),shot=peaks.shotgun;
   const stages:MaterialSpan[]=['query','mark','dose','generate','commit','candidates','mask','exposed-clip','split','clip-first','clip-retry','clip-fallback','clip-local','clip-covered'];
   const format=(name:MaterialSpan,m=metrics[name])=>m?name+' '+ms(m.max)+'ms ×'+m.calls+(m.detail?' '+m.detail:''):'';
   const slow=stages.filter(n=>metrics[n]).sort((a,b)=>metrics[b]!.max-metrics[a]!.max).slice(0,3);
   const shotStages=shot?stages.filter(n=>shot.metrics[n]).sort((a,b)=>shot.metrics[b]!.total-shot.metrics[a]!.total).slice(0,3):[];
   const clip=geometryExperimentSnapshot();
   hud.textContent=[
    build+'  '+fps+' FPS  P95 '+ms(p95)+' ms',
    canvas.dataset.coverageExperiment?(cn?'破坏算法：':'Geometry: ')+(canvas.dataset.coverageExperiment==='remaining'?(cn?'实验':'Experimental'):(cn?'原版':'Original')):'',
    canvas.dataset.clipExperiment?(cn?'裁剪：':'Clip engine: ')+(clip.enabled?(cn?'有界混合':'Bounded hybrid'):(cn?'原版':'Original'))+(clip.enabled?' · '+clip.calls+' / budget '+clip.budgetFailures+' / int '+clip.recoveries+' / old '+clip.legacyEscapes:''):'',
    (cn?'输入/逻辑/材质/洞口/扩洞/绘制':'Input/Logic/Material/Holes/Growth/Draw')+' ms',
    [input,logic,material,holes,growth,draw].map(ms).join('/'),
    (cn?'长帧':'Slow')+' '+long+'  max '+ms(peak)+' ms  '+count+(cn?' 洞':' holes'),
    (cn?'静态上传 ':'Upload ')+Math.round(Number(canvas.dataset.nativeStaticUpload??0)/1024)+' KiB  JS '+errors+
    '  Clip '+clipStats.retries+'/'+clipStats.fallbacks,
    lastLong?(cn?'最长帧 ':'Max gap ')+lastLong:'',
    work?(cn?'最忙帧(不含输入) ':'Max work (no input) ')+work:'',
    shot?(cn?'最慢齐射 ':'Slowest volley ')+ms(shot.duration)+'ms '+shot.detail+' / hit ×'+(shot.metrics.hit?.calls??0):'',
    shotStages.length?(cn?'齐射子项累计 ':'Volley child totals ')+shotStages.map(n=>n+' '+ms(shot!.metrics[n]!.total)).join(' / '):'',
    metrics.hit?(cn?'最慢单弹命中 ':'Peak hit ')+ms(metrics.hit.max)+'ms '+metrics.hit.detail:'',
    metrics['bug-hit']?(cn?'虫子受击峰值 ':'Peak bug hit ')+ms(metrics['bug-hit'].max)+'ms ×'+metrics['bug-hit'].calls:'',
    ...slow.map(n=>format(n)),
    reason
   ].filter(Boolean).join('\n');
  }
 };
}
