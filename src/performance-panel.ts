import {GpuSampler} from './engine-native/gpu-sampler.ts';
import {clipStats,geometryStatsSnapshot} from './clip.ts';
import {materialProfiler as mp,type MaterialSpan} from './material-profiler.ts';
import {getLocale} from './i18n';

const ms=(value:number)=>value.toFixed(1);
export function mountPerformance(settings:HTMLElement,canvas:HTMLCanvasElement,gl:WebGL2RenderingContext){
 const toggle=document.createElement('button'),hud=document.createElement('output');
 toggle.id='developer-performance';toggle.type='button';
 hud.id='performance-hud';hud.hidden=true;hud.setAttribute('aria-live','off');
 hud.style.cssText='position:fixed;z-index:1000;left:6px;top:calc(env(safe-area-inset-top) + 6px);pointer-events:none;background:#091428e8;color:#d0ffdb;font:600 11px/1.45 monospace;padding:7px;border-radius:6px;white-space:pre-wrap;max-width:94vw;overflow-wrap:anywhere;direction:ltr';
 settings.insertBefore(toggle,settings.querySelector('#developer-panel'));document.body.append(hud);
 let enabled=false,previous=0,refresh=0,peak=0,long=0,errors=0,reason='',lastLong='';
 let prior=[0,0,0,0,0],work='',worst=0;
 // An interval belongs to the previously submitted frame. Preserve both
 // an isolated hitch and the slowest full 90-frame window across recovery.
 const intervals:number[]=[],loads:number[][]=[];
 let previousLoad=[0,0,0],peakLoad='',slowest='',maxWindow=0,windowMs=0;
 let gpu:GpuSampler|undefined,recoverUntil=0,largestUpload=0,uploadMs=0,peakRows=0,peakTiles=0;
 let heap=0,drop=0;
 const clearHistory=()=>{
  gpu?.reset();recoverUntil=largestUpload=uploadMs=peakRows=peakTiles=heap=drop=0;
  previous=refresh=peak=long=worst=maxWindow=windowMs=0;
  work=lastLong=peakLoad=slowest='';intervals.length=loads.length=0;
  prior=[0,0,0,0,0];previousLoad=[0,0,0];
 };
 const zh=()=>getLocale().startsWith('zh');
 const label=()=>{
  const tw=getLocale()==='zh-Hant';
  toggle.textContent=(tw?'效能監測':zh()?'性能监测':'Performance')+' · '+(enabled?'ON':'OFF');
  toggle.setAttribute('aria-pressed',String(enabled));
 };
 toggle.onclick=()=>{
  enabled=!enabled;mp.setEnabled(enabled);hud.hidden=!enabled;label();clearHistory();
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
  beginDraw(blasts:number,start:number){
   if(!enabled)return;
   if(blasts)recoverUntil=start+1200;
   (gpu??=new GpuSampler(gl)).start(blasts?1:start<recoverUntil?2:0);
  },
  endDraw(){gpu?.end();},
  resetSamples(){mp.reset();clearHistory();},
  idle(){previous=0;},
  record(start:number,logic:number,material:number,holes:number,growth:number,draw:number,input:number,count:number,inputMaterial:number,blasts:number){
   if(!enabled)return;
   const uploaded=Number(canvas.dataset.remainsBytes??0);
   if(uploaded>largestUpload){largestUpload=uploaded;peakRows=Number(canvas.dataset.remainsWrites??0);}
   uploadMs=Math.max(uploadMs,Number(canvas.dataset.remainsPrep??0));
   peakTiles=Math.max(peakTiles,Number(canvas.dataset.remainsTiles??0));
   const delta=previous?start-previous:0;
   previous=start;
   if(delta>0){
    intervals.push(delta);loads.push(previousLoad);windowMs+=delta;
    if(intervals.length>90){windowMs-=intervals.shift()!;loads.shift();}
    if(intervals.length===90&&windowMs>maxWindow){
     maxWindow=windowMs;
     const maxima=[0,0,0];
     for(const load of loads)for(let i=0;i<3;i++)maxima[i]=Math.max(maxima[i],load[i]);
     slowest=Math.round(90000/windowMs)+' FPS · '+maxima.join('/');
    }
   }
   // RAF delta ends at this callback's START. Match it to the previous
   // callback and the input received in between. The residual includes
   // vsync, scheduling and other work, and is not a GPU timer.
   if(delta>50){
    long++;
    const gap=Math.max(0,delta-input-prior[0]-prior[4]);
    const detail=[input,prior[0],prior[1]+inputMaterial,...prior.slice(2)].map(ms).join('/');
    if(delta>peak){
     peak=delta;peakLoad=previousLoad.join('/');
     lastLong=detail+' '+(zh()?'间隔余量 ':'other ')+ms(gap)+' ms';
    }
    if(long<=3||long%30===0)console.info('Slow frame ms',ms(delta),detail,'gap',ms(gap));
   }
   peak=Math.max(peak,delta);
   previousLoad=[Number(canvas.dataset.remains??0),Number(canvas.dataset.remainsComposite??0),blasts];
   prior=[logic,Math.max(0,material-inputMaterial),holes,growth,draw];
   if(logic+draw>worst){
    worst=logic+draw;
    work=prior.map(ms).join('/')+' · '+Math.round(Number(canvas.dataset.nativeStaticUpload??0)/1024)+' KiB';
   }
   if(start<refresh)return;
   refresh=start+300;
   const used=(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize;
   if(used){drop=Math.max(drop,heap-used);heap=used;}
   const sorted=intervals.slice().sort((a,b)=>a-b),p95=sorted[Math.ceil(sorted.length*.95)-1]??0;
   const fps=Math.round(1000*intervals.length/(intervals.reduce((a,b)=>a+b,0)||1));
   const cn=zh();
   const {metrics,peaks}=mp.snapshot(),shot=peaks.shotgun;
   const stages:MaterialSpan[]=['query','mark','dose','generate','commit','candidates','mask','exposed-clip','split','clip-first','clip-retry','clip-fallback','clip-local','clip-covered'];
   const format=(name:MaterialSpan,m=metrics[name])=>m?name+' '+ms(m.max)+'ms ×'+m.calls+(m.detail?' '+m.detail:''):'';
   const slow=stages.filter(n=>metrics[n]).sort((a,b)=>metrics[b]!.max-metrics[a]!.max).slice(0,3);
   const shotStages=shot?stages.filter(n=>shot.metrics[n]).sort((a,b)=>shot.metrics[b]!.total-shot.metrics[a]!.total).slice(0,3):[];
   const clip=geometryStatsSnapshot();
   hud.textContent=[
    build+'  '+fps+' FPS  P95 '+ms(p95)+' ms',
    canvas.dataset.coverageExperiment?(cn?'破坏算法：':'Geometry: ')+(canvas.dataset.coverageExperiment==='remaining'?(cn?'实验':'Experimental'):(cn?'原版':'Original')):'',
    (cn?'裁剪：有界混合':'Clip: Bounded hybrid')+' · '+clip.calls+' / budget '+clip.budgetFailures+' / int '+clip.recoveries+' / max '+ms(clip.maxOperationMs)+'ms',
    (cn?'输入/逻辑/材质/洞口/扩洞/绘制':'Input/Logic/Material/Holes/Growth/Draw')+' ms',
    [input,logic,material,holes,growth,draw].map(ms).join('/'),
    (cn?'长帧':'Slow')+' '+long+'  max '+ms(peak)+' ms  '+count+(cn?' 洞':' holes'),
    (cn?'静态上传 ':'Upload ')+Math.round(Number(canvas.dataset.nativeStaticUpload??0)/1024)+' KiB  JS '+errors+
    '  Clip '+clipStats.retries+'/'+clipStats.fallbacks,
    (cn?'残骸/复用/批次 ':'Marks/reuse/batches ')+[canvas.dataset.remains,canvas.dataset.settled,canvas.dataset.remainsPasses].map(v=>v??'0').join('/')+
     '  '+Math.round(Number(canvas.dataset.remainsBytes??0)/1024)+' KiB',
    (cn?'跳过黑区/延后液晶 ':'Void tiles/deferred LCD ')+(canvas.dataset.nativeVoidTiles??0)+'/'+(canvas.dataset.deferredLcd??0),
    (cn?'残骸峰值 上传/行/准备/复用块 ':'Peak KiB/rows/prep/tiles ')+Math.round(largestUpload/1024)+' KiB/'+peakRows+'/'+ms(uploadMs)+'ms/'+peakTiles,
    (cn?'GPU峰值 常规/爆炸/恢复 ':'GPU max base/blast/post ')+(gpu?.supported?gpu.maxima.map(v=>v?ms(v):'–').join('/')+' ms':(cn?'不支持':'n/a'))+
     (heap?'  '+(cn?'堆降幅 ':'heap drop ')+ms(drop/1048576)+' MiB':''),
    slowest?(cn?'最低90帧均值 · 残骸/合成复用/爆炸峰值 ':'Min 90f · peak marks/composite/blasts ')+slowest:'',
    peakLoad?(cn?'最长帧 残骸/合成复用/爆炸 ':'Max gap marks/composite/blasts ')+peakLoad:'',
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
