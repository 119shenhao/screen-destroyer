import {editWallpaper} from './wallpaper-editor.ts';
import {editorLabels} from './wallpaper-labels.ts';
import {center,bake} from './wallpaper-crop.ts';
import {unpack,wallpaperAsset,decodeWallpaper,encodeWallpaper} from './wallpaper.ts';
import {bounded} from './save.ts';
import {installDomTouchGuard} from './dom-touch-guard.ts';
import {prepareDialog} from './webkit.ts';
import {loadSettings,updateSettings} from './settings-save.ts';
import {installFeedback} from "./feedback.ts";
import {economy} from './economy/start';
import {rewardScene,createCoinFeedback,coinSamples,coinCountSamples} from './economy/rewards';
import {mountPerformance} from './performance-panel';
import {materialProfiler as mp} from './material-profiler.ts';
import {resetGeometryStats,geometryStatsSnapshot} from './clip.ts';
import {FrameGuard} from './frame-guard.ts';
import {infestationConfig} from './infestation-config.ts';
import './fauna.ts';
import {gameClock,gameTime,portraitBlocked} from './game-clock.ts';
import {LAYER,type Layer} from './material-layers.ts';
import {backend,HapticEngine} from "./haptics/engine.ts";
import {feedback,type Contact,type Tool} from './haptics/profiles.ts';
// Native WebViews route user-activated, same-frame HTTPS links to the system.
const discordLink=document.querySelector<HTMLAnchorElement>('#discord')!;
if('jsbridge_ios' in window || 'jsbridge_android' in window)discordLink.target='_self';
const haptics=new HapticEngine(backend(window));
import {setupMonetization} from './monetization';
import defaults from './default-weapon.json';
import {initDockNeon} from './dock-neon';
import {initWeaponScroll} from './weapon-scroll';
import {Damage} from './damage';
import {HAMMER_CONTACT_MS} from './hammer-motion.ts';
import {createMaterialSurface,type MaterialPatch} from './material-surface';
import {BoardDebris} from './engine-native/board-debris.ts';
import {applySceneLayers} from './scene-layers';
import {initLocale,t,formatNumber,getLocale,type Key} from './i18n';
import {nativeScene} from './engine-native/scene.ts';
import {renderer} from './render';
import {createBugMode} from './bugs';
import {GameWorld} from './game-world.ts';
import {ThroughCoverage} from './through-coverage.ts';
import {squashSamples} from './squash-audio';
import {createSMG,shotSamples,SHOT_INTERVAL,smgImpactPoint} from './smg';
import {AudioRecovery} from './audio-recovery.ts';
import {SoundBank} from './sound-bank';
import {SMG_CASE_FILES,SMG_CASE_AUDIO} from './smg-case-audio.ts';
import {shotgunCue,shotgunSamples,SHOTGUN_CASE_FILES,SHOTGUN_CASE_AUDIO} from './shotgun-audio.ts';
import {laserSamples,LASER_CONTACT_SOUNDS} from './laser-audio';
import {LASER_PROFILES} from './laser-feedback';
import {bindMenuButtonCue,menuCue,menuSamples} from './menu-audio';
import {createDrill,drillShake} from './drill';
import {drillSamples} from './drill-audio';
import {growthSamples} from './growth-audio';
import {createSaw,sawShake} from './saw';
import {sawSamples} from './saw-audio';
import {createBomb,bombSamples} from './bomb';
import {createTesla,teslaSamples} from './tesla';
import {createExtras,EXTRA_MODES,type ExtraMode} from './extra-weapons';
const game=document.querySelector<HTMLElement>('#game')!,canvas=document.querySelector<HTMLCanvasElement>('#screen')!,status=document.querySelector<HTMLElement>('#status')!,sound=document.querySelector<HTMLButtonElement>('#sound')!;
installDomTouchGuard(document);
const tools=document.querySelector<HTMLButtonElement>('#tools')!,nav=document.querySelector<HTMLElement>('nav')!;
initDockNeon(document.querySelector<HTMLElement>('#tool-dock')!,tools,nav);
const settings=document.querySelector<HTMLButtonElement>('#settings')!,settingsPanel=document.querySelector<HTMLElement>('#settings-panel')!;
function showSettings(open:boolean){settingsPanel.hidden=!open;settings.setAttribute('aria-pressed',String(open));}
let cancelCoinFeedback=()=>{};
function menu(open:boolean){if(open)cancelCoinFeedback();nav.hidden=!open;tools.setAttribute('aria-expanded',String(open));if(!open)showSettings(false);}
tools.addEventListener('click',()=>menu(nav.hidden));
const completion=document.querySelector<HTMLElement>('#round-complete')!;
initDockNeon(completion,null,completion);
const killTotal=document.querySelector<HTMLElement>('#round-kills')!;
const roundThrough=document.querySelector<HTMLElement>('#round-through')!;
let completedFraction=0;
const showRoundThrough=()=>{roundThrough.textContent=new Intl.NumberFormat(getLocale(),{style:'percent',maximumFractionDigits:2}).format(Math.floor(completedFraction*10000)/10000);};
function showRoundCompletion(kills:number,fraction:number){
 killTotal.textContent=formatNumber(kills);
 completedFraction=fraction;showRoundThrough();completion.hidden=false;
}
const playAgain=document.querySelector<HTMLButtonElement>('#play-again')!;
const d=new Damage();let enabled=true,vibration=true,frame=0;
const dock=document.querySelector<HTMLElement>('#tool-dock')!,portraitDialog=document.querySelector<HTMLDialogElement>('#portrait-required')!;
const restartDialog=document.querySelector<HTMLDialogElement>('#restart-confirm')!;
prepareDialog(portraitDialog);prepareDialog(restartDialog);
let portraitWidth=game.clientWidth,portraitHeight=game.clientHeight;
const isLandscape=()=>portraitBlocked(window.innerWidth,window.innerHeight);
// Landscape cold start: initialize all game objects in portrait space.
if(isLandscape()){portraitWidth=window.innerHeight;portraitHeight=window.innerWidth;game.style.width=portraitWidth+'px';game.style.height=portraitHeight+'px';gameClock.pause();document.documentElement.dataset.portraitBlocked='true';dock.inert=true;game.inert=true;}
initLocale();
initWeaponScroll(nav);
function feel(tool:Tool,contact:Contact,generation=haptics.generation){
 if(vibration&&!gameClock.paused&&!isLandscape()&&!document.hidden)feedback(haptics,tool,contact,generation);
}
const pending=new Set<number>();
let materialStage:Layer=0,shotStage=0,shotHits=0,shotTime=-10,drillStage=0,drillHits=0,sawStage=0,sawHits=0,teslaStage=0,teslaHits=0,extraStage=0,extraHits=0;
const TAU=Math.PI*2;
const PCM_RATE=24000;
function hammerSamples(rate:number,n:number){
 const out=new Float32Array(Math.floor(rate*.27));let previous=0;
 for(let i=0;i<out.length;i++){
  const t=i/rate,noise=Math.random()*2-1,high=noise-previous;previous=noise;
  const thump=Math.sin(TAU*(105*t-39*t*t))*Math.exp(-t*46)*.54;
  const snap=high*Math.exp(-t*93)*.34;
  const glass=(Math.sin(t*TAU*2430)+Math.sin(t*TAU*3641)*.6+high*.72)*Math.exp(-t*(n>=2?22:33))*.11;
  out[i]=Math.max(-1,Math.min(1,thump+snap+glass));
 }return out;
}
// Synthesize once during loading, never on the firing hot path.
const variants=(count:number,make:()=>Float32Array)=>Array.from({length:count},make);
const audio=new SoundBank({
 'coin':[coinSamples(PCM_RATE)],
 'coin-count':[coinCountSamples(PCM_RATE)],
 'shot':variants(4,()=>shotSamples(PCM_RATE,Math.random,false)),
 'shot-glass':variants(4,()=>shotSamples(PCM_RATE,Math.random,true)),
 'shotgun-blast':variants(4,()=>shotgunSamples(PCM_RATE,Math.random,false)),
 'shotgun-glass':variants(4,()=>shotgunSamples(PCM_RATE,Math.random,true)),
 'squash':variants(4,()=>squashSamples(PCM_RATE)),
 'hammer':variants(3,()=>hammerSamples(PCM_RATE,1)),
 'hammer-glass':variants(3,()=>hammerSamples(PCM_RATE,2)),
 'ui-tap':variants(2,()=>menuSamples(PCM_RATE,'ui-tap')),
 'ui-hammer':variants(2,()=>menuSamples(PCM_RATE,'ui-hammer')),
 'ui-smg':variants(2,()=>menuSamples(PCM_RATE,'ui-smg')),
 'ui-bugs':variants(2,()=>menuSamples(PCM_RATE,'ui-bugs')),
 'ui-new':variants(2,()=>menuSamples(PCM_RATE,'ui-new')),
 'ui-purchase-coins':[menuSamples(PCM_RATE,'ui-purchase-coins')],
 'ui-purchase-rubies':[menuSamples(PCM_RATE,'ui-purchase-rubies')],
 'ui-drill':variants(2,()=>menuSamples(PCM_RATE,'ui-drill')),
 'drill-motor':variants(1,()=>drillSamples(PCM_RATE,'drill-motor')),
 'drill-glass':variants(1,()=>drillSamples(PCM_RATE,'drill-glass')),
 'drill-board':variants(1,()=>drillSamples(PCM_RATE,'drill-board')),
 'growth-strain':variants(5,()=>growthSamples(PCM_RATE,'growth-strain')),
 'growth-crack':variants(5,()=>growthSamples(PCM_RATE,'growth-crack')),
 'growth-break':variants(5,()=>growthSamples(PCM_RATE,'growth-break')),
 'drill-bug':variants(1,()=>drillSamples(PCM_RATE,'drill-bug')),
 'drill-shards':variants(3,()=>drillSamples(PCM_RATE,'drill-shards')),
 'drill-fire':variants(1,()=>drillSamples(PCM_RATE,'drill-fire')),
 'ui-saw':variants(2,()=>menuSamples(PCM_RATE,'ui-saw')),
 'ui-bomb':variants(2,()=>menuSamples(PCM_RATE,'ui-bomb')),
 'bomb-blast':variants(3,()=>bombSamples(PCM_RATE)),
 'ui-tesla':variants(2,()=>menuSamples(PCM_RATE,'ui-tesla')),
 'tesla-arc':variants(1,()=>teslaSamples(PCM_RATE)),
 'saw-motor':variants(1,()=>sawSamples(PCM_RATE,'saw-motor')),
 'saw-glass':variants(1,()=>sawSamples(PCM_RATE,'saw-glass')),
 'saw-display':variants(1,()=>sawSamples(PCM_RATE,'saw-display')),
 'saw-board':variants(1,()=>sawSamples(PCM_RATE,'saw-board')),
 'laser-beam':variants(1,()=>laserSamples(PCM_RATE,'laser-beam')),
 'laser-glass':variants(1,()=>laserSamples(PCM_RATE,'laser-glass')),
 'laser-lcd':variants(1,()=>laserSamples(PCM_RATE,'laser-lcd')),
 'laser-backlight':variants(1,()=>laserSamples(PCM_RATE,'laser-backlight')),
 'laser-board':variants(1,()=>laserSamples(PCM_RATE,'laser-board')),
 'laser-void':variants(1,()=>laserSamples(PCM_RATE,'laser-void'))
},PCM_RATE,state=>{game.dataset.audioState=state;},{'smg-case':SMG_CASE_FILES.map(path=>new URL(path,document.baseURI).href),'shotgun-case':SHOTGUN_CASE_FILES.map(path=>new URL(path,document.baseURI).href)});
// Fetch the independent compressed assets while loading; decode once per audio context.
if(import.meta.env.DEV)Object.assign(window,{bugAudioStats:()=>audio.snapshot()});
void audio.preloadAssets();
game.dataset.audioState='locked';
function play(n:number){audio.play(n>=2?'hammer-glass':'hammer',.55);}
let nativeInactive=false,interrupted=false,waitForTap=false,iosAd=false;
const canResumeAudio=()=>enabled&&!document.hidden&&!gameClock.paused&&!isLandscape()&&
 !nativeInactive&&!interrupted&&!waitForTap&&!iosAd;
const recoveryAudio=new AudioRecovery(audio,canResumeAudio,status=>{
 game.dataset.audioRecovery=status;
 if(status==='advancing')flushRewardCue();
});
let rewardCueTimer=0,rewardCueDeadline=0,rewardCuePending=false;
function flushRewardCue(){
 clearTimeout(rewardCueTimer);rewardCueTimer=0;
 if(!rewardCuePending)return;
 if(!enabled){rewardCuePending=false;rewardCueDeadline=0;return;}
 if(!canResumeAudio()||audio.state==='background'){rewardCueDeadline=0;return;}
 if(!rewardCueDeadline)rewardCueDeadline=performance.now()+3000;
 if(audio.state==='running'&&!recoveryAudio.checking&&game.dataset.audioRecovery!=='awaiting-gesture'){
  rewardCuePending=false;rewardCueDeadline=0;audio.play('coin',.48);return;
 }
 if(performance.now()>=rewardCueDeadline){rewardCuePending=false;rewardCueDeadline=0;return;}
 rewardCueTimer=window.setTimeout(flushRewardCue,100);
}
function suspendAudio(){
 clearTimeout(rewardCueTimer);rewardCueTimer=0;rewardCueDeadline=0;
 recoveryAudio.background();
}
function restoreAudio(){
 if(!canResumeAudio())return;
 recoveryAudio.foreground();flushRewardCue();
}
function resumeAudio(force=false){
 // iOS does not guarantee a matching interruption-ended notification.
 if(!document.hidden&&!nativeInactive&&!iosAd){waitForTap=false;interrupted=false;}
 if(!canResumeAudio())return;
 recoveryAudio.gesture(force);if(rewardCuePending)flushRewardCue();
}
window.addEventListener('sd-audio',event=>{
 switch((event as CustomEvent<string>).detail){
  case 'inactive':nativeInactive=true;suspendAudio();return;
  case 'active':nativeInactive=false;break;
  case 'interrupted':interrupted=true;suspendAudio();return;
  case 'manual':interrupted=false;waitForTap=true;suspendAudio();return;
  case 'resumed':interrupted=false;break;
  case 'reset':interrupted=false;suspendAudio();break;
  case 'route':break;
  default:return;
 }
 restoreAudio();
});
for(const event of ['pointerup','touchend','click'] as const)document.addEventListener(event,()=>resumeAudio(true),{capture:true,passive:true});
window.addEventListener('focus',restoreAudio);
window.addEventListener('pageshow',restoreAudio);
window.addEventListener('pagehide',suspendAudio);
function playMenuCue(id:string,openingRestart=false){
 if(!enabled||document.hidden||isLandscape()||(gameClock.paused&&!openingRestart))return;
 const kind=menuCue(id);audio.unlock(true);audio.play(kind,kind==='ui-new'?.48:.45);
 game.dataset.menuCue=kind;game.dataset.menuPlayed=String(audio.played);game.dataset.audioCached=String(audio.cached);
}
// Bubble after individual handlers so the SOUND toggle honors its new state.
document.querySelector('#tool-dock')!.addEventListener('click',e=>{
 const control=e.target instanceof Element?e.target.closest('button, a.dock-link'):null;
 if(control&&!control.matches(':disabled')&&control.id!=='repair')playMenuCue(control.id);
});
bindMenuButtonCue(completion,playMenuCue);
const coinFeedback=createCoinFeedback(()=>{menu(true);playMenuCue('tools');},
 ()=>nav.hidden&&!gameClock.paused&&!document.hidden&&!isLandscape(),formatNumber,
 (kind,group)=>{if(enabled&&!document.hidden&&!gameClock.paused&&!isLandscape())audio.play(kind,.48,group);},
 group=>audio.stopTagged(group));
cancelCoinFeedback=coinFeedback.cancel;
function update(){const hits=d.hits+shotHits+drillHits+sawHits+teslaHits+extraHits,stage=materialStage||(hits?LAYER.GLASS:LAYER.INTACT);game.dataset.stage=String(stage);game.dataset.hits=String(hits);document.querySelector('#layer')!.textContent=t((['intact','cracked','damaged','backlight','board','through'] as const)[stage]);document.querySelector('#hits')!.textContent=formatNumber(hits)+' '+t('hits');}
update();document.addEventListener('game-language-change',update);
function setStatus(key:Key){status.dataset.i18n=key;status.textContent=t(key);}
function shake(t:number){
 const age=t-d.time;
 if(age<0||age>=.31||!d.hits){const a=t-shotTime;if(a>=0&&a<.075){const k=1-a/.075;game.style.transform='translate('+Math.sin(a*TAU*39)*k*1.1+'px,'+Math.cos(a*TAU*43)*k*1.3+'px) scale(1.006)';}else game.style.transform='';return;}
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
 const wallpaper=wallpaperAsset();
 let loadingDesktop=true,writingPhoto=false;
 let customPhoto:HTMLCanvasElement|undefined;
 let showDesktopIcons=true,iconsChanged=false,soundChanged=false,vibrationChanged=false;
 const draw=renderer(canvas,()=>customPhoto,()=>showDesktopIcons);game.dataset.background='default';game.dataset.desktopIcons=String(showDesktopIcons);
 const world=new GameWorld();
 const {round}=world;
 let photoRequest=0;
 const caseAudioGroup={};
 const bugs=createBugMode(game,nav,world,rewardScene(economy,coinFeedback.reward)),gun=createSMG(game,nav,()=>{if(canResumeAudio()&&audio.state==='running')audio.play('smg-case',SMG_CASE_AUDIO.gainMin+Math.random()*(SMG_CASE_AUDIO.gainMax-SMG_CASE_AUDIO.gainMin),caseAudioGroup);}),drill=createDrill(game,nav),saw=createSaw(game,nav),bomb=createBomb(game,nav),tesla=createTesla(game,nav),extra=createExtras(game,nav,()=>{if(canResumeAudio()&&audio.state==='running')audio.play('shotgun-case',SHOTGUN_CASE_AUDIO.gainMin+Math.random()*(SHOTGUN_CASE_AUDIO.gainMax-SHOTGUN_CASE_AUDIO.gainMin),caseAudioGroup);});
 const surface=createMaterialSurface(game,d,drill.state,saw.state,extra.state);
 surface.field.dose.engine=bugs.engine;
 applySceneLayers(game);const host=nativeScene(canvas);host.hideSources();host.setMaterial(surface.field);
 let coverage=new ThroughCoverage(surface.field);
 host.fullyOpen=(x,y,X,Y)=>coverage.fullyOpen(x,y,X,Y);
 const materialAt=(x:number,y:number)=>surface.at(x,y);
 const pcb=new BoardDebris(host,game);pcb.reset();const logicalH=()=>game.clientHeight/Math.max(1,game.clientWidth)*390;let nextDrillChip=0,nextSawChip=0;
 const materialContact=(x:number,y:number,tool:'hammer'|'smg'|'shotgun'|'drill'|'saw'|'bomb',t:number,layer:number)=>{if(layer>=LAYER.LCD&&layer<=LAYER.BOARD)pcb.emit(x*390,y*logicalH(),t,tool,undefined,1,layer as 2|3|4);};
 extra.state.materialAt=(x,y)=>surface.atLogical(x,y);
 extra.state.materialFootprint=(x,y,half)=>coverage.fullyOpen(x-half,y-half,x+half,y+half)?LAYER.VOID:surface.field.remainingFootprint(x,y,half);
 extra.state.puncture=surface.puncture;
 const fuses=new WeakMap<object,number>();
 let blastAction:object|undefined;
 bugs.engine.onMaterial=({source,x,y})=>{
  if(!gameClock.paused&&surface.atLogical(x,y)<5)
   world.assist.contact(source,x,y,source==='shotgun'?extra.state.shotgunVolley:source==='bomb'?blastAction:undefined);
 };
 let volley:Contact={before:5},extraBug=0;
 extra.state.pelletImpact=(x,y)=>{const r=surface.hit(x/390,y/logicalH(),'shotgun');volley.before=Math.min(volley.before,r.before);if(r.before<5&&r.after===5)volley.after=5;materialContact(x/390,y/logicalH(),'shotgun',gameTime(),r.before);return r;};
 let nextSawBug=0,sawOnBug=false,nextBurnContact=0;
 let nextDrillBug=0,drillOnBug=false,glassPlayed=0;
 game.dataset.drillGlassPlayed='0';game.dataset.drillFireAudio='false';
 let held:number|undefined,aimX=.5,aimY=.35,nextShot=0;
 function stopFire(event?:Event){
  if(event?.type==='pointerup')haptics.stop('motor');else haptics.stopAll();
  extra.stop();audio.stopLoop('extra-weapon');audio.stopLoop('laser-contact');game.dataset.laserAudio='false';drill.stop();saw.stop();tesla.stop();bugs.releaseElectric();audio.stopLoop('tesla-arc');game.dataset.teslaAudio='false';render();audio.stopLoop('drill-contact');audio.stopLoop('saw-contact');if(held!==undefined){const id=held;held=undefined;if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);}}
 function updateRound(t:number){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const event=world.settle(t,{
   width:w,height:h,coverage,population:bugs.population,pendingBroodLanding:bugs.pendingBroodLanding,
   open(x,y,radius){surface.guarantee(x,y,radius);coverage.sync(logicalH());},
   admit:bugs.admit,
   burstBrood:bugs.burstBrood,
   emerge:(...args)=>bugs.emerge(...args),
  });
  // Observe a death-created first hole at its settlement time.
  world.assist.observe(t,coverage);
  const {kills,broodEvents}=world;
  const fraction=coverage.fraction;
  bugs.button.disabled=!world.manualAllowed;
  if(!world.manualAllowed&&bugs.active)select('hammer');
  if(event?.type==='completed'){
   showRoundCompletion(kills,fraction);
  }
  game.dataset.round=round.state;
  game.dataset.through=String(fraction);
  game.dataset.outlets=String(coverage.count);
  game.dataset.kills=String(kills);
  game.dataset.population=JSON.stringify({...bugs.population,created:bugs.created,kills});
  game.dataset.births=String(round.born);
  game.dataset.birthsPending=String(round.pending);
  game.dataset.waves=String(round.waveCount);
  bugs.broodReport(broodEvents,round.broodBorn,round.broodPending);
 }
 function select(mode:'hammer'|'bugs'|'smg'|'drill'|'saw'|'bomb'|'tesla'|ExtraMode,initial=false){
  if(!initial&&(gameClock.paused||isLandscape()||(mode==='bugs'&&!world.manualAllowed)))return;
  if(!initial){stopFire();for(const timer of pending)clearTimeout(timer);pending.clear();d.swingTime=d.swingContactTime=-10;}
  bugs.setActive(mode==='bugs');gun.setActive(mode==='smg');drill.setActive(mode==='drill');saw.setActive(mode==='saw');bomb.setActive(mode==='bomb');tesla.setActive(mode==='tesla');extra.setActive(EXTRA_MODES.includes(mode as ExtraMode)?mode as ExtraMode:undefined);if(mode!=='drill')audio.stopLoop('drill-motor');if(mode!=='saw')audio.stopLoop('saw-motor');
  bugs.hammer.setAttribute('aria-pressed',String(mode==='hammer'));
  game.dataset.mode=mode;if(!initial){menu(mode==='bugs');render();}
 }
 const monetization=setupMonetization(id=>select(id as Parameters<typeof select>[0]),stopFire,playMenuCue,()=>{
  if(!enabled)return;
  rewardCuePending=true;rewardCueDeadline=0;flushRewardCue();
 },active=>{
  const ios=!!(window as Window & {jsbridge_ios?:unknown}).jsbridge_ios;
  iosAd=ios&&active;
  if(active){suspendAudio();return;}
  if(ios||document.hasFocus())window.setTimeout(restoreAudio,120);
 },__SD_DEVELOPER_BUILD__?()=>{
  if(gameClock.paused||isLandscape()||!completion.hidden)return;
  stopFire();menu(false);gameClock.pause(performance.now(),'round-preview');
  for(const timer of pending)clearTimeout(timer);pending.clear();d.swingTime=d.swingContactTime=-10;
  if(frame){cancelAnimationFrame(frame);frame=0;}
  showRoundCompletion(world.kills,coverage.fraction);
 }:undefined);
 bugs.button.addEventListener('click',()=>{if(!world.manualAllowed)return;if(bugs.active){bugs.placeRandom();return;}monetization.choose('bugs');});
 bugs.hammer.addEventListener('click',()=>monetization.choose('hammer'));
 gun.button.addEventListener('click',()=>monetization.choose('smg'));
 drill.button.addEventListener('click',()=>monetization.choose('drill'));
 saw.button.addEventListener('click',()=>monetization.choose('saw'));
 bomb.button.addEventListener('click',()=>monetization.choose('bomb'));
 tesla.button.addEventListener('click',()=>monetization.choose('tesla'));
 for(const b of extra.buttons)b.addEventListener('click',()=>monetization.choose(b.id));
 tools.addEventListener('click',stopFire);
 function coords(e:PointerEvent){if(saw.active){return [Math.max(0,Math.min(1,(e.clientX-game.offsetLeft-canvas.offsetLeft)/Math.max(1,canvas.clientWidth))),Math.max(0,Math.min(1,(e.clientY-game.offsetTop-canvas.offsetTop)/Math.max(1,canvas.clientHeight)))] as const;}const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))] as const;}
 function shoot(t:number){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const [x,y]=smgImpactPoint(aimX,aimY,w,h);
  const hit=bugs.attack({source:'smg',x:x*w,y:y*h}).blocked;shotTime=t;
  surface.sync();let glass=false;let shot:Contact={before:0,bug:bugs.impactStrength||.5};
  if(!hit){const contact=surface.hit(x,y,'smg');shot=contact;glass=contact.glass;if(contact.before!==LAYER.VOID)extra.gunImpactSmoke(x,y,'smg');materialContact(x,y,'smg',t,contact.before);const mark=gun.state.impact(x,y,w,h,glass,contact.after);if(glass)surface.puncture(mark);shotStage=gun.state.stage;shotHits=gun.state.shots;materialStage=surface.field.deepest;update();}
  gun.fire(x,y,w,h,t,glass);
  audio.play(glass?'shot-glass':'shot',.42);if(hit)audio.play('squash',.40+.43*bugs.impactStrength*.65);game.dataset.audioPlayed=String(audio.played);game.dataset.audioCached=String(audio.cached);
  feel('smg',shot);
 }
 function extraHit(kind:ExtraMode,x:number,y:number,radius:number,amount:number){
  if(kind==='shotgun'){if(bugs.attack({source:'shotgun',x,y}).affected)volley.bug=Math.max(volley.bug??0,bugs.impactStrength||.5);return;}

  if(bugs.attack({source:kind,x,y,radius,amount}).affected)extraBug=bugs.impactStrength||.5;
 }
 function extraStatus(){if(extraHits!==extra.state.hits||extraStage!==extra.state.stage){extraHits=extra.state.hits;extraStage=extra.state.stage;materialStage=surface.field.deepest;update();}}
 let baseRevision=-1,baseCoverage=-1,baseWidth=0,baseHeight=0,baseDpr=0,baseAnimated=false,baseMode='';
 const toolPaintKeys=new Map<string,string>(),toolWasAnimated=new Map<string,boolean>();
 function drawTool(key:string,revision:number,active:boolean,animated:boolean,t:number,paint:(t:number)=>void){const signature=[revision,active,game.clientWidth,game.clientHeight,devicePixelRatio].join(':');if(animated||toolWasAnimated.get(key)||toolPaintKeys.get(key)!==signature){paint(t);toolPaintKeys.set(key,signature);}toolWasAnimated.set(key,animated);}
 const monitor=__SD_DEVELOPER_BUILD__
  ?mountPerformance(settingsPanel,canvas,host.gl):undefined;
 if(__SD_DEVELOPER_BUILD__){
  canvas.dataset.coverageExperiment='remaining';
  canvas.dataset.clipEngine='bounded-hybrid';
 }
 const timing={logic:0,draw:0};
 let inputMs=0,materialMs=0,holeMs=0,growthMs=0;
 if(monitor){
  // Time the actual shared entry points, including immediate pointer contacts.
  const sync=surface.sync,hit=surface.hit;
  surface.sync=()=>{if(!monitor.enabled)return sync();const a=performance.now();sync();materialMs+=performance.now()-a;};
  surface.hit=(...args)=>{if(!monitor.enabled)return hit(...args);const a=performance.now();const r=hit(...args);materialMs+=performance.now()-a;return r;};
 }
 const guard=new FrameGuard();
 let recovery:HTMLButtonElement|undefined;
 function showRecovery(){
  status.classList.remove('sr-only');setStatus('graphicsError');
  if(recovery)return;
  recovery=document.createElement('button');recovery.textContent='↻';
  recovery.setAttribute('aria-label',t('graphicsError'));
  recovery.style.cssText='position:fixed;z-index:1002;top:46%;left:42%;width:16%;height:60px;border-radius:12px;color:white;background:#223570;font-size:32px';
  recovery.onclick=()=>location.reload();
  document.body.append(recovery);
 }
 const tick=()=>guard.run(step,recoverFrame);
 function recoverFrame(retry:boolean,error:unknown){
  monitor?.fail(error);
  console.error('Game frame interrupted',error);
  game.dataset.frameErrors=String(guard.failures);
  game.dataset.frameError=guard.last;
  // stopFire calls render. Keep its wake-up suppressed until cleanup finishes.
  try{if(!frame)frame=-1;stopFire();}finally{
   frame=0;
   if(retry)render();
   else showRecovery();
  }
 }
 const step=()=>{
  syncPortrait();if(gameClock.paused){frame=0;return;}
  audio.frame(performance.now());
  const measure=import.meta.env.DEV||monitor?.enabled;
  const start=measure?performance.now():0;
  const acidProfile=import.meta.env.DEV&&mp.enabled&&(extra.active==='acid'||extra.state.pools.length>0);
  const inputMaterial=materialMs;
  const ms=world.clock.now(),t=ms/1000;
  bomb.step(t,(x,y,charge)=>{const victims=bugs.attack({source:'bomb',x:x*canvas.clientWidth,y:y*canvas.clientHeight});surface.sync();const glass=materialAt(x,y)<2||[0,Math.PI/2,Math.PI,Math.PI*1.5].some(a=>surface.atLogical(x*390+Math.cos(a)*30,y*canvas.clientHeight/Math.max(1,canvas.clientWidth)*390+Math.sin(a)*30)<2);blastAction=charge;const blast=surface.blast(x,y);blastAction=undefined;if(blast.before===LAYER.LCD||blast.before===LAYER.BACKLIGHT)materialContact(x,y,'bomb',t,blast.before);if(blast.boardContacts.length){const n=blast.boardContacts.length;for(const q of blast.boardContacts)pcb.emit(q.x,q.y,t,'bomb',undefined,n===1?1:Math.min(1,1.6/n));}game.dataset.bombBoardContacts=String(blast.boardContacts.length);d.strike(x,y,canvas.clientWidth,canvas.clientHeight,t,true,0,glass);if(!document.hidden){audio.play('bomb-blast',.85);feel('bomb',{...blast,bug:victims.affected?bugs.impactStrength||.5:0},fuses.get(charge)??-1);}update();});
  if(acidProfile)mp.run('acid-sync',()=>surface.sync(),undefined,true);else surface.sync();
  if(tesla.active&&tesla.state.held){if(tesla.step(t,(x,y)=>{const arc=bugs.attack({source:'tesla',x,y});const contact=surface.hit(x/Math.max(1,canvas.clientWidth),y/Math.max(1,canvas.clientHeight),'tesla');feel('tesla',{...contact,bug:arc.affected?bugs.impactStrength||.5:0}); })){teslaStage=Math.max(tesla.state.stage,surface.progress.stage);teslaHits=tesla.state.scars.size;update();}if(!document.hidden)audio.loop('tesla-arc','tesla-arc',.54);}
  game.dataset.teslaAudio=String(audio.isLooping('tesla-arc'));
  const motor=drill.held?'drill':saw.held?'saw':extra.state.held?extra.active:undefined;
  const before=motor?materialAt(aimX,aimY):0;
  const contacts=extra.state.hits;
  if(extra.active||extra.animating){extraBug=0;if(acidProfile)mp.run('acid-step',()=>extra.step(t,extraHit),()=> 'pools '+extra.state.pools.length,true);else extra.step(t,extraHit);extraStatus();}
  if(extra.state.held&&!document.hidden&&extra.active&&extra.active!=='shotgun'){
   if(extra.active==='laser'){
    const layer=extra.state.laserLayer;audio.loop('extra-weapon','laser-beam',.27);
    audio.loop('laser-contact',LASER_CONTACT_SOUNDS[layer],LASER_PROFILES[layer].contactGain);
   }else{audio.stopLoop('laser-contact');const kind=extra.active==='flamethrower'?'drill-fire':extra.active==='freeze'?'drill-glass':'saw-display';
    audio.loop('extra-weapon',kind,.36,extra.active==='freeze'?1.22:1);}
  }else{audio.stopLoop('extra-weapon');audio.stopLoop('laser-contact');}
  game.dataset.laserAudio=String(audio.isLooping('laser-contact'));
  if(held!==undefined&&gun.active&&t>=nextShot){shoot(t);nextShot=Math.max(nextShot+SHOT_INTERVAL,t+.025);}
  if(drill.active||drill.animating){
   drill.step(t,(x,y)=>{if(t>=nextDrillBug){nextDrillBug=t+.13;drillOnBug=bugs.attack({source:'drill',x,y}).blocked;}return drillOnBug;},(x,y)=>{const exposed=surface.at(x,y);if(t>=nextDrillChip&&exposed>=LAYER.LCD&&exposed<=LAYER.BOARD){nextDrillChip=t+.10;materialContact(x,y,'drill',t,exposed);}return surface.at(x,y,'drill');});
   if(drillHits!==drill.state.holes.length||drillStage!==drill.state.stage){drillHits=drill.state.holes.length;drillStage=drill.state.stage;update();}
   if(drill.spin>.01&&!document.hidden){audio.loop('drill-motor','drill-motor',.36*drill.spin,.45+.55*drill.spin);}else audio.stopLoop('drill-motor');
   if(drill.held&&drill.material>0&&!document.hidden)audio.loop('drill-contact',drill.material===5?'drill-bug':drill.material===4?'drill-board':'drill-glass',.31,.9+.1*drill.spin);else audio.stopLoop('drill-contact');
   if(drill.glassBurst&&audio.state==='running'&&!document.hidden){const before=audio.played;audio.play('drill-shards',.82);glassPlayed+=audio.played-before;game.dataset.drillGlassPlayed=String(glassPlayed);}
  }
  if(saw.active||saw.animating){
   saw.step(t,(x,y)=>{if(t>=nextSawBug){nextSawBug=t+.10;sawOnBug=bugs.attack({source:'saw',x,y}).blocked;}return sawOnBug;},(x,y)=>{const exposed=surface.at(x,y);if(t>=nextSawChip&&exposed>=LAYER.LCD&&exposed<=LAYER.BOARD){nextSawChip=t+.10;materialContact(x,y,'saw',t,exposed);}return surface.at(x,y,'saw');});
   if(sawHits!==saw.state.count||sawStage!==saw.state.stage){sawHits=saw.state.count;sawStage=saw.state.stage;update();}
   if(saw.spin>.01&&!document.hidden)audio.loop('saw-motor','saw-motor',.48*saw.spin,(.48+.52*saw.spin)*(saw.burnCarry?.76:saw.material>=3&&saw.held?.84:1));else audio.stopLoop('saw-motor');
   if(saw.held&&saw.material>0&&!document.hidden)audio.loop('saw-contact',saw.material===5?'drill-bug':saw.material>=3?'saw-board':saw.material===2?'saw-display':'saw-glass',saw.burnCarry?.42:.36);else audio.stopLoop('saw-contact');
   if(saw.glassBurst&&audio.state==='running'&&!document.hidden)audio.play('drill-shards',.76);
  }
  if(t>=nextBurnContact){nextBurnContact=t+.10;const scale=game.clientWidth/390;
   const fires=[...drill.burnSources(t),...saw.burnSources(t),...extra.jetBurnSources(),...extra.state.fireSources(t,scale).map(f=>({x:f.x,y:f.y,radius:19*scale,strength:f.fade??1}))];
   if(fires.length)bugs.attack({source:'fire',sources:fires,amount:.085});
  }
  game.dataset.sawMotorAudio=String(audio.isLooping('saw-motor'));
  // SMG damage has its own cached overlay; don't redraw the static WebGL desktop for every bullet/frame.
  if(acidProfile)mp.run('acid-sync',()=>surface.sync(),undefined,true);else surface.sync();
  const holeStart=measure?performance.now():0;
  if(acidProfile)mp.run('acid-coverage',()=>coverage.sync(logicalH()),undefined,true);else coverage.sync(logicalH());
  if(measure)holeMs=performance.now()-holeStart;
  if(motor&&held!==undefined){
   const mechanical=motor==='drill'?drill:motor==='saw'?saw:undefined;
   const bug=mechanical?(mechanical.material===5?bugs.impactStrength||.5:0):extraBug;
   if(mechanical||contacts!==extra.state.hits)feel(motor,{before,after:materialAt(aimX,aimY),bug,spin:mechanical?.spin});
  }
  world.assist.settle(t,coverage,world.random,(x,y,r)=>{
   surface.guarantee(x/390,y/logicalH(),r);coverage.sync(logicalH());
  });
  if(acidProfile)mp.run('acid-bugs',()=>bugs.advance(ms,coverage),undefined,true);else bugs.advance(ms,coverage);
  const growthStart=measure?performance.now():0;
  world.growth.tick(t,coverage,canvas.clientWidth/390,world.random,{
   admit:bugs.admit,
   strain(b){if(!document.hidden)audio.play('growth-strain',infestationConfig.growth.strainGain,b);},
   cancel(b){audio.stopTagged(b);},
   chip(x,y,angle,final,b){
    const c=infestationConfig.growth;
    pcb.emit(x,y,t,"drill",angle,c.debris);
    if(!document.hidden)audio.play(final?'growth-break':'growth-crack',final?c.finalGain:c.gain,b);
   },
  });
  if(measure)growthMs=performance.now()-growthStart;
  updateRound(t);
  if(measure)timing.logic=performance.now()-start;
  const hammerAnimated=t-Math.max(d.time,d.swingTime)<2.12,w=canvas.clientWidth,h=canvas.clientHeight,ratio=devicePixelRatio||1;
  if(hammerAnimated||baseAnimated||(baseCoverage!==coverage.revision&&Number(canvas.dataset.deferredLcd)>0)||baseRevision!==d.revision||baseWidth!==w||baseHeight!==h||baseDpr!==ratio||baseMode!==game.dataset.mode){draw(d,t);baseRevision=d.revision;baseWidth=w;baseHeight=h;baseDpr=ratio;baseMode=game.dataset.mode??'';}
  baseCoverage=coverage.revision;baseAnimated=hammerAnimated;
  game.dataset.sawShake='false';
  const blastShake=bomb.shake(t);
  if(blastShake>0){game.style.transform='translate('+Math.sin(t*TAU*19)*blastShake*10+'px,'+Math.cos(t*TAU*23)*blastShake*13+'px) scale('+(1+blastShake*.07)+')';game.dataset.drillShake='false';}
  else if(saw.active&&saw.held&&saw.spin>.01){const j=sawShake(t,saw.spin,saw.material);game.style.transform='translate('+j.x.toFixed(2)+'px,'+j.y.toFixed(2)+'px) scale('+j.scale.toFixed(4)+')';game.dataset.sawShake='true';game.dataset.drillShake='false';}
  else if(drill.active&&drill.held&&drill.spin>.01){
   const j=drillShake(t,drill.spin,drill.material);
   game.style.transform='translate('+j.x.toFixed(2)+'px,'+j.y.toFixed(2)+'px) scale('+j.scale.toFixed(4)+')';
   game.dataset.drillShake='true';
  }else{game.dataset.drillShake='false';shake(t);}
  drawTool('smg',gun.state.revision,gun.active,gun.animating,t,gun.draw);drawTool('drill',drill.state.revision,drill.active,drill.animating,t,drill.draw);drawTool('saw',saw.state.revision,saw.active,saw.animating,t,saw.draw);drawTool('bomb',bomb.state.count,bomb.active,bomb.animating,t,bomb.draw);drawTool('tesla',tesla.state.revision,tesla.active,tesla.state.held,t,tesla.draw);if(acidProfile){mp.run('acid-extra-draw',()=>extra.draw(t),undefined,true);mp.run('acid-surface-draw',()=>surface.draw(),undefined,true);}else{extra.draw(t);surface.draw();}const stage=surface.field.deepest;if(stage!==materialStage){materialStage=stage;update();}
  host.setRevision('fracture-overlay',d.revision,d.count>0);host.setRevision('internal-board',d.revision,d.count>0);host.setRevision('display-faults',d.faults.revision,d.faults.lines.length>0);host.setRevision('shot-damage',gun.state.revision,gun.state.holes.length>0);host.setRevision('drill-damage',drill.state.revision,drill.state.holes.length>0);host.setRevision('saw-damage',saw.state.revision,saw.state.count>0||saw.state.lines.length>0);host.setRevision('tesla-damage',tesla.state.revision,tesla.state.scars.size>0);host.setRevision('shotgun-damage',extra.state.pelletHoles.length,extra.state.pelletHoles.length>0);pcb.draw(t);
  monitor?.beginDraw(bomb.state.blasts.length,start);
  try{if(acidProfile)mp.run('acid-present',()=>host.present(),undefined,true);else host.present();}
  finally{monitor?.endDraw();}
  if(measure){
   timing.draw=performance.now()-start-timing.logic;
   monitor?.record(start,timing.logic,materialMs,holeMs,growthMs,timing.draw,inputMs,coverage.count,inputMaterial,bomb.state.blasts.length);
   inputMs=materialMs=0;
  }
  if(drill.fireVolume>0&&!document.hidden)audio.loop('drill-fire','drill-fire',drill.fireVolume);else audio.stopLoop('drill-fire');
  if(saw.fireVolume>0&&!document.hidden)audio.loop('saw-fire','drill-fire',saw.fireVolume);else audio.stopLoop('saw-fire');
  game.dataset.sawFireAudio=String(audio.isLooping('saw-fire'));
  game.dataset.drillFireAudio=String(audio.isLooping('drill-fire'));
  if(t-Math.max(d.time,d.swingTime,shotTime)<2.12||pending.size||held!==undefined||gun.animating||drill.animating||saw.animating||bomb.animating||extra.animating||bugs.animating||round.active||pcb.animating)frame=requestAnimationFrame(tick);else {frame=0;monitor?.idle();}
 };
 const render=()=>{if(!loadingDesktop&&!frame&&!recovery&&!gameClock.paused&&!isLandscape())frame=requestAnimationFrame(tick);};bugs.setWake(render);
 document.addEventListener('game-language-change',()=>{baseRevision=-1;killTotal.textContent=formatNumber(world.kills);showRoundThrough();render();});
 // Cold start selects the free SMG without closing the initially open dock.
 select(defaults.defaultWeapon==='hammer'?'hammer':'smg',true);

 // WebKit can start its native magnifier even when pointerdown is canceled.
 // Keep Pointer Events as the sole gameplay input; Touch Events only cancel native gestures.
 const cancelCanvasGesture=(e:Event)=>{if(e.cancelable)e.preventDefault();};
 for(const name of ['touchstart','touchmove'] as const)canvas.addEventListener(name,cancelCanvasGesture,{passive:false});
 for(const name of ['contextmenu','selectstart','dblclick','gesturestart','gesturechange'])canvas.addEventListener(name,cancelCanvasGesture);
 canvas.addEventListener('pointerdown',e=>{
  const inputStart=monitor?.enabled?performance.now():0;
  try{
  e.preventDefault();
  syncPortrait();if(gameClock.paused)return;
  const [x,y]=coords(e);surface.sync();
  if(bugs.active&&world.manualAllowed){bugs.place(x*canvas.clientWidth,y*canvas.clientHeight);playMenuCue('bugs');return;}
  if(!nav.hidden){menu(false);return;}
  if(extra.active){if(held!==undefined)return;resumeAudio();held=e.pointerId;canvas.setPointerCapture(e.pointerId);aimX=x;aimY=y;volley={before:5};const previousPellets=extra.state.pelletHoles.length;if(extra.active==='shotgun')mp.run('shotgun',()=>extra.start(x,y,gameTime(),extraHit),()=> 'patches '+surface.field.count,true);else extra.start(x,y,gameTime(),extraHit);if(extra.active==='shotgun'){const cue=shotgunCue(extra.state.pelletHoles.length>previousPellets);audio.play(cue,.85);game.dataset.shotgunCue=cue;shotTime=gameTime();feel('shotgun',volley);}extraStatus();render();return;}
  if(bomb.active){resumeAudio();if(bomb.place(x,y,gameTime())){fuses.set(bomb.state.charges[bomb.state.charges.length-1]!,haptics.generation);playMenuCue('bomb');render();}return;}
  if(tesla.active){if(held!==undefined)return;resumeAudio();held=e.pointerId;canvas.setPointerCapture(e.pointerId);tesla.start(x,y,gameTime());render();return;}
  if(saw.active){if(held!==undefined)return;resumeAudio();held=e.pointerId;canvas.setPointerCapture(e.pointerId);nextSawBug=0;sawOnBug=false;aimX=x;aimY=y;saw.start(x,y,gameTime());render();return;}
  if(drill.active){if(held!==undefined)return;resumeAudio();held=e.pointerId;canvas.setPointerCapture(e.pointerId);nextDrillBug=0;drillOnBug=false;aimX=x;aimY=y;drill.start(x,y,gameTime());render();return;}
  if(gun.active){
   if(held!==undefined)return;
   resumeAudio();held=e.pointerId;canvas.setPointerCapture(e.pointerId);aimX=x;aimY=y;gun.aim(x,y);
   const t=gameTime();shoot(t);nextShot=t+SHOT_INTERVAL;render();return;
  }
  const token=haptics.generation;d.swingAt=[x,y];const swingStart=d.swingTime=gameTime();d.swingContactTime=-10;
  // Restore the original contact-only hammer sound, unlocked by the tap.
  resumeAudio();
  const timer=window.setTimeout(world.guard(()=>{
   pending.delete(timer);
   syncPortrait();if(gameClock.paused)return;
   const now=gameTime();if(d.swingTime===swingStart)d.swingContactTime=now;
   const ice=!!extra.shatter(x,y);if(ice){audio.play('drill-shards',.8);extraStatus();}
   if(bugs.attack({source:'hammer',x:x*canvas.clientWidth,y:y*canvas.clientHeight}).blocked){
    feel('hammer',{before:0,bug:bugs.impactStrength||.5,ice},token);
    audio.play('squash',.40+.43*bugs.impactStrength);
    render();return;
   }
   surface.sync();const depth=materialAt(x,y);
   if(depth===LAYER.VOID){audio.play('hammer',.4);feel('hammer',{before:depth,ice},token);render();return;}
   materialContact(x,y,'hammer',now,depth);const n=d.strike(x,y,canvas.clientWidth,canvas.clientHeight,now,false,depth,depth<2);
   if(depth<2)play(n);else audio.play('hammer',.48);surface.sync();feel('hammer',{before:depth,after:materialAt(x,y),ice},token);update();render();
  }),HAMMER_CONTACT_MS);
  pending.add(timer);render();
  }catch(error){
   if(frame)cancelAnimationFrame(frame);
   recoverFrame(true,error);
  }finally{if(inputStart)inputMs+=performance.now()-inputStart;}
 });
 canvas.addEventListener('pointermove',e=>{if(gameClock.paused||isLandscape()||held!==e.pointerId)return;[aimX,aimY]=coords(e);if(extra.active)extra.aim(aimX,aimY);else if(tesla.active)tesla.aim(aimX,aimY);else if(saw.active)saw.aim(aimX,aimY);else if(drill.active)drill.aim(aimX,aimY);else gun.aim(aimX,aimY);});
 for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)canvas.addEventListener(name,e=>{if(e.pointerId===held)stopFire(e);else if(name==='pointercancel'&&held===undefined)haptics.stopAll();});
 window.addEventListener("pagehide",stopFire);window.addEventListener("pagehide",()=>audio.stopTagged());window.addEventListener("sd-haptics-interrupt",stopFire);window.addEventListener("blur",stopFire);document.addEventListener('visibilitychange',()=>{if(document.hidden){
 gameClock.pause(performance.now(),'background');suspendAudio();if(restartDialog.open)audio.mute(true);if(frame){cancelAnimationFrame(frame);frame=0;}
 for(const timer of pending)clearTimeout(timer);pending.clear();d.swingTime=d.swingContactTime=-10;
 stopFire();audio.stopLoop('drill-motor');audio.stopLoop('drill-fire');audio.stopLoop('saw-motor');audio.stopLoop('saw-fire');game.dataset.drillFireAudio='false';game.dataset.sawFireAudio='false';game.dataset.sawMotorAudio='false';}else{gameClock.resume(performance.now(),'background');audio.mute(!enabled||gameClock.paused);restoreAudio();render();}});
 function resetRound(){audio.resetRound();coinFeedback.cancel();recovery?.remove();recovery=undefined;guard.reset();status.classList.add('sr-only');audio.stopTagged();toolPaintKeys.clear();toolWasAnimated.clear();stopFire();nextBurnContact=0;for(const timer of pending)clearTimeout(timer);pending.clear();d.reset();materialStage=0;surface.progress.reset();surface.resetGuarantee();
 coverage=new ThroughCoverage(surface.field);world.reset();monitor?.resetSamples();if(__SD_DEVELOPER_BUILD__)resetGeometryStats();photoRequest++;
 if(import.meta.env.DEV)surface.field.replace('test-fixture',[]);
 completion.hidden=true;gameClock.resume(performance.now(),'round-preview');bugs.button.disabled=false;
 pcb.reset();nextDrillChip=nextSawChip=0;game.dataset.bombBoardContacts='0';bugs.reset();gun.reset();drill.reset();saw.reset();bomb.reset();tesla.reset();extra.reset();audio.stopLoop('drill-motor');audio.stopLoop('drill-fire');audio.stopLoop('saw-motor');audio.stopLoop('saw-fire');game.dataset.drillFireAudio='false';game.dataset.sawFireAudio='false';game.dataset.sawMotorAudio='false';drillStage=drillHits=shotStage=shotHits=sawStage=sawHits=teslaStage=teslaHits=extraStage=extraHits=0;shotTime=-10;game.style.transform='';update();render();menu(false);}
 void installFeedback(()=>{
  gameClock.pause(performance.now(),'feedback');stopFire();coinFeedback.cancel();menu(false);
  if(frame){cancelAnimationFrame(frame);frame=0;}
  audio.mute(true);audio.mute(!enabled);
 },()=>{
  gameClock.resume(performance.now(),'feedback');audio.mute(!enabled||gameClock.paused);restoreAudio();render();
 },()=>!isLandscape()&&nav.hidden&&held===undefined&&!pending.size&&completion.hidden&&!recovery,
 ()=>playMenuCue('support',true),()=>{
  // The reward receipt is a paused UI: allow the same coin-arrival cue
  // used for earned ads and bug rewards, without resuming gameplay audio.
  if(enabled&&!document.hidden&&!isLandscape()){audio.unlock(true);audio.play('coin',.48);}
 }).catch(()=>{});
 function requestRestart(){
  if(restartDialog.open||gameClock.paused||document.hidden||isLandscape())return;
  gameClock.pause(performance.now(),'restart');coinFeedback.cancel();
  document.documentElement.dataset.restartPending='true';
  if(frame){cancelAnimationFrame(frame);frame=0;}
  for(const timer of pending)clearTimeout(timer);pending.clear();d.swingTime=d.swingContactTime=-10;
  stopFire();audio.mute(true);photoRequest++;
  // Cut all gameplay voices first, then allow the explicit UI cue while the simulation stays frozen.
  audio.mute(!enabled);
  game.dataset.drillFireAudio=game.dataset.sawFireAudio=game.dataset.sawMotorAudio='false';
  restartDialog.showModal();document.dispatchEvent(new Event('game-restart-change'));
  playMenuCue('repair',true);
 }
 function finishRestart(confirmed:boolean){
  if(!restartDialog.open||isLandscape()||document.hidden)return;
  if(confirmed)resetRound();
  restartDialog.close();document.documentElement.dataset.restartPending='false';
  gameClock.resume(performance.now(),'restart');audio.mute(!enabled||gameClock.paused);restoreAudio();
  playMenuCue(confirmed?'restart-accept':'restart-cancel');
  document.dispatchEvent(new Event('game-restart-change'));render();
 }
 document.querySelector('#repair')!.addEventListener('click',requestRestart);
 document.querySelector('#restart-cancel')!.addEventListener('click',()=>finishRestart(false));
 document.querySelector('#restart-accept')!.addEventListener('click',()=>finishRestart(true));
 restartDialog.addEventListener('cancel',e=>{e.preventDefault();finishRestart(false);});
 playAgain.addEventListener('click',resetRound);
 settings.addEventListener('click',()=>{stopFire();showSettings(settingsPanel.hidden);});
 document.querySelector('#settings-close')!.addEventListener('click',()=>showSettings(false));
 const vibrationButton=document.querySelector<HTMLButtonElement>('#vibration')!;
 vibrationButton.addEventListener('click',()=>{vibration=!vibration;vibrationChanged=true;updateSettings({vibration});haptics.setEnabled(vibration);vibrationButton.setAttribute('aria-pressed',String(vibration));vibrationButton.textContent=t('vibration')+' · '+t(vibration?'on':'off');});
 const wallpaperDialog=document.querySelector<HTMLDialogElement>('#wallpaper-dialog')!;
 prepareDialog(wallpaperDialog);
 const adjust=document.createElement('button');
 adjust.id='wallpaper-adjust';adjust.type='button';adjust.hidden=true;
 wallpaperDialog.querySelector('.wallpaper-picker')!.after(adjust);
 adjust.onclick=()=>void changePhoto(undefined,true);
 const warning=document.createElement('p');
 warning.setAttribute('role','alert');warning.hidden=true;wallpaperDialog.append(warning);
 const wallpaperIcons=document.querySelector<HTMLInputElement>('#wallpaper-icons')!;
 const photoInput=document.querySelector<HTMLInputElement>('#photo-file')!,photoStatus=document.querySelector<HTMLElement>('#photo-status')!;
 wallpaperIcons.checked=showDesktopIcons;
 bindMenuButtonCue(wallpaperDialog,playMenuCue);
 document.querySelector('#photo')!.addEventListener('click',()=>{
  if(gameClock.paused||isLandscape()||wallpaperDialog.open)return;
  stopFire();showSettings(false);photoStatus.hidden=true;warning.hidden=true;
  adjust.hidden=!customPhoto;adjust.textContent=editorLabels()[0];wallpaperDialog.showModal();
 });
 document.querySelector('#wallpaper-close')!.addEventListener('click',()=>wallpaperDialog.close());
 document.querySelector('#default-screen')!.addEventListener('click',()=>void changePhoto());
 document.querySelector('#wallpaper-choose')!.addEventListener('click',()=>{
  photoStatus.hidden=true;photoInput.click();
 });
 photoInput.addEventListener('click',()=>{photoStatus.hidden=true;});
 const desktopSettings=loadSettings().then(s=>{
  if(!s)return;
  if(!iconsChanged&&showDesktopIcons!==s.icons){
   wallpaperIcons.checked=showDesktopIcons=s.icons;game.dataset.desktopIcons=String(s.icons);
   baseRevision=-1;render();
  }
  if(!soundChanged&&!s.sound){
   enabled=false;audio.mute(true);sound.setAttribute('aria-pressed','false');sound.textContent=t('sound')+' · '+t('off');
  }
  if(!vibrationChanged&&!s.vibration){
   vibration=false;haptics.setEnabled(false);vibrationButton.setAttribute('aria-pressed','false');
   vibrationButton.textContent=t('vibration')+' · '+t('off');
  }
 });
 const restorePhoto=wallpaper.read().then(async raw=>{
  if(!raw)return;
  const {src,crop}=unpack(raw),image=await decodeWallpaper(src);
  return bake(image,crop,game.clientWidth,game.clientHeight);
 });
 void bounded(Promise.all([desktopSettings,restorePhoto.catch(()=>undefined)]),3500)
  .then(([,photo])=>{
   if(photo){customPhoto=photo;game.dataset.background='photo';baseRevision=-1;}
  }).catch(()=>{/* Storage unavailable: start with the default desktop. */})
  .finally(()=>{
   loadingDesktop=false;
   if(!recovery){render();game.dataset.ready='true';}
  });
 wallpaperIcons.addEventListener('change',()=>{
  showDesktopIcons=wallpaperIcons.checked;game.dataset.desktopIcons=String(showDesktopIcons);
  iconsChanged=true;updateSettings({icons:showDesktopIcons});
  baseRevision=-1;playMenuCue('wallpaper-icons');render();
 });
 photoInput.addEventListener('change',()=>{
  const file=photoInput.files?.[0];photoInput.value='';
  if(file)void changePhoto(file);
 });
 async function changePhoto(file?:File,editing=false){
  if(loadingDesktop||writingPhoto)return;
  const request=++photoRequest;
  writingPhoto=true;photoInput.disabled=true;photoStatus.hidden=true;warning.hidden=true;
  let url:string|undefined,paused=false,applied=false;
  try{
   if(!file&&!editing){
    await wallpaper.replace(null);
    customPhoto=undefined;game.dataset.background='default';applied=true;
    return;
   }
   const raw=editing?await wallpaper.read():null;
   const previous=raw?unpack(raw):undefined;
   const image=await decodeWallpaper(file?(url=URL.createObjectURL(file)):previous!.src);
   if(request!==photoRequest||gameClock.paused||isLandscape()||!wallpaperDialog.open)return;
   stopFire();gameClock.pause(performance.now(),'wallpaper');paused=true;audio.mute(true);
   if(frame){cancelAnimationFrame(frame);frame=0;}
   await editWallpaper(image,previous?.crop??center(),showDesktopIcons,async(crop,icons)=>{
    const src=previous?.src??await encodeWallpaper(image);
    if(isLandscape()||request!==photoRequest)throw Error('Interrupted');
    const texture=bake(image,crop,game.clientWidth,game.clientHeight);
    await wallpaper.replace(JSON.stringify({version:2,src,crop}));
    customPhoto=texture;game.dataset.background='photo';applied=true;
    if(icons!==showDesktopIcons){
     wallpaperIcons.checked=showDesktopIcons=icons;iconsChanged=true;
     game.dataset.desktopIcons=String(icons);updateSettings({icons});
    }
   });
  }catch{
   warning.textContent=t('photoError');warning.hidden=false;
  }finally{
   if(url)URL.revokeObjectURL(url);
   photoInput.disabled=false;writingPhoto=false;
   if(paused){
    gameClock.resume(performance.now(),'wallpaper');
    audio.mute(!enabled||gameClock.paused);restoreAudio();render();
   }
   if(applied){
    baseRevision=-1;
    if(wallpaperDialog.open)wallpaperDialog.close();
    if(!gameClock.paused&&!isLandscape())resetRound();
   }
  }
 }
 sound.addEventListener('click',()=>{enabled=!enabled;soundChanged=true;updateSettings({sound:enabled});audio.mute(!enabled);if(!enabled){recoveryAudio.cancel();game.dataset.teslaAudio='false';game.dataset.drillFireAudio='false';game.dataset.sawFireAudio='false';game.dataset.sawMotorAudio='false';}sound.setAttribute('aria-pressed',String(enabled));sound.textContent=t('sound')+' · '+t(enabled?'on':'off');if(enabled)restoreAudio();else {rewardCuePending=false;flushRewardCue();}});
 function syncPortrait(){
  if(isLandscape()){
   if(wallpaperDialog.open)wallpaperDialog.close();
   if(!portraitDialog.open){
    gameClock.pause();
    // End held gestures; discard only hammer swings that have not yet hit.
    for(const timer of pending)clearTimeout(timer);pending.clear();d.swingTime=d.swingContactTime=-10;
    if(frame){cancelAnimationFrame(frame);frame=0;}
    stopFire();audio.mute(true);photoRequest++;
   }
   game.style.width=portraitWidth+'px';game.style.height=portraitHeight+'px';
   game.inert=true;dock.inert=true;
   document.documentElement.dataset.portraitBlocked='true';
   if(!portraitDialog.open){portraitDialog.showModal();document.dispatchEvent(new Event('game-orientation-change'));}
   return;
  }
  const wasPaused=portraitDialog.open;
  game.style.width='';game.style.height='';
  portraitWidth=game.clientWidth;portraitHeight=game.clientHeight;
  if(wasPaused){
   gameClock.resume();audio.mute(!enabled||gameClock.paused);restoreAudio();
   if(portraitDialog.open)portraitDialog.close();
   game.inert=false;dock.inert=false;
   document.documentElement.dataset.portraitBlocked='false';
   document.dispatchEvent(new Event('game-orientation-change'));
   render();
  }
 }
 portraitDialog.addEventListener('cancel',e=>e.preventDefault());
 window.addEventListener('resize',()=>{syncPortrait();render();});
 syncPortrait();
 if(document.hidden)suspendAudio();else restoreAudio();
 // Deterministic geometry and load fixtures for the real-game browser tests.
 // No fixture hooks are included in the production build.
 if(import.meta.env.DEV&&new URLSearchParams(location.search).has('infestation-test')){
  Object.assign(window,{infestationTest:{
   size:()=>({w:canvas.clientWidth,h:canvas.clientHeight,H:logicalH()}),
   time:gameTime,timing,clipEngine:geometryStatsSnapshot,
   acidState:()=>({pools:extra.state.pools.length,falling:extra.state.pools.filter(p=>p.y>(p.oy??p.y)+2).length,cells:extra.state.cells.size,patches:surface.field.count,holes:coverage.count,held:extra.state.held,alive:bugs.testScene?.bugs.filter(b=>!b.dead).length??0}),
   materialField:()=>surface.field,
   layers:(x:number,y:number)=>surface.field.layers(x,y),
   material:(x:number,y:number)=>surface.atLogical(x,y),
   setMaterial(patches:MaterialPatch[]){surface.field.replace('test-fixture',patches);render();},
   getScene:()=>bugs.testScene,
   coverage:()=>coverage,
   growth:world.growth,
   placeBomb(x:number,y:number){bomb.place(x/canvas.clientWidth,y/canvas.clientHeight,gameTime());render();},
  }});
 }
 canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();stopFire();game.dataset.ready='false';
  if(frame)cancelAnimationFrame(frame);frame=0;
  monitor?.fail('WebGL context lost');showRecovery();
 });
}catch(e){status.classList.remove('sr-only');setStatus('webglError');console.error(e);}
