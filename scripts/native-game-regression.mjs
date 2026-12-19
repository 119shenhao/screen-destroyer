import {verifyCommerce} from './coin-browser.mjs';
import {verifyHaptics} from './haptic-browser.mjs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.SCREEN_DESTROYER_PLAYWRIGHT??process.env.RUNNER_TEMP+'/native-engine-test/node_modules/playwright');
const url='http://127.0.0.1:4173/';
let ready=false;for(let i=0;i<60;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}assert(ready,'Preview server unavailable');
const browser=await chromium.launch({executablePath:process.env.SCREEN_DESTROYER_CHROMIUM,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const report={environment:'Chromium SwiftShader real-game correctness and frame pacing; not mobile GPU timing',rows:[],errors:[]};
await fs.mkdir('native-game-results',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,locale:'en-US'});
 await page.addInitScript(()=>{
  window.__pulses=[];
  window.addEventListener('pointerdown',e=>window.__pointer=e.pointerId,true);
  window.sdHaptics={capabilities:()=>JSON.stringify({v:1,available:true}),send:s=>window.__pulses.push(JSON.parse(s))};
 });
 await page.addInitScript(()=>{const old=HTMLCanvasElement.prototype.getContext;window.__nativeContexts=new Set();window.__scene2D=new Set();HTMLCanvasElement.prototype.getContext=function(...args){const c=old.apply(this,args);if(args[0]==='webgl2'&&c)window.__nativeContexts.add(c);if(args[0]==='2d'&&c&&this.id)window.__scene2D.add(this.id);return c;};});
 page.on('pageerror',e=>{report.errors.push(e.message);console.error('NATIVE_PAGE_ERROR',e.stack??e.message);});
 page.on('console',m=>{if(m.type()==='error')console.error(m.text());});
 await page.goto(url,{waitUntil:'networkidle'});await page.waitForSelector('#game[data-ready="true"]');await page.waitForSelector('#extra-damage[data-renderer="native-webgl2-damage"]',{state:'attached',timeout:15000});assert.deepEqual(report.errors,[]);
 // Fail on shared texture allocation/upload errors before a weapon is used.
 report.startupGL=await page.evaluate(()=>{const gl=document.querySelector('#screen').getContext('webgl2');return gl?gl.getError():null;});
 assert.equal(report.startupGL,0,'WebGL2 initialization must leave no texture upload or other GL errors');
 console.log('NATIVE_STARTUP_GL',report.startupGL);
 const waitHammerHidden=()=>page.waitForFunction(()=>{const g=document.querySelector('#game'),d=document.querySelector('#impact-overlay').dataset,s=document.querySelector('#screen').dataset;return g.dataset.mode==='hammer'&&d.phase==='hidden'&&d.trailInstances==='0'&&!(s.nativeModelGroups??'').split(',').some(v=>v.startsWith('hammer:'));},{},{timeout:5000});
 assert.deepEqual(await page.locator('.weapon-row button').evaluateAll(bs=>bs.map(b=>b.id)),['smg','hammer','bomb','saw','flamethrower','drill','tesla','laser','freeze','acid','shotgun']);
 const defaultWeapon=JSON.parse(await fs.readFile(new URL('../src/default-weapon.json',import.meta.url),'utf8')).defaultWeapon;
 assert.equal(await page.locator('#game').getAttribute('data-mode'),defaultWeapon);
 assert.equal(await page.locator('.weapon-row button[aria-pressed=true]').count(),1);
 assert.equal(await page.locator('.weapon-row button[aria-pressed=true]').getAttribute('id'),defaultWeapon);
 if(defaultWeapon==='smg')await page.waitForFunction(()=>document.querySelector('#smg-overlay').dataset.active==='true'&&Number((document.querySelector('#screen').dataset.nativeModelGroups??'').split(',').find(s=>s.startsWith('smg:'))?.split(':')[1]??0)>0);
 assert.equal(await page.locator('#developer-panel').count(),0,'official bundle has no developer panel');
 // Official assets must continue to use real native bridge semantics, never preview ownership.
 for(const platform of ['ios','android']){
  const shell=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await shell.addInitScript(platform=>{
   window.__billingCalls=[];
   window['jsbridge_'+platform]={
    isAllWeaponsOwned:()=>{window.__billingCalls.push('owned');return false;},
    isBillingReady:()=>false,prepareRewardedAd:()=>window.__billingCalls.push('prepare')
   };
  },platform);
  await shell.goto(url);await shell.waitForSelector('#game[data-ready=true]');
  assert.equal(await shell.locator('#developer-panel').count(),0);
  assert.equal(await shell.locator('.weapon-row button[data-locked=true]').count(),9);
  assert((await shell.evaluate(()=>window.__billingCalls)).includes('owned'));
  await shell.close();
 }
 assert(await page.locator('#tool-menu').isVisible(),'Initial dock stays open');
 report.dockIcons=await page.evaluate(async()=>{
  const buttons=[...document.querySelectorAll('#tool-menu .weapon-row button,#tool-menu .utility-row button')];
  return await Promise.all(buttons.map(async b=>{const img=b.querySelector('.dock-icon img');if(!img)throw Error('Missing menu icon: '+b.id);await img.decode();return {id:b.id,src:img.currentSrc,width:img.naturalWidth,height:img.naturalHeight};}));
 });
 assert(report.dockIcons.length>=15);assert.equal(new Set(report.dockIcons.map(x=>x.src)).size,report.dockIcons.length);
 for(const icon of report.dockIcons){assert.equal(icon.width,256,icon.id);assert.equal(icon.height,256,icon.id);}
 console.log('DOCK_ICONS_DECODED',report.dockIcons.length);

 const choose=async id=>{if(!(await page.locator('#tool-menu').isVisible()))await page.locator('#tools').click();await page.locator('#'+id).click();if(id==='repair')await page.locator('#restart-accept').click();};
 // Verify cancellation at the real gameplay surface, not at the dock or document.
 await choose('hammer');await waitHammerHidden();assert.equal(await page.locator('#hammer').getAttribute('aria-pressed'),'true');
 report.touchGestures=await page.evaluate(()=>{
  const canvas=document.querySelector('#screen'),menu=document.querySelector('#tools');
  const canceled=(target,type)=>!target.dispatchEvent(new Event(type,{bubbles:true,cancelable:true}));
  const types=['touchstart','touchmove','contextmenu','selectstart','dblclick','gesturestart','gesturechange'];
  const label=document.querySelector('#smg span'),select=document.querySelector('#language-select');
  return {canvas:types.map(type=>canceled(canvas,type)),dockTouch:canceled(menu,'touchstart'),dockSelection:canceled(label,'selectstart'),dockMenu:canceled(label,'contextmenu'),nativeSelect:canceled(select,'selectstart'),dockUserSelect:getComputedStyle(label).userSelect,touchAction:getComputedStyle(canvas).touchAction};
 });
 assert.deepEqual(report.touchGestures.canvas,[true,true,true,true,true,true,true]);
 assert.equal(report.touchGestures.dockTouch,false);
 assert.equal(report.touchGestures.dockSelection,true);assert.equal(report.touchGestures.dockMenu,true);assert.equal(report.touchGestures.nativeSelect,false);assert.equal(report.touchGestures.dockUserSelect,'none');
 assert.equal(report.touchGestures.touchAction,'none');
 await page.evaluate(()=>{
  const canvas=document.querySelector('#screen');window.__gesturePointers=[];
  for(const type of ['pointerdown','pointerup','pointercancel'])canvas.addEventListener(type,e=>{if(e.pointerType==='touch')window.__gesturePointers.push(type);});
 });
 await page.touchscreen.tap(195,160);await page.touchscreen.tap(195,160);
 assert.deepEqual(await page.evaluate(()=>window.__gesturePointers),['pointerdown','pointerup','pointerdown','pointerup']);
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:160}]});
 try{
  await page.waitForTimeout(700);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:210,y:175}]});
 }finally{
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.detach();
 }
 assert.deepEqual(await page.evaluate(()=>window.__gesturePointers.slice(4)),['pointerdown','pointerup']);
 if(!await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
 // Two real DOM taps must both activate the same stable menu button, but the
 // second touchstart must cancel native magnification before its click.
 await page.locator('#settings').click();
 await page.evaluate(()=>{
  window.__dockTapEvents=[];
  document.addEventListener('touchstart',e=>{if(e.target.closest?.('#sound'))window.__dockTapEvents.push(e.defaultPrevented);},{passive:true});
 });
 const soundBefore=await page.locator('#sound').getAttribute('aria-pressed');
 const soundBox=await page.locator('#sound').boundingBox();
 assert.ok(soundBox);
 const sx=soundBox.x+soundBox.width/2,sy=soundBox.y+soundBox.height/2;
 await page.touchscreen.tap(sx,sy);
 assert.notEqual(await page.locator('#sound').getAttribute('aria-pressed'),soundBefore);
 await page.touchscreen.tap(sx,sy);
 assert.equal(await page.locator('#sound').getAttribute('aria-pressed'),soundBefore);
 assert.deepEqual(await page.evaluate(()=>window.__dockTapEvents),[false,true]);
 await page.locator('#settings-close').click();
 await page.waitForFunction(()=>document.querySelector('#game').dataset.audioState==='running');
 const menuPlayed=()=>page.locator('#game').evaluate(g=>Number(g.dataset.menuPlayed??0));
 const expectCue=async(id,kind)=>{const before=await menuPlayed();await page.locator('#'+id).click();assert.equal(await page.locator('#game').getAttribute('data-menu-cue'),kind);assert.ok(await menuPlayed()>before,id+' cue must actually start');};
 await expectCue('repair','ui-new');await page.waitForSelector('#restart-confirm[open]');
 const snapshot=()=>page.locator('#game').evaluate(g=>[g.dataset.hits,g.dataset.kills,g.dataset.births,g.dataset.outlets]);
 const frozen=await snapshot();await page.waitForTimeout(450);assert.deepEqual(await snapshot(),frozen);
 await expectCue('restart-cancel','ui-tap');assert.equal(await page.locator('#restart-confirm').evaluate(d=>d.open),false);assert.deepEqual(await snapshot(),frozen);
 await expectCue('repair','ui-new');await expectCue('restart-accept','ui-new');await page.waitForFunction(()=>document.querySelector('#game').dataset.hits==='0');
 console.log('GAME_TOUCH_GESTURES',JSON.stringify(report.touchGestures));
 // Exercise the actual picker-to-texture path for both source orientations.
 const openWallpaper=async()=>{
  if(!await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
  await page.locator('#photo').click();await page.waitForSelector('#wallpaper-dialog[open]');
 };
 for(const [width,height] of [[120,40],[1200,600],[600,1200]]){
  await openWallpaper();
  await page.locator('#photo-file').setInputFiles({name:'local-test.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><rect width="100%" height="100%" fill="#ff5533"/></svg>')});
  await page.waitForSelector('#wallpaper-editor[open]');
  const done=page.locator('#crop-done');
  if(width===120){
   assert(await done.isDisabled());await page.locator('#crop-cancel').click();
   assert.equal(await page.locator('#game').getAttribute('data-background'),'default');
   await page.locator('#wallpaper-close').click();continue;
  }
  if(width===1200){
   const session=await page.context().newCDPSession(page);
   const touch=(type,...xs)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:xs.map((x,id)=>({x,y:390,id}))});
   await touch('touchStart',145,245);await touch('touchMove',95,295);await touch('touchEnd');
   await page.waitForSelector('output[data-quality=soft]');
   await page.mouse.move(190,400);await page.mouse.wheel(0,-800);
   await page.waitForSelector('output[data-quality=low]');assert(await done.isDisabled());
   await page.locator('#crop-reset').click();
   await touch('touchStart',190);await touch('touchMove',270);await touch('touchEnd');
   await session.detach();
  }
  const position=await page.locator('.crop-stage canvas').first().evaluate(el=>el.style.transform);
  await done.click();
  await page.waitForSelector('#game[data-background=photo]');
  if(width===1200){
   await page.reload({waitUntil:'networkidle'});await page.waitForSelector('#game[data-ready=true][data-background=photo]');
  }
  await openWallpaper();await page.locator('#wallpaper-adjust').click();
  await page.waitForSelector('#crop-done');
  assert.equal(await page.locator('.crop-stage canvas').first().evaluate(el=>el.style.transform),position);
  await page.locator('#crop-cancel').click();await page.locator('#wallpaper-close').click();
  await page.waitForFunction(()=>document.querySelector('#game').dataset.background==='photo');
  await choose('repair');assert.equal(await page.locator('#game').getAttribute('data-background'),'photo');
  if(!await page.locator('#tool-menu').isVisible())await page.locator('#tools').click();
  await page.locator('#photo').click();await page.waitForSelector('#wallpaper-dialog[open]');
  const icons=page.locator('#wallpaper-icons');assert.equal(await icons.isChecked(),true);
  const beforeIcons=await page.locator('#screen').getAttribute('data-lcd-draws');
  await icons.uncheck();await page.waitForFunction(()=>document.querySelector('#game').dataset.desktopIcons==='false');
  await page.waitForFunction(before=>document.querySelector('#screen').dataset.lcdDraws!==before,beforeIcons);
  assert.equal(await page.locator('#game').getAttribute('data-background'),'photo');
  await icons.check();await page.locator('#default-screen').click();
  await page.waitForFunction(()=>document.querySelector('#game').dataset.background==='default');
 }
 console.log('PHOTO_IMPORT_AND_RESET_OK');
 if(process.argv.includes('--smoke')){
  report.validation='light';
  await choose('smg');await page.touchscreen.tap(195,320);
  await page.waitForFunction(()=>Number(document.querySelector('#smg-overlay').dataset.shots)>0);
  await choose('repair');await page.waitForFunction(()=>document.querySelector('#smg-overlay').dataset.shots==='0');
  await page.locator('#tools').click();
  await page.locator('#shotgun').scrollIntoViewIfNeeded();
  assert(await page.locator('#shotgun').isVisible());
  assert.equal(await page.evaluate(()=>document.querySelector('#screen').getContext('webgl2').getError()),0);
  assert.deepEqual(report.errors,[]);console.log('PRODUCTION_SMOKE_OK');
 }else{
 for(const id of ['acid','flamethrower','freeze']){
  await choose('repair');await choose('hammer');
  for(let i=0;i<5;i++){await page.touchscreen.tap(195,340);await page.waitForTimeout(330);}
  await choose(id);
  await page.evaluate(()=>{window.__nativeFrames=[];window.__nativeWork=[];window.__nativeSampling=true;let last=0;const f=t=>{if(!window.__nativeSampling)return;if(last){window.__nativeFrames.push(t-last);const s=document.querySelector('#screen').dataset,fl=document.querySelector('#extra-flames').dataset;window.__nativeWork.push([Number(s.nativeStaticUpload)||0,Number(s.nativeStaticPixels)||0,Number(fl.fireShadePixels)||0]);}last=t;requestAnimationFrame(f);};requestAnimationFrame(f);});
  await page.mouse.move(150,315);await page.mouse.down();
  try{
   for(let i=0;i<10;i++){await page.mouse.move(150+i%4*24,315+Math.floor(i/4)*34);await page.waitForTimeout(350);}
   await page.waitForFunction(id=>document.querySelector('#extra-flames').dataset.nativeJet===id,id,{timeout:20000});
   if(id==='flamethrower')await page.waitForFunction(()=>Number(document.querySelector('#extra-flames').dataset.gpuBlobs)>0,{},{timeout:20000});
   await page.evaluate(()=>{window.__nativeSampling=false;});
   await page.screenshot({path:'native-game-results/'+id+'.png',timeout:60000});
  }finally{await page.mouse.up();}
  await page.waitForTimeout(1000);
  const row=await page.evaluate(id=>{
   window.__nativeSampling=false;const a=window.__nativeFrames.sort((a,b)=>a-b),d=document.querySelector('#extra-damage'),f=document.querySelector('#extra-flames');
   const work=window.__nativeWork,mean=i=>Math.round(work.reduce((n,v)=>n+v[i],0)/Math.max(1,work.length));return {weapon:id,meanStaticUpload:mean(0),meanStaticPixels:mean(1),meanFireShadePixels:mean(2),frames:a.length,p95:a[Math.floor((a.length-1)*.95)],cells:Number(d.dataset.cells),atlas:Number(d.dataset.nativeAtlas),draws:Number(d.dataset.nativeDraws),uploads:Number(d.dataset.nativeUploadBytes),renderer:d.dataset.renderer,fireRenderer:f.dataset.renderer,damageGL:document.querySelector('#screen').getContext('webgl2')?.getError(),fireGL:0,contexts:window.__nativeContexts.size,staticBuilds:Number(document.querySelector('#screen').dataset.nativeStaticBuilds),ready:document.querySelector('#game').dataset.ready};
  },id);
  report.rows.push(row);console.log('NATIVE_REAL_GAME',JSON.stringify(row));
  assert.equal(row.renderer,'native-webgl2-damage');assert.equal(row.damageGL,0);assert.equal(row.contexts,1);assert(row.frames>0);assert.equal(row.fireGL,0);assert(row.cells>0);assert.equal(row.ready,'true');assert(row.atlas>=75);
  if(id==='flamethrower')assert.equal(row.fireRenderer,'native-shared-combustion');assert.deepEqual(report.errors,[]);
 }
 await choose('repair');await page.waitForFunction(()=>Number(document.querySelector('#extra-damage').dataset.cells)===0);
 report.models=[];
 for(const id of ['smg','drill','saw','bomb','tesla','laser','flamethrower','freeze','acid','shotgun']){
  await choose(id);const group=['laser','flamethrower','freeze','acid','shotgun'].includes(id)?'extra':id;await page.waitForFunction(({id,group})=>{const model=document.querySelector('#screen').dataset.nativeModelGroups??'';const count=Number(model.split(',').find(s=>s.startsWith(group+':'))?.split(':')[1]??0);const overlay=document.getElementById((group==='extra'?'extra':id)+'-overlay');const expected=id==='smg'?'smg-graphite-v2':id==='bomb'?'bomb-smooth-orb-v2':'forged-tools-v1-'+id;return document.querySelector('#game').dataset.mode===id&&count>=(id==='saw'?40:id==='drill'?2:1)&&overlay?.dataset.art===expected&&(group!=='extra'||overlay.dataset.mode===id);},{id,group},{timeout:15000});
  const model=await page.evaluate(id=>({weapon:id,instances:Number(document.querySelector('#screen').dataset.nativeModelInstances),groups:document.querySelector('#screen').dataset.nativeModelGroups,contexts:window.__nativeContexts.size,error:document.querySelector('#screen').getContext('webgl2').getError()}),id);
  if(id==='smg'){assert.equal(await page.locator('#smg-overlay').getAttribute('data-art'),'smg-graphite-v2');await page.screenshot({path:'native-game-results/smg-graphite-v2.png',timeout:60000});}
  if(id!=='smg'){const overlay=group==='extra'?'extra-overlay':id+'-overlay';assert.equal(await page.locator('#'+overlay).getAttribute('data-art'),id==='bomb'?'bomb-smooth-orb-v2':'forged-tools-v1-'+id);await page.screenshot({path:'native-game-results/forged-'+id+'.png',timeout:60000});}
  report.models.push(model);console.log('NATIVE_MODEL',JSON.stringify(model));assert.equal(model.contexts,1);assert.equal(model.error,0);assert.deepEqual(report.errors,[]);
 }
 // Weapon selection intentionally closes the menu. Reopen it before measuring.
 await choose('bomb');
 await page.waitForFunction(()=>document.querySelector('#game').dataset.mode==='bomb');
 const bombIcon=page.locator('#bomb .dock-icon img');
 const measureBomb=async (compact)=>{
  if(!(await page.locator('#tool-menu').isVisible()))await page.locator('#tools').click();
  await bombIcon.waitFor({state:'visible'});
  await page.locator('#bomb').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>!document.querySelector('#portrait-required').open);
  const m=await bombIcon.evaluate(i=>{
   const p=i.parentElement.getBoundingClientRect(),r=i.getBoundingClientRect(),label=i.closest('button').querySelector('span[data-i18n]').getBoundingClientRect();
   const labels=[...document.querySelectorAll('#tool-menu .weapon-row button')].map(b=>{
    const card=b.getBoundingClientRect(),l=b.querySelector('span[data-i18n]').getBoundingClientRect(),slot=b.querySelector('.dock-icon').getBoundingClientRect();
    return {id:b.id,bottom:card.bottom-l.bottom,height:l.height,clear:slot.bottom<=l.top+.6,inside:l.top>=card.top-.6&&l.bottom<=card.bottom+.6};
   });
   return {width:r.width,height:r.height,slotHeight:p.height,fit:r.top>=p.top-.6&&r.bottom<=p.bottom+.6&&r.left>=p.left-.6&&r.right<=p.right+.6,labelClear:r.bottom<=label.top+.6,labelHeight:label.height,naturalWidth:i.naturalWidth,naturalHeight:i.naturalHeight,labels};
  });
  console.log('BOMB_ICON_LAYOUT',JSON.stringify({compact,...m}));
  assert(m.width>0&&m.height>0&&m.slotHeight>0&&m.labelHeight>0,'Bomb icon and label must be visible');
  assert.equal(m.naturalWidth,256);assert.equal(m.naturalHeight,256);
  assert(m.fit,'Bomb icon cropped');assert(m.labelClear,'Bomb icon overlaps label');
  // The approved common label baseline takes priority over the former bomb-only padding.
  // The entire square source must still be visible and retain a generous artwork size.
  assert(m.height>=(compact?33:52),'Bomb icon must retain the enlarged image area');
  assert(Math.abs(m.width-m.height)<.6,'Bomb icon must stay square');
  assert.equal(m.labels.length,11);
  const bombLabel=m.labels.find(l=>l.id==='bomb');assert(bombLabel);
  for(const l of m.labels){
   assert(l.height>0&&l.clear&&l.inside,'Weapon label overlaps artwork or card: '+l.id);
   assert(Math.abs(l.bottom-bombLabel.bottom)<.6,'Weapon label baseline misaligned: '+l.id);
  }
  await page.screenshot({path:'native-game-results/bomb-icon-'+(compact?'landscape':'portrait')+'.png',timeout:60000});
  return m;
 };
 report.bombIconLayouts=[];
 try{
  report.bombIconLayouts.push(await measureBomb(false));
  // Actual SMG impact, not the reticle or muzzle, must feed the same smoke renderer as SHOTGUN.
  await choose('repair');await choose('smg');
  await page.touchscreen.tap(190,320);
  await page.waitForFunction(()=>{const e=document.querySelector('#extra-overlay').dataset,s=document.querySelector('#smg-overlay').dataset,f=document.querySelector('#extra-flames').dataset;return Number(e.gunImpactSmokeCount)>=9&&e.gunImpactSmokeOrigin===s.impact&&e.gunImpactSmokeOpacity==='0.5'&&Number(f.nativeEffectInstances)>=9;},undefined,{timeout:10000});
  await choose('repair');await page.waitForFunction(()=>document.querySelector('#extra-overlay').dataset.gunImpactSmokeCount==='0');
  await choose('shotgun');await page.evaluate(()=>window.__pulses.length=0);
  await page.touchscreen.tap(190,320);
  assert.equal(await page.evaluate(()=>window.__pulses.filter(p=>p.op==='play').length),1);
  await page.waitForFunction(()=>Number(document.querySelector('#extra-overlay').dataset.gunImpactSmokeCount)===9&&document.querySelector('#extra-overlay').dataset.gunImpactSmokeOpacity==='1'&&Number(document.querySelector('#extra-flames').dataset.nativeEffectInstances)>=9&&Number(document.querySelector('#extra-overlay').dataset.shotgunMuzzleSmoke)===1,undefined,{timeout:10000});
  await page.waitForFunction(()=>{const e=document.querySelector('#extra-overlay').dataset;return e.shotgunCaseEmitted==='1'&&Number(e.shotgunCaseVisible)>0;},undefined,{timeout:5000});
  await page.waitForFunction(()=>document.querySelector('#extra-overlay').dataset.shotgunMuzzleSmoke==='0',undefined,{timeout:5000});
  await choose('repair');await page.waitForFunction(()=>{const e=document.querySelector('#extra-overlay').dataset;return e.gunImpactSmokeCount==='0'&&e.shotgunMuzzleSmoke==='0'&&e.shotgunCases==='0'&&e.shotgunCaseEmitted==='0';});
  console.log('NATIVE_SHARED_GUN_IMPACT_SMOKE_OK');
  await choose('smg');
  await page.touchscreen.tap(190,320);
  await page.waitForFunction(()=>Number(document.querySelector('#game').dataset.hits)>0);
  const snapshot=()=>page.evaluate(()=>{const g=document.querySelector('#game'),s=document.querySelector('#screen');return {hits:g.dataset.hits,stage:g.dataset.stage,w:g.clientWidth,h:g.clientHeight,textureW:s.dataset.textureWidth,textureH:s.dataset.textureHeight};});
  const before=await snapshot();
  assert.equal(before.stage,'2','First shot and LCD status must publish together');
  await page.setViewportSize({width:844,height:390});
  await page.waitForFunction(()=>document.querySelector('#portrait-required').open&&document.documentElement.dataset.portraitBlocked==='true');
  await page.touchscreen.tap(400,200);await page.waitForTimeout(600);
  assert.deepEqual(await snapshot(),before,'Landscape must not resize or damage the portrait scene');
  await page.screenshot({path:'native-game-results/portrait-required.png'});
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>!document.querySelector('#portrait-required').open);
  assert.equal(await page.locator('#game').getAttribute('data-hits'),before.hits);
  await choose('repair');
  await page.setViewportSize({width:820,height:1180});await page.waitForFunction(()=>document.querySelector('#game').clientWidth===820&&!document.querySelector('#portrait-required').open);
  report.bombIconLayouts.push(await measureBomb(false));
  await page.screenshot({path:'native-game-results/tablet-portrait.png'});
 }finally{await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>window.innerWidth===390&&!matchMedia('(max-height:420px)').matches);}
 // Both sides: wait for the current model pose, not the previously rendered shared group.
 report.directionModels=[];
 for(const id of ['tesla','laser','flamethrower','freeze','acid']){
  await choose('repair');await choose(id);
  const selector=id==='tesla'?'#tesla-overlay':'#extra-overlay';
  for(const [x,sy] of [[100,-1],[290,1]]){
   await page.mouse.move(x,310);await page.mouse.down();
   try{
    await page.waitForFunction(({selector,sy,id})=>{const d=document.querySelector(selector).dataset,p=JSON.parse(d.modelPose??'null');return document.querySelector('#game').dataset.mode===id&&d.held==='true'&&p&&p.sy===sy&&Math.cos(p.angle)*p.sy>0&&(sy<0?p.x>195:p.x<195);},{selector,sy,id},{timeout:10000});
    const pose=JSON.parse(await page.locator(selector).getAttribute('data-model-pose'));assert.equal(pose.sy,sy);report.directionModels.push({id,...pose});await page.screenshot({path:'native-game-results/direction-'+id+'-'+sy+'.png',timeout:60000});
   }finally{await page.mouse.up();}
  }
 }
 console.log('NATIVE_MODEL_DIRECTIONS',JSON.stringify(report.directionModels));
 // Observe the actual render pose on the impact frame for mirrored taps.
 await choose('repair');await choose('hammer');
 await waitHammerHidden();report.hammerContacts=[];
 for(const [x,y] of [[98,155],[325,155]]){
  const before=await page.locator('#impact-overlay').getAttribute('data-contact-frame');
  await page.evaluate(()=>window.__pulses.length=0);
  const oldSerial=before?JSON.parse(before).serial:0;
  await page.touchscreen.tap(x,y);
  await page.waitForFunction(serial=>{const value=document.querySelector('#impact-overlay').dataset.contactFrame;return value&&JSON.parse(value).serial>serial;},oldSerial,{timeout:5000});
  assert.equal(await page.evaluate(()=>window.__pulses.filter(p=>p.op==='play').length),1);
  const frame=JSON.parse(await page.locator('#impact-overlay').getAttribute('data-contact-frame'));
  assert(Math.hypot(frame.faceX-frame.targetX,frame.faceY-frame.targetY)<.01);assert.equal(frame.trailInstances,2);assert.equal(frame.mirror,String(x>390*.68));assert(Number(await page.locator('#game').getAttribute('data-hits'))>0);
  assert.equal(await page.locator('#impact-overlay').getAttribute('data-art'),'hammer-forged-v1');
  report.hammerContacts.push(frame);await waitHammerHidden();await page.waitForTimeout(350);
 }
 await choose('repair');await waitHammerHidden();console.log('NATIVE_HAMMER_IDLE_HIDDEN',true);
 console.log('NATIVE_HAMMER_CONTACT',JSON.stringify(report.hammerContacts));
 // Repeat at actual nearby locations inside the old 48px merge radius.
 await choose('repair');await choose('hammer');for(const x of [140,158,178]){// A living insect can intercept a tap. Count actual material strikes.
  const hits=()=>page.locator('#game').evaluate(g=>Number(g.dataset.hits));
  const start=await hits();
  for(let taps=0;taps<12 && (await hits())-start<7;taps++){
   await page.touchscreen.tap(x,135);await page.waitForTimeout(330);
   if(Number(await page.locator('#material-cores').getAttribute('data-hammer-voids'))>=[140,158,178].indexOf(x)+1)break;
  }}
 const near=await page.evaluate(()=>({sites:Number(document.querySelector('#material-cores').dataset.impactSites),voids:Number(document.querySelector('#material-cores').dataset.hammerVoids),gl:document.querySelector('#screen').getContext('webgl2').getError()}));console.log('NATIVE_HAMMER_NEARBY',JSON.stringify(near));assert(near.voids>=3);assert.equal(near.gl,0);await page.screenshot({path:'native-game-results/hammer-nearby-holes.png',timeout:60000});
 await choose('repair');await choose('hammer');
 for(const x of [100,109,115]){await page.touchscreen.tap(x,135);await page.waitForTimeout(350);}
 const jitter=await page.evaluate(()=>({stage:Number(document.querySelector('#material-cores').dataset.materialStage),sites:Number(document.querySelector('#material-cores').dataset.impactSites),gl:document.querySelector('#screen').getContext('webgl2').getError()}));console.log('NATIVE_HAMMER_JITTER',JSON.stringify(jitter));assert(jitter.stage>=2);assert(jitter.sites>=2);assert.equal(jitter.gl,0);
 // Real laser contact sequence, visible GPU smoke and residual cooling; no extra scene context.
 await choose('repair');await choose('laser');await page.mouse.move(160,300);await page.mouse.down();
 try{
  await page.waitForFunction(()=>document.querySelector('#extra-overlay').dataset.laserStages==='1,2,3,4,5',undefined,{timeout:15000});
  const live=await page.evaluate(()=>({stages:document.querySelector('#extra-overlay').dataset.laserStages,smoke:Number(document.querySelector('#extra-overlay').dataset.laserSmoke),hot:Number(document.querySelector('#extra-overlay').dataset.laserHot),instances:Number(document.querySelector('#extra-flames').dataset.nativeEffectInstances),depth:Number(document.querySelector('#material-cores').dataset.materialStage),contexts:window.__nativeContexts.size,gl:document.querySelector('#screen').getContext('webgl2').getError()}));
  assert(live.smoke>0&&live.hot>0&&live.instances>0);assert.equal(live.depth,5);assert.equal(live.contexts,1);assert.equal(live.gl,0);report.laserFeedback=live;console.log('NATIVE_LASER_FEEDBACK',JSON.stringify(live));
  await page.screenshot({path:'native-game-results/laser-layer-feedback.png',timeout:60000});
 }finally{await page.mouse.up();}
 assert.equal(await page.evaluate(()=>window.__pulses.at(-1)?.op),'stop');
 await page.waitForFunction(()=>Number(document.querySelector('#extra-overlay').dataset.laserSmoke)>0,undefined,{timeout:1000});
 await page.waitForFunction(()=>document.querySelector('#extra-overlay').dataset.laserSmoke==='0'&&document.querySelector('#extra-overlay').dataset.laserHot==='0',undefined,{timeout:8000});
 assert.equal(await page.locator('#material-cores').getAttribute('data-material-stage'),'5');
 await choose('repair');
 await page.waitForFunction(()=>document.querySelector('#extra-overlay').dataset.laserStages===''&&document.querySelector('#material-cores').dataset.materialStage==='0');
 report.activeWeapons=[];
 for(const id of ['smg','drill','saw','tesla','laser','shotgun','bomb']){
  await choose('repair');await choose(id);
  if(id==='shotgun'||id==='bomb'){await page.touchscreen.tap(195,320);if(id==='bomb'){await page.touchscreen.tap(235,350);await page.waitForTimeout(1550);}}
  else{await page.mouse.move(195,320);await page.mouse.down();try{if(id==='smg'){await page.waitForFunction(()=>Number(document.querySelector('#smg-overlay').dataset.muzzleFlash)>.1,undefined,{timeout:5000});await page.waitForFunction(()=>{const s=document.querySelector('#smg-overlay').dataset;return Number(s.caseVisible)>0&&Number(s.caseEmitted)===Number(s.shots);},undefined,{timeout:5000});await page.screenshot({path:'native-game-results/smg-graphite-firing.png',timeout:60000});}await page.waitForTimeout(id==='drill'?1350:800);if(id==='saw'){await page.mouse.move(230,350,{steps:5});await page.waitForTimeout(350);}}finally{await page.mouse.up();}}
  await page.waitForTimeout(100);
  if(id==='smg'){await page.waitForFunction(()=>Number(document.querySelector('#smg-overlay').dataset.muzzleFlash)===0,undefined,{timeout:5000});const emitted=await page.locator('#smg-overlay').getAttribute('data-case-emitted');await page.waitForFunction(()=>document.querySelector('#smg-overlay').dataset.cases==='0',undefined,{timeout:5000});assert.equal(await page.locator('#smg-overlay').getAttribute('data-case-emitted'),emitted);}
  const item=await page.evaluate(id=>({weapon:id,contexts:window.__nativeContexts.size,error:document.querySelector('#screen').getContext('webgl2').getError(),staticPasses:Number(document.querySelector('#screen').dataset.nativeStaticPasses),scene2D:[...window.__scene2D],stage:Number(document.querySelector('#game').dataset.stage),hits:Number(document.querySelector('#game').dataset.hits)}),id);
  console.log('NATIVE_ACTIVE_WEAPON',JSON.stringify(item));report.activeWeapons.push(item);assert.equal(item.contexts,1);assert.equal(item.error,0);assert(item.staticPasses>=8);assert.equal(item.scene2D.length,0);assert.deepEqual(report.errors,[]);await page.screenshot({path:'native-game-results/active-'+id+'.png',timeout:60000});
 }
 await choose('repair');await choose('flamethrower');
 await page.mouse.move(145,320);await page.mouse.down();try{await page.waitForTimeout(1350);await page.mouse.move(220,320,{steps:12});await page.waitForTimeout(1350);}finally{await page.mouse.up();}
 await page.waitForTimeout(3300);await page.screenshot({path:'native-game-results/thermal-continuous-film.png',timeout:60000});
 const thermal=await page.evaluate(()=>({stage:Number(document.querySelector('#material-cores').dataset.materialStage),cells:Number(document.querySelector('#extra-damage').dataset.cells),contexts:window.__nativeContexts.size,error:document.querySelector('#screen').getContext('webgl2').getError()}));console.log('NATIVE_THERMAL_FILM',JSON.stringify(thermal));assert(thermal.stage>=3&&thermal.cells>1);assert.equal(thermal.contexts,1);assert.equal(thermal.error,0);
 await choose('repair');await choose('bomb');
 for(const x of [175,194,213]){for(let i=0;i<2;i++){await page.touchscreen.tap(x,315);await page.waitForTimeout(1450);}}
 await page.waitForTimeout(1200);await page.screenshot({path:'native-game-results/overlapping-blast-film.png',timeout:60000});
 const overlap=await page.evaluate(()=>({stage:Number(document.querySelector('#material-cores').dataset.materialStage),error:document.querySelector('#screen').getContext('webgl2').getError()}));console.log('NATIVE_BLAST_UNION',JSON.stringify(overlap));assert(overlap.stage>=3);assert.equal(overlap.error,0);
 // Isolate the four-hit material test from the first-kill guarantee.
 // Start both insects facing down, sample above them, and verify no
 // death added a second source of material damage during the sequence.
 await page.evaluate(()=>{window.__materialRandom=Math.random;Math.random=()=>.75;});
 try{
 await choose('repair');await choose('bomb');
 const blastStages=[],materialPixels=[];for(let i=0;i<4;i++){await page.touchscreen.tap(195,85);await page.waitForTimeout(2450);blastStages.push(await page.evaluate(()=>Number(document.querySelector('#material-cores').dataset.penetrationStage)));const png=await page.screenshot({path:'native-game-results/material-blast-'+(i+1)+'.png',timeout:60000});const sample=await page.evaluate(async(data)=>{const im=new Image();im.src='data:image/png;base64,'+data;await im.decode();const c=document.createElement('canvas');c.width=c.height=9;const g=c.getContext('2d');g.drawImage(im,191,81,9,9,0,0,9,9);const a=g.getImageData(0,0,9,9).data,r=[],green=[],b=[],dark=[];for(let i=0;i<a.length;i+=4){r.push(a[i]);green.push(a[i+1]);b.push(a[i+2]);dark.push(Math.max(a[i],a[i+1],a[i+2]));}const med=v=>v.sort((a,b)=>a-b)[Math.floor(v.length/2)];return {r:med(r),g:med(green),b:med(b),max:med(dark)};},png.toString('base64'));materialPixels.push(sample);}assert.deepEqual(blastStages,[2,3,4,5]);report.materialPixels=materialPixels;console.log('NATIVE_MATERIAL_PIXELS',JSON.stringify(materialPixels));const lcd=materialPixels[0],hole=materialPixels[3];assert(lcd.b>=45&&lcd.b-lcd.g>=12&&lcd.max>=45,'Damaged LCD must remain blue-purple and clearly visible');const backlight=materialPixels[1];
 assert(backlight.g>lcd.g+20&&backlight.max-Math.min(backlight.r,backlight.g,backlight.b)<35,'Backlight must be lighter and neutral gray');
 assert(hole.max<=8,'Through-hole center must remain pure black');
 const board=await page.evaluate(()=>({stage:Number(document.querySelector('#material-cores').dataset.penetrationStage),contacts:Number(document.querySelector('#game').dataset.bombBoardContacts),chips:Number(document.querySelector('#game').dataset.boardDebrisEmitted),film:Number(document.querySelector('#game').dataset.backlightDebrisEmitted),lcd:Number(document.querySelector('#game').dataset.lcdDebrisEmitted),gl:document.querySelector('#screen').getContext('webgl2').getError()}));console.log('NATIVE_BOARD_BLAST',JSON.stringify(board));assert.equal(board.stage,5);assert(board.contacts>0&&board.chips>0&&board.film>0&&board.lcd>0);assert.equal(board.gl,0);await page.screenshot({path:'native-game-results/board-blast.png',timeout:60000});
 // Cross-weapon: the new firing overlay must never recreate glass in a fully blasted hole.
 await choose('smg');await page.touchscreen.tap(195,85);await page.waitForTimeout(220);
 assert.equal(await page.locator('#material-cores').getAttribute('data-material-stage'),'5');
 assert.equal(await page.locator('#shot-damage').getAttribute('data-holes'),'0');
 await page.screenshot({path:'native-game-results/smg-over-blast.png',timeout:60000});
 assert.equal(await page.locator('#game').getAttribute('data-kills'),'0');
 assert.equal(await page.locator('#material-cores').getAttribute('data-gun-marks'),'0');
 // Real stationary gunfire: a visible pit appears on the newly exposed
 // backlight, then board, then the true black hole remains deepest.
 await choose('repair');await choose('smg');
 const gunStages=new Set();for(let i=0;i<18;i++){
  await page.touchscreen.tap(195,85);await page.waitForTimeout(230);
  const row=await page.evaluate(()=>({stage:Number(document.querySelector('#material-cores').dataset.penetrationStage),marks:Number(document.querySelector('#material-cores').dataset.gunMarks),gl:document.querySelector('#screen').getContext('webgl2').getError()}));
  assert.equal(row.stage,i+2,'fixed SMG contact '+(i+1));assert.equal(row.gl,0);if(row.stage>=2&&row.stage<5){assert(row.marks>0);if(!gunStages.has(row.stage))await page.screenshot({path:'native-game-results/gun-material-'+row.stage+'.png',timeout:60000});}
  gunStages.add(row.stage);if(row.stage===5)break;
 }
 assert(gunStages.has(3)&&gunStages.has(4)&&gunStages.has(5));await page.screenshot({path:'native-game-results/gun-material-5.png',timeout:60000});
 await choose('repair');await page.waitForFunction(()=>document.querySelector('#material-cores').dataset.gunMarks==='0');
 }finally{await page.evaluate(()=>{Math.random=window.__materialRandom;});}
 await choose('repair');await choose('smg');
 report.incremental=[];for(let i=0;i<10;i++){await page.touchscreen.tap(55+(i%5)*65,170+Math.floor(i/5)*105);await page.waitForTimeout(230);const row=await page.evaluate(()=>{const s=document.querySelector('#screen').dataset,d=document.querySelector('#shot-damage').dataset,work=JSON.parse(s.nativeStaticWork??'{}')['shot-damage'];return {holes:Number(d.holes),items:work?.items??0,bytes:work?.bytes??0,gl:document.querySelector('#screen').getContext('webgl2').getError()};});report.incremental.push(row);assert.equal(row.gl,0);if(i>0&&row.holes>report.incremental[i-1].holes)assert.equal(row.items,row.holes-report.incremental[i-1].holes);}
 assert(report.incremental.at(-1).holes>=4);console.log('NATIVE_INCREMENTAL_SHOTS',JSON.stringify(report.incremental));
 await choose('repair');await choose('bugs');await page.touchscreen.tap(65,150);
 await page.waitForFunction(()=>document.querySelector('#bug-overlay').dataset.renderer==='native-skeleton'&&Number(document.querySelector('#bug-overlay').dataset.active)>0);
 await choose('hammer');await page.screenshot({path:'native-game-results/native-bug.png',timeout:60000});
 const target=await page.evaluate(()=>JSON.parse(document.querySelector('#bug-overlay').dataset.targets)[0]);if(target){await page.touchscreen.tap(target[0],target[1]);await page.waitForTimeout(500);}
 assert.equal(await page.locator('#bug-overlay').getAttribute('data-renderer'),'native-skeleton');assert.equal(await page.locator('#screen').getAttribute('data-native-objects'),'true');
 await page.screenshot({path:'native-game-results/native-bug-hit.png',timeout:60000});
 // Fresh startup pair: force only random outcome in test, use real taps on tracked anatomy.
 await page.reload({waitUntil:'networkidle'});await page.waitForSelector('#game[data-ready="true"]');
 await choose('hammer'); // This test specifically exercises hammer-caused brood.
 await page.waitForFunction(()=>JSON.parse(document.querySelector('#bug-overlay').dataset.variants??'[]').some(b=>b.size>=43));
 await page.evaluate(()=>{window.__originalBroodRandom=Math.random;Math.random=()=>.1;});
 try{
  for(let i=0;i<18;i++){
   const row=await page.evaluate(()=>{const d=document.querySelector('#bug-overlay').dataset,b=JSON.parse(d.variants).find(b=>b.size>=43&&!b.dead);return {events:Number(d.broodEvents),b};});
   if(row.events)break;
   if(row.b){const b=row.b;await page.touchscreen.tap(b.ground[0]+Math.cos(b.angle)*b.size*7/36,b.ground[1]+Math.sin(b.angle)*b.size*7/36-b.height*.78);}
   await page.waitForTimeout(240);
  }
  await page.waitForFunction(()=>Number(document.querySelector('#bug-overlay').dataset.broodBorn)>=5,undefined,{timeout:10000});
  const brood=await page.evaluate(()=>{const d=document.querySelector('#bug-overlay').dataset;return {events:Number(d.broodEvents),born:Number(d.broodBorn),pending:Number(d.broodPending),variants:JSON.parse(d.variants),contexts:window.__nativeContexts.size,gl:document.querySelector('#screen').getContext('webgl2').getError()};});
  assert.equal(brood.events,1);assert.equal(brood.born,5);assert.equal(brood.pending,0);assert(brood.variants.filter(b=>b.size<=23&&!b.dead).length>=5);assert.equal(brood.contexts,1);assert.equal(brood.gl,0);
  report.brood=brood;console.log('NATIVE_BUG_BROOD',JSON.stringify(brood));await page.screenshot({path:'native-game-results/bug-brood.png',timeout:60000});
 }finally{await page.evaluate(()=>{Math.random=window.__originalBroodRandom;});}
 await choose('repair');await page.waitForFunction(()=>{const d=document.querySelector('#bug-overlay').dataset;return d.broodBorn==='0'&&d.broodPending==='0'&&d.active==='2';});
 report.haptics=await verifyHaptics(page,choose);
 await verifyCommerce(browser,url);
 console.log('HAPTICS_V1',JSON.stringify(report.haptics));
 assert.deepEqual(report.errors,[]);
 }
}finally{await fs.writeFile('native-game-results/report.json',JSON.stringify(report,null,2));await browser.close();}
