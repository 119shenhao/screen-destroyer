import {faunaChecks,mixedSoak,abilityChecks,mixedLoads,colonyChecks} from './fauna-browser.mjs';
import { escapeChecks } from './escape-browser.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SCREEN_DESTROYER_PLAYWRIGHT ?? process.env.RUNNER_TEMP + '/native-engine-test/node_modules/playwright');
const browser = await chromium.launch({
  executablePath: process.env.SCREEN_DESTROYER_CHROMIUM,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
});
const base = process.env.SCREEN_DESTROYER_DEV_URL ?? 'http://127.0.0.1:4174';
const report = { sha: process.env.GITHUB_SHA, viewport: [390,844,1], chromium: browser.version(), renderer: '', acceptance: [], stress: [] };
const errors = [];
const checks = (...names) => report.acceptance.push(...names);
const inspect = page => page.evaluate(() => {
  const g = document.querySelector('#game').dataset;
  const bugs = document.querySelector('#bug-overlay').dataset;
  return {
    state: g.round, through: Number(g.through), holes: Number(g.outlets), kills: Number(g.kills),
    births: Number(g.births), pending: Number(g.birthsPending), waves: Number(g.waves),
    active: Number(bugs.active), variants: JSON.parse(bugs.variants), status: !document.querySelector('#round-complete').hidden,
  };
});
const waitData = (page, key, value) => page.waitForFunction(
  ([k,v]) => document.querySelector('#game').dataset[k] === String(v), [key,value], { timeout: 12000 },
);
const alive = state => state.variants.filter(b => !b.dead).length;
const tool = async (page, id) => {
  if (!(await page.locator('#tool-menu').isVisible())) await page.locator('#tools').click();
  await page.locator('#' + id).click();
};
const reset = async page => {
  await tool(page, 'repair');
  await page.locator('#restart-accept').click();
  await waitData(page, 'round', 'initial');
  assert.equal(alive(await inspect(page)), 2);
};
const tap = (page, x, y) => page.touchscreen.tap(x, y);
const setFixture = (page, kind) => page.evaluate(kind => {
  const f = window.infestationTest;
  const { H } = f.size();
  const rect = (id, x, y, X, Y, depth = 5) => ({
    id, depth, signature: [x,y,X,Y,depth].join(':'), bounds: [x,y,X,Y],
    points: [[x,y],[X,y],[X,Y],[x,Y]],
  });
  const y = H / 2;
  if (kind === 'island') {
    f.setMaterial([
      rect('left',0,0,194.6,H),rect('right',195.4,0,390,H),
      rect('top',194.5,0,195.5,y-.4),rect('bottom',194.5,y+.4,195.5,H),
      rect('board',193,y-2,197,y+2,4),
    ]);
  } else if (kind === 'wave') {
    f.setMaterial([rect('wave',0,0,347,H)]);
  } else if (kind === 'filled') {
    f.setMaterial([rect('filled',0,0,390,H)]);
  } else {
    f.setMaterial([rect('edge',-5,H-7,7,H+5)]);
  }
}, kind);
const pageFor = async (width, height, locale='en-US', deviceScaleFactor=1) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, isMobile: true, hasTouch: true, locale });
  page.on('pageerror', error => errors.push(error.stack));
  page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
  // Use the same offline clock as the other L3 weapon suites.
  await page.route('https://idcenter.nbn369.com/api/time',r=>r.fulfill({status:200,contentType:'text/plain',headers:{'access-control-allow-origin':'*'},body:'1800000000000'}));
  await page.goto(base + '/?infestation-test');
  await page.waitForSelector('#game[data-ready=true]');
  await waitData(page, 'round', 'initial');
  return page;
};
try {
  const page = await pageFor(390, 844);
  report.renderer = await page.evaluate(() => {
    const gl = document.querySelector('#screen').getContext('webgl2');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  });
  assert.equal(alive(await inspect(page)), 2);
  await tool(page,'smg');
  const pixel=async (png,x,y)=>page.evaluate(async ([data,x,y])=>{
    const im=new Image();im.src='data:image/png;base64,'+data;await im.decode();
    const ctx=document.createElement('canvas').getContext('2d');
    ctx.drawImage(im,Math.floor(x),Math.floor(y),1,1,0,0,1,1);
    return [...ctx.getImageData(0,0,1,1).data];
  },[png.toString('base64'),x,y]);
  await page.waitForTimeout(400);
  await fs.mkdir('native-game-results',{recursive:true});
  await page.evaluate(()=>window.infestationTest.getScene().bugs.forEach((b,i)=>Object.assign(b,{x:300,y:420+100*i,rest:10})));
  const desktop=await page.screenshot();
  // Keep non-ballistic glass-only sampling covered even though bullets now damage LCD.
  await page.evaluate(()=>window.infestationTest.setMaterial([{id:'transparent',depth:2,clearLCD:true,
    signature:'transparent',bounds:[68,88,84,104],points:[[68,88],[84,88],[84,104],[68,104]]}]));
  const transparent=await pixel(await page.screenshot({path:'native-game-results/clear-lcd.png'}),76,96);
  const pristine=await pixel(desktop,76,96);
  assert(pristine.every((v,i)=>Math.abs(v-transparent[i])<=2));
  await page.evaluate(()=>window.infestationTest.setMaterial([]));
  await tap(page,112,96);
  await page.waitForTimeout(1250);
  const [x,y]=await page.evaluate(()=>{
    const [u,v]=JSON.parse(document.querySelector('#smg-overlay').dataset.impact);
    return [u*390,v*844];
  });
  const layers=await page.evaluate(([x,y])=>window.infestationTest.layers(x,y),[x,y]);
  assert.equal(layers.glass,'absent');assert.equal(layers.lcd,'damaged');assert.equal(layers.backlight,'intact');assert(!layers.through);
  const before=await pixel(desktop,x,y);
  const after=await pixel(await page.screenshot({path:'native-game-results/first-lcd.png'}),x,y);
  assert(before.some((v,i)=>Math.abs(v-after[i])>15)&&after[2]>after[1],JSON.stringify({before,after,x,y}));
  assert.equal((await inspect(page)).holes,0);
  await tool(page,'shotgun');
  await tap(page,210,145);
  await page.waitForTimeout(1250);
  const pellet=await page.evaluate(()=>window.infestationTest.layers(210,145));
  assert.equal(pellet.lcd,'damaged');assert(!pellet.through);
  const crop=await page.screenshot({path:'native-game-results/glass-rim.png',clip:{x:32,y:32,width:280,height:208}});
  if(process.env.GITHUB_ACTIONS)for(const chunk of crop.toString('base64').match(/.{1,2400}/g))console.log('GLASS_EDGE',chunk);
  checks('Glass-only cut samples desktop; SMG and shotgun break LCD on first contact');
  // Offset the second ground contact by 8 units at the 192px tile seam.
  // Keep real weapon input, material updates, renderer and screenshots.
  await reset(page);
  await tool(page,'smg');
  await page.evaluate(()=>{
    window.savedMaskRandom=Math.random;Math.random=()=>.5;
    window.infestationTest.getScene().bugs.forEach((b,i)=>Object.assign(b,{x:50,y:600+i*60,rest:20}));
  });
  try{
    const clip={x:152,y:56,width:88,height:80};
    const frames=[];
    for(const aim of [200,208,208,208]){
      await tap(page,aim,96);
      // Capture the last opening before the first scheduled insect crosses it.
      await page.waitForTimeout(frames.length===3?420:1200);
      const stage=await page.evaluate(()=>window.infestationTest.material(200,96));
      assert.equal(stage,frames.length+2);
      const png=await page.screenshot({path:'native-game-results/offset-'+stage+'.png',clip});
      frames.push(png.toString('base64'));
      if(process.env.GITHUB_ACTIONS)for(const chunk of frames.at(-1).match(/.{1,2400}/g))console.log('OFFSET_FRAME',stage,chunk);
    }
    const stats=await page.evaluate(async frames=>{
      const cv=document.createElement('canvas');cv.width=88;cv.height=80;
      const ctx=cv.getContext('2d',{willReadFrequently:true});
      let base;
      const result=[];
      for(const frame of frames){
        const im=new Image();im.src='data:image/png;base64,'+frame;await im.decode();ctx.drawImage(im,0,0);
        const data=ctx.getImageData(0,0,88,80).data;
        base??=data;
        let outside=0,inside=0;
        for(let y=29;y<=51;y++)for(let x=30;x<=58;x++){
          const i=4*(y*88+x);
          const diff=Math.abs(data[i]-base[i])+Math.abs(data[i+1]-base[i+1])+Math.abs(data[i+2]-base[i+2]);
          if(diff>12){if(x>=53)outside++;else inside++;}
        }
        result.push({inside,outside});
      }
      return result;
    },frames);
    console.log('OFFSET_MASK',JSON.stringify(stats));
    assert(stats.slice(1).every(r=>r.outside===0&&r.inside>10));
    checks('Displaced LCD, film, board and through contacts preserve outer glass pixels');
  }finally{await page.evaluate(()=>{Math.random=window.savedMaskRandom;delete window.savedMaskRandom;});}
  await faunaChecks(page,reset,checks);
  await escapeChecks(page,reset,setFixture,waitData,checks);
  await reset(page); await reset(page);
  checks('Startup and consecutive Reset');
  await tool(page, 'freeze');
  const target = (await inspect(page)).variants[0].ground;
  await page.mouse.move(...target); await page.mouse.down(); await page.waitForTimeout(450); await page.mouse.up();
  assert.equal((await inspect(page)).holes, 0);
  assert.equal(alive(await inspect(page)), 2);
  assert.equal((await inspect(page)).births, 0);
  checks('Freeze without a through hole');

  await reset(page);
  await tool(page, 'hammer');
  for (let i = 0; i < 3; i++) {
    await tap(page, 56, 80);
    await page.waitForTimeout(180);
  }
  assert.equal((await inspect(page)).holes, 0);
  assert.equal((await inspect(page)).births, 0);
  checks('Glass and LCD damage alone');

  for (const count of [1, 2]) {
    await reset(page);
    const result = await page.evaluate(count => {
      const f = window.infestationTest;
      const scene = f.getScene();
      scene.bugs.slice(0, count).forEach((bug,i) => {
        bug.x = 95 + i*35; bug.y = 180;
        scene.field('laser',bug.x,bug.y,1,2);
      });
      return { now: f.time(), x: 95, y: 180 };
    }, count);
    await waitData(page, 'outlets', 1);
    await waitData(page, 'kills', count);
    await page.waitForFunction(() => Number(document.querySelector('#game').dataset.births) >= 1);
    const opened = await inspect(page);
    assert(opened.births <= 2);
    assert.equal(await page.evaluate(({x,y}) => window.infestationTest.material(x,y),result),5);
    assert.equal(opened.holes, 1);
    assert(!opened.status);
  }
  checks('Single and simultaneous fatal events create one opening and one first batch');

  await reset(page);
  await tool(page, 'drill');
  await page.mouse.move(60, 95); await page.mouse.down();
  try { await waitData(page, 'round', 'infested'); } finally { await page.mouse.up(); }
  await page.waitForFunction(() => Number(document.querySelector('#game').dataset.births) > 0);
  const beforeKill = await inspect(page);
  assert.equal(beforeKill.holes, 1);
  await page.evaluate(() => {
    const scene = window.infestationTest.getScene();
    const b = scene.bugs[0];
    scene.field('laser',b.x,b.y,1,2);
  });
  await waitData(page, 'kills', 1);
  assert.equal((await inspect(page)).through, beforeKill.through);
  checks('A real weapon makes the first hole and later kills add no guarantee hole');

  await reset(page);
  await setFixture(page, 'wave');
  await waitData(page, 'round', 'infested');
  await page.waitForFunction(() => Number(document.querySelector('#game').dataset.waves)>0 && Number(document.querySelector('#game').dataset.birthsPending)>5,undefined,{timeout:30000});
  await setFixture(page, 'island');
  await waitData(page, 'round', 'cleanup');
  assert.equal((await inspect(page)).pending,0);
  const islandId=await page.evaluate(()=>{
    const f=window.infestationTest,s=f.getScene(),c=f.coverage(),p=c.outlet(0,0,()=>.5);
    if(!p)throw Error('missing real island outlet');
    for(const b of s.bugs)b.emergence=undefined;
    return s.emerge(390,844,p.lipX??p.x,p.lipY??p.y,p.angle,0,0).id;
  });
  // Scene mutations are published to the overlay by the next game tick.
  // Do not examine the previous wave or accidentally pass with no openings.
  const snapshot=await page.waitForFunction(id=>{
    const variants=JSON.parse(document.querySelector('#bug-overlay').dataset.variants);
    return variants.some(b=>b.id===id&&b.opening)&&variants;
  },islandId,{timeout:12000});
  const arrivals=await snapshot.jsonValue();
  let island = await inspect(page);
  assert(island.through > .9999 && island.through < 1);
  for (const b of arrivals.filter(b => b.opening)) {
    assert(Math.abs(b.opening[0]-195)<2 && Math.abs(b.opening[1]-422)<2,JSON.stringify({islandId,id:b.id,opening:b.opening,state:b.state}));
  }
  // Destroy one emerging insect with real anatomical hit testing.
  const hit = await page.waitForFunction(id => {
    const s = window.infestationTest.getScene();
    const b = s.bugs.find(b => b.id===id && !b.dead && b.emergence && b.emergence.age / b.emergence.duration > .54);
    if (!b) return false;
    for (const other of s.bugs) if (other !== b && Math.hypot(other.x-b.x,other.y-b.y)<85) {
      other.x=48;other.y=86;other.emergence=undefined;
    }
    for (let i=0; i<5&&!b.dead; i++) {
      s.strike(b.x+Math.cos(b.angle)*b.size*.2,b.y+Math.sin(b.angle)*b.size*.2,() => .5,18,'hammer');
    }
    return { killed: Boolean(b.dead), canceled: !b.emergence };
  },islandId);
  assert.deepEqual(await hit.jsonValue(),{killed:true,canceled:true});
  island = await inspect(page);
  assert(island.waves>0 && island.pending===0);
  await tool(page, 'bomb');
  // Close the final board sliver via the actual weapon rather than advancing
  // a progress variable or injecting a fake completed state.
  await page.evaluate(() => {
    for (const b of window.infestationTest.getScene().bugs) {
      if (!b.dead && !b.escape && !b.emergence && !b.air) {
        b.x = 30; b.y = 65; b.cold = 1;
      }
    }
  });
  await tap(page, 195, 422);
  await waitData(page, 'through', '1');
  const cleanup = await inspect(page);
  assert.equal(cleanup.through, 1);
  assert(cleanup.active > 0 && !cleanup.status);
  assert.equal(cleanup.pending, 0);
  await page.waitForTimeout(1000);
  assert.equal((await inspect(page)).births, cleanup.births);
  assert.equal(await page.locator('#bugs').isDisabled(), false);
  checks('True late island outlets', '90% cleanup cancels wave reservations and preserves frozen survivors', 'Actual final fragment can still be broken during cleanup');

  // Forced returns can be staggered by up to 2.5 simulation seconds.
  // Do not clear emergence or shoot an invisible body at ground coordinates.
  await page.waitForFunction(() => {
    const {hidden,entering,emerging,forced}=window.infestationTest.getScene().population;
    return hidden+entering+emerging+forced===0;
  },undefined,{timeout:20000});
  const remaining=await page.evaluate(() => {
    const scene = window.infestationTest.getScene();
    for (const b of scene.bugs) if(!b.dead)scene.damageEngine.resolve({
      source:'laser',x:b.x,y:b.y-(b.air?.z??0)*.78-(b.hover??0),radius:1,amount:3
    });
    return scene.population;
  });
  assert.equal(remaining.total,0,JSON.stringify(remaining));
  await waitData(page, 'round', 'complete');
  assert.equal(await page.locator('#round-title').textContent(), 'All Bugs Eliminated!');
  const complete = await inspect(page);
  assert.equal(alive(complete), 0);
  assert.equal(await page.locator('#round-kills').textContent(), String(complete.kills));
  await page.waitForTimeout(400);
  assert.equal((await inspect(page)).births, cleanup.births);
  await page.locator('#play-again').click();
  await waitData(page, 'round', 'initial');
  assert.equal((await inspect(page)).kills, 0);
  checks('Last live bug, kill statistics, localized completion, Play Again');

  await setFixture(page, 'edge');
  await waitData(page, 'round', 'infested');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable:true, value:true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const paused = await page.evaluate(() => window.infestationTest.time());
  await page.waitForTimeout(1300);
  assert.equal(await page.evaluate(() => window.infestationTest.time()), paused);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable:true, value:false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal((await inspect(page)).births, 0);
  await reset(page);
  await page.waitForTimeout(1100);
  assert.equal((await inspect(page)).births, 0);
  checks('Background and rapid restart do not leak old spawn tasks');

  for (const [width,height,dpr] of [[428,926,3],[820,1180,2]]) {
    const portrait = await pageFor(width, height, 'zh-CN', dpr);
    await setFixture(portrait, 'edge');
    await waitData(portrait, 'outlets', 1);
    await portrait.waitForFunction(() => Number(document.querySelector('#game').dataset.births)>0);
    assert((await inspect(portrait)).through > 0);
    await portrait.setViewportSize({ width:height, height:width });
    await portrait.locator('#portrait-required').waitFor({ state:'visible' });
    const blocked = await inspect(portrait);
    await portrait.waitForTimeout(350);
    assert.equal((await inspect(portrait)).births, blocked.births);
    await portrait.setViewportSize({ width, height });
    await portrait.locator('#portrait-required').waitFor({ state:'hidden' });
    assert.equal((await inspect(portrait)).through, blocked.through);
    await setFixture(portrait,'filled');
    await waitData(portrait,'round','cleanup');
    // A queued outlet can still be in its clipped emergence pose after rotation.
    // Aim once at exposed bodies, not at an occluded or airborne ground projection.
    await portrait.waitForFunction(() => window.infestationTest.getScene().bugs.every(b =>
      b.dead || (!b.emergence && !b.air && !b.escape)), null, {timeout:12000});
    await portrait.evaluate(() => {
      const scene = window.infestationTest.getScene();
      for (const b of [...scene.bugs]) if(!b.dead) scene.field('laser',b.x,b.y-(b.hover??0),35,4);
    });
    await waitData(portrait,'round','complete');
    assert.equal(await portrait.locator('#round-title').textContent(), '虫子已全部清除！');
    assert(await portrait.locator('#play-again').isVisible());
    await portrait.close();
  }
  checks('Phone and tablet portrait/DPR, rotation pause and Chinese completion');

  for (const count of [100,150,200]) {
    await reset(page);
    await page.evaluate(async count => {
      const { spawnBug } = await import('/src/bugs.ts');
      const { igniteBody } = await import('/src/bug-burn.ts');
      const f = window.infestationTest, s = f.getScene(), { w, h } = f.size();
      // Correctness fixture uses the full production skeletons, collisions,
      // corpse animations and attached flame/smoke, distributed across the scene.
      s.bugs = Array.from({length: count + 10},(_, i) => {
        const x = 25 + (i % 11)*33, y = 22 + Math.floor(i / 11)*28;
        const b = spawnBug(w,h,i%5,i%5,{x,y});
        if (i%31===0) b.burn=igniteBody(b.burn);
        return b;
      });
      for (let i=0;i<10;i++) {
        const b=s.bugs[count+i];
        s.field('laser',b.x,b.y,1,3);
      }
      s.electricSmoke.step(0);
      window.stressSamples = { times: [], logic:0, draw:0, peakParticles:0, peakEffects:0, uploadBytes:0, start: performance.now(), beforeHeap: performance.memory?.usedJSHeapSize, simultaneous: 0, acidOverlap: 0, living: [], sampled: true };
      let last = performance.now();
      const sample = t => {
        const samples=window.stressSamples;
        if(!samples.sampled)return;
        samples.times.push(t-last);
        const {logic,draw}=window.infestationTest.timing;
        const screen=document.querySelector('#screen').dataset;
        samples.logic+=logic; samples.draw+=draw;
        samples.peakParticles=Math.max(samples.peakParticles,Number(screen.nativeParticleInstances||0));
        samples.uploadBytes+=Number(screen.nativeStaticUpload||0);
        const f=document.querySelector('#extra-flames').dataset;
        samples.peakEffects=Math.max(samples.peakEffects,Number(f.nativeEffectInstances||0));
        const bomb=document.querySelector('#bomb-overlay').dataset;
        const active=s.bugs.reduce((sum,b)=>sum+Number(!b.dead),0);
        samples.living.push(active);
        if(f.nativeJet==='flamethrower'&&Number(bomb.blasts)>0&&s.marks.length&&active>=count){
          samples.simultaneous++;
          if(Number(document.querySelector('#extra-overlay').dataset.acidPools)>0)samples.acidOverlap++;
        }
        last=t;requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    },count);
    await tool(page, 'acid');
    await page.mouse.move(195,690); await page.mouse.down(); await page.waitForTimeout(1050); await page.mouse.up();
    await tool(page, 'flamethrower');
    await page.mouse.move(180,665); await page.mouse.down();
    await page.evaluate(() => {
      window.infestationTest.placeBomb(138,809);
      window.infestationTest.placeBomb(251,810);
    });
    try {
      await page.waitForFunction(() => window.stressSamples.simultaneous > 0, undefined, { timeout: 12000 });
      await page.waitForTimeout(1200);
    } finally { await page.mouse.up(); }
    const stats = await page.evaluate(() => {
      const r=window.stressSamples;r.sampled=false;
      const t=r.times.slice(1).sort((a,b)=>a-b),s=window.infestationTest.getScene();
      const pct=p=>t[Math.floor((t.length-1)*p)];
      const gl=document.querySelector('#screen').getContext('webgl2');
      return { logicMs:r.logic/r.times.length, drawSubmitMs:r.draw/r.times.length,
        peakParticles:r.peakParticles, peakEffects:r.peakEffects, staticUploadBytes:r.uploadBytes, frames:t.length, fps:t.length*1000/t.reduce((a,b)=>a+b,0),p50:pct(.5),p95:pct(.95),p99:pct(.99),
        max:t.at(-1),over50ms:t.filter(n=>n>50).length, initial:r.living[0],peak:Math.max(...r.living),
        min:Math.min(...r.living), simultaneous:r.simultaneous, acidOverlap:r.acidOverlap, corpseMarks:s.marks.length,
        heapStart:r.beforeHeap, heapEnd:performance.memory?.usedJSHeapSize, glError:gl.getError(),
        lost:gl.isContextLost(), explosions:Number(document.querySelector('#bomb-overlay').dataset.explosions) };
    });
    report.stress.push({target:count,...stats});
    console.log('INFESTATION_STRESS',JSON.stringify(report.stress.at(-1)));
    assert(stats.peak >= count && stats.simultaneous > 0 && stats.frames > 0);
    assert.equal(stats.glError,0);
    assert(!stats.lost);
  }
  report.abilities=await abilityChecks(page,reset);
  report.colonies=await colonyChecks(page,reset);
  report.loads=await mixedLoads(page,reset);
  report.mixed=await mixedSoak(page,reset);
  checks('60s mixed ecology and restart');
  // Isolated page. Accelerate only the wait before the first attempt.
  const squeeze=await pageFor(390,844);
  await squeeze.evaluate(async()=>{
    const {infestationConfig}=await import('/src/infestation-config.ts');
    infestationConfig.growth.stages[0]=[4,4];
    infestationConfig.growth.action=[4,4];
    const f=window.infestationTest;
    f.setMaterial([{id:'squeeze',depth:5,signature:'squeeze',bounds:[180,370,186,376],
      points:[[180,370],[186,370],[186,376],[180,376]]}]);
  });
  await squeeze.waitForFunction(()=>{
    const f=window.infestationTest;
    const b=f.getScene().bugs.find(b=>b.birth==='expansion');
    return b?.emergence?.squeezing&&b.emergence.age/b.emergence.duration>.2&&
      f.coverage().fraction*390*844>36.1&&Number(document.querySelector('#game').dataset.boardDebrisEmitted)>0;
  },undefined,{timeout:12000});
  const mid=await squeeze.evaluate(()=>{
    const f=window.infestationTest,b=f.getScene().bugs.find(b=>b.birth==='expansion'),e=b.emergence;
    return {id:b.id,level:f.coverage().mouths[0].level,behind:(b.x-e.x)*e.nx+(b.y-e.y)*e.ny<0};
  });
  assert(mid.behind&&mid.level===1);
  await squeeze.screenshot({path:'native-game-results/growth-struggle.png'});
  await squeeze.waitForFunction(id=>{
    const f=window.infestationTest,b=f.getScene().bugs.find(b=>b.id===id);
    return b&&!b.emergence&&f.coverage().mouths[0].level===2&&f.growth.active===0;
  },mid.id,{timeout:12000});
  await squeeze.screenshot({path:'native-game-results/growth-emerged.png'});
  await squeeze.close();
  checks('Live expansion, clipped struggle, physical edge debris and same insect release');
  assert.deepEqual(errors, []);
} finally {
  report.errors=errors;
  await fs.mkdir('native-game-results',{recursive:true});
  await fs.writeFile('native-game-results/infestation.json',JSON.stringify(report,null,2));
  console.log('INFESTATION_ACCEPTANCE',JSON.stringify(report.acceptance));
  await browser.close();
}
