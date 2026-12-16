// Start the Vite dev server on 4174. Pass the original SoundBank via git.
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {stripTypeScriptTypes} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.SCREEN_DESTROYER_PLAYWRIGHT||'playwright');
const base=process.argv.includes('--soak')?'':stripTypeScriptTypes(execFileSync('git',['show','9e5b9ed:src/sound-bank.ts'],{encoding:'utf8'}));
const browser=await chromium.launch({executablePath:process.env.SCREEN_DESTROYER_CHROMIUM,args:['--autoplay-policy=no-user-gesture-required','--enable-precise-memory-info']});
try{
 for(const size of process.argv.includes('--soak')?[500]:[100,300,500]){
 for(const mode of process.argv.includes('--soak')?['soak']:['original','off','on']){
 const page=await browser.newPage();
 await page.route('**/blank.html',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));
 await page.goto('http://127.0.0.1:4174/blank.html');
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Performance.enable');
 const cpu=async()=>(await cdp.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value;
 const before=await cpu(),start=Date.now();
 const data=await page.evaluate(async({size,mode,base})=>{
  const {SoundBank}=await import(mode==='original'?URL.createObjectURL(new Blob([base],{type:'text/javascript'})):'/src/sound-bank.ts');
  const {BugMixer,bugSamples}=await import('/src/bug-audio.ts');
  const samples=mode==='original'?{}:bugSamples(24000);
  const pcm=[new Float32Array(3696)];
  for(let j=0;j<pcm[0].length;j++)pcm[0][j]=Math.sin(j*.08)*Math.exp(-j/500);
  const proto=AudioBufferSourceNode.prototype;
  const startNode=proto.start,stopNode=proto.stop,live=new Set();
  let high=0;
  proto.start=function(...args){
   startNode.apply(this,args);live.add(this);high=Math.max(high,live.size);
   this.addEventListener('ended',()=>live.delete(this),{once:true});
  };
  proto.stop=function(t=0){stopNode.call(this,t);if(!t)live.delete(this);};
  const bank=new SoundBank({...(mode==='original'?{}:samples),shot:pcm,coin:pcm,squash:pcm},24000);
  const mix=new BugMixer(bank);
  mix.enabled=mode==='on'||mode==='soak';
  bank.unlock(true);
  const bugs=Array.from({length:size},(_,id)=>({id,size:17+(id*13)%33}));
  const frames=[],work=[],checks=[];
  const sources=['bomb','shotgun','flamethrower','laser','tesla','drill','saw','acid','freeze','hammer','smg'];
  const begin=performance.now();
  let prev=begin,k=0,cycle=0,peak=0,loops=0,fade=0;
  do{
   await new Promise(requestAnimationFrame);
   const now=performance.now(),elapsed=now-begin;
   frames.push(now-prev);prev=now;
   const source=sources[Math.floor(k/12)%sources.length];
   if(k%12===0){bank.stopLoop('motor');bank.loop('motor','shot',.01);}
   bank.play('shot',.01);
   if(k%6===0)bank.play('coin',.01);
   if(mode==='original'){
    if(source==='smg'||source==='hammer')bank.play('squash',.01);
   }else{
    for(const b of bugs)mix.feedback(b,source==='bomb'||source==='shotgun'&&k%12===0?'death':'hit',source,.65);
    mix.frame(now);
   }
   work.push(performance.now()-now);
   peak=high;
   loops=Math.max(loops,bank.loops.size);
   if(mode!=='original')fade=Math.max(fade,bank.snapshot().fading);
   if(elapsed>=(cycle+1)*30000){
    bank.resetRound();bank.mute(true);bank.mute(false);bank.background();bank.foreground();
    checks.push([bank.snapshot().active,mix.snapshot().candidates,bank.cached,performance.memory.usedJSHeapSize]);
    cycle++;
   }
   k++;
  }while(prev-begin<(mode==='soak'?600000:10000));
  const q=a=>{a.sort((a,b)=>a-b);return [.5,.95,.99].map(x=>+a[Math.floor(a.length*x)].toFixed(3));};
  return {mode,size,ms:Math.round(prev-begin),fps:k*1000/(prev-begin),frames:q(frames),work:q(work),peak,loops,fade,
   heap:performance.memory.usedJSHeapSize,checks,state:bank.state,played:bank.played,bank:bank.snapshot?.(),mix:mix.snapshot()};
 },{mode,size,base});
 data.mainThreadPercent=100000*(await cpu()-before)/(Date.now()-start);
 console.log(JSON.stringify({browser:browser.version(),...data}));
 if(mode!=='original'){
  assert(data.peak<=12&&data.mix.peakCandidates<=8&&data.played>0);
  assert(data.checks.every(([n,m,c])=>!n&&!m&&c===data.checks[0][2]));
 }
 await page.close();
 }
 }
}finally{await browser.close();}
