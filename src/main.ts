import {Damage} from './damage';
import {renderer} from './render';
import {createBugMode} from './bugs';
const game=document.querySelector<HTMLElement>('#game')!,canvas=document.querySelector<HTMLCanvasElement>('#screen')!,status=document.querySelector<HTMLElement>('#status')!,sound=document.querySelector<HTMLButtonElement>('#sound')!;
const tools=document.querySelector<HTMLButtonElement>('#tools')!,nav=document.querySelector<HTMLElement>('nav')!;
function menu(open:boolean){nav.hidden=!open;tools.setAttribute('aria-expanded',String(open));}
tools.addEventListener('click',()=>menu(nav.hidden));
const d=new Damage();let audio:AudioContext|undefined,enabled=true,frame=0;
const pending=new Set<number>();
function play(n:number){
 if(!enabled)return;
 try{
  audio??=new AudioContext();void audio.resume().catch(()=>{});
  const ctx=audio,len=Math.floor(ctx.sampleRate*.27),buffer=ctx.createBuffer(1,len,ctx.sampleRate),out=buffer.getChannelData(0);
  let previous=0;
  for(let i=0;i<len;i++){
   const t=i/ctx.sampleRate,noise=Math.random()*2-1,high=noise-previous;previous=noise;
   const thump=Math.sin(2*Math.PI*(105*t-39*t*t))*Math.exp(-t*46)*.54;
   const snap=high*Math.exp(-t*93)*.34;
   const glass=(Math.sin(t*TAU*2430)+Math.sin(t*TAU*3641)*.6+high*.72)*Math.exp(-t*(n>=2?22:33))*.11;
   out[i]=Math.max(-1,Math.min(1,thump+snap+glass));
  }
  const s=ctx.createBufferSource();s.buffer=buffer;const g=ctx.createGain();g.gain.value=.55;s.connect(g).connect(ctx.destination);s.start();
 }catch{}
}
const TAU=Math.PI*2;
function update(){game.dataset.stage=String(d.stage);game.dataset.hits=String(d.hits);document.querySelector('#layer')!.textContent=['INTACT','GLASS CRACKED','GLASS SHATTERED','DISPLAY DAMAGED','INTERNAL EXPOSED'][d.stage];document.querySelector('#hits')!.textContent=d.hits+' HITS';}
function shake(t:number){
 const age=t-d.time;
 if(age<0||age>=.31||!d.hits){game.style.transform='';return;}
 const strength=1+Math.min(4,d.strength)*.12;
 const decay=Math.pow(1-age/.31,2.1);
 const dir=d.last[0]<.5?1:-1;
 const x=dir*strength*decay*(5*Math.cos(age*TAU*15)+2*Math.sin(age*TAU*25));
 const y=strength*decay*(8*Math.cos(age*TAU*12)-2*Math.sin(age*TAU*19));
 // Overscan avoids blank borders. Only the physical screen layers shake; airborne shards stay in viewport space.
 const scale=1+decay*.047;
 game.style.transform='translate('+x.toFixed(2)+'px,'+y.toFixed(2)+'px) scale('+scale.toFixed(4)+')';
}
try{
 const draw=renderer(canvas);
 const bugs=createBugMode(game,nav);
 bugs.button.addEventListener('click',()=>{bugs.setActive(true);menu(false);});
 bugs.hammer.addEventListener('click',()=>{bugs.setActive(false);menu(false);});
 const tick=(ms:number)=>{const t=ms/1000;draw(d,t);shake(t);if(t-Math.max(d.time,d.swingTime)<2.12||pending.size)frame=requestAnimationFrame(tick);else frame=0;};
 const render=()=>{if(!frame)frame=requestAnimationFrame(tick);};
 render();game.dataset.ready='true';
 canvas.addEventListener('pointerdown',e=>{
  e.preventDefault();if(!nav.hidden){menu(false);return;}
  const r=canvas.getBoundingClientRect(),x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));
  if(bugs.active){bugs.place(x*canvas.clientWidth,y*canvas.clientHeight);return;}
  d.swingAt=[x,y];d.swingTime=performance.now()/1000;
  // Resume audio during the trusted touch event; sound starts when the hammer makes contact.
  if(enabled){try{audio??=new AudioContext();void audio.resume().catch(()=>{});}catch{}}
  const timer=window.setTimeout(()=>{
   pending.delete(timer);
   if(bugs.strike(x*canvas.clientWidth,y*canvas.clientHeight)){
    navigator.vibrate?.(15);
    if(enabled&&audio)try{const ctx=audio,t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();o.type='triangle';o.frequency.setValueAtTime(155,t);o.frequency.exponentialRampToValueAtTime(45,t+.065);g.gain.setValueAtTime(.17,t);g.gain.exponentialRampToValueAtTime(.001,t+.09);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+.095);}catch{}
    render();return;
   }
   const n=d.strike(x,y,canvas.clientWidth,canvas.clientHeight,performance.now()/1000);
   play(n);navigator.vibrate?.(n>=3?38:23);update();render();
  },70);
  pending.add(timer);render();
 });
 document.querySelector('#repair')!.addEventListener('click',()=>{for(const timer of pending)clearTimeout(timer);pending.clear();d.reset();bugs.reset();game.style.transform='';update();render();menu(false);});
 sound.addEventListener('click',()=>{enabled=!enabled;sound.setAttribute('aria-pressed',String(enabled));});
 window.addEventListener('resize',render);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();game.dataset.ready='false';status.classList.remove('sr-only');status.textContent='Graphics interrupted. Reload to continue.';});
}catch(e){status.classList.remove('sr-only');status.textContent='WebGL 2 unavailable. Try another browser.';console.error(e);}
