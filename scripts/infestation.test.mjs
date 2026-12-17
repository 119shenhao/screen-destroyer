import test from 'node:test';
import assert from 'node:assert/strict';
import { Infestation, chooseSize } from '../src/infestation.ts';
import { ThroughCoverage } from '../src/through-coverage.ts';
import { MaterialField } from '../src/material-surface.ts';
import { BugScene, killBug, hitBug } from '../src/bugs.ts';
import { GameClock } from '../src/game-clock.ts';
import { locales, translate } from '../src/i18n.ts';

function rect(id, x, y, X, Y, depth = 5) {
  return { id, depth, signature: [x, y, X, Y, depth].join(':'), bounds: [x, y, X, Y],
    points: [[x, y], [X, y], [X, Y], [x, Y]] };
}
function fixture(h = 844) {
  const field = new MaterialField();
  const coverage = new ThroughCoverage(field);
  return { field, coverage, update(...patches) { field.replace('test', patches); coverage.sync(h); } };
}

test('Only the union of real through polygons advances area and overlapping holes merge across tiles', () => {
  const { coverage, update } = fixture(500);
  const glassAndLCD = rect('lcd', 0, 0, 390, 500, 2);
  const board = rect('pcb', 0, 0, 390, 500, 4);
  update(glassAndLCD, board);
  assert.equal(coverage.fraction, 0);
  const a = rect('a', 10, 10, 100, 70);
  const b = rect('b', 60, 20, 128, 100);
  const c = rect('c', 300, 30, 310, 40);
  update(a, b, c, board);
  const through = 90 * 60 + 68 * 80 + 100 - 40 * 50;
  assert(Math.abs(coverage.fraction - through / (390 * 500)) < 1e-12);
  assert.equal(coverage.count, 2);
  update(a, b, c, rect('bridge', 100, 30, 305, 42));
  assert.equal(coverage.count, 1);
  update();
  assert.equal(coverage.count, 0);
  assert.equal(coverage.fraction, 0);
});

test('A subpixel remaining board fragment stops completion and supplies valid late outlets', () => {
  for (const h of [702.25, 853, 1039.2]) {
    const { coverage, field, update } = fixture(h);
    const left = rect('left', -11, -20, 125.125, h + 20);
    const right = rect('right', 125.145, -20, 400, h + 20);
    update(left, right);
    assert(coverage.fraction > .9999 && !coverage.complete);
    assert.equal(coverage.count, 2);
    for (const random of [() => 0, () => .37, () => .999]) {
      const exit = coverage.outlet(0, 2, random);
      assert(exit && exit.size === 2);
      assert.equal(field.at(exit.x, exit.y), 5);
      assert(Math.abs(exit.x - 125.135) < .5);
    }
    update(left, right, rect('final', 124, -1, 127, h + 1));
    assert(coverage.complete);
    assert.equal(coverage.fraction, 1);
    assert.equal(coverage.outlet(0, 2, () => 0), undefined);
  }
});

test('Tiny internal island survives union around it and its four edges remain viable', () => {
  const { coverage, field, update } = fixture(780);
  update(rect('left', 0, 0, 200, 780), rect('right', 200.05, 0, 390, 780),
    rect('top', 199, 0, 201, 185), rect('bottom', 199, 185.04, 201, 780));
  assert.equal(coverage.count, 1);
  assert(!coverage.complete);
  const exits = new Set();
  for (let i = 0; i < 20; i++) {
    const exit = coverage.outlet(i / 20, 2, () => i / 20);
    assert(exit && Math.abs(exit.x - 200) < .1 && Math.abs(exit.y - 185) < .1);
    assert.equal(field.at(exit.x, exit.y), 5);
    exits.add(Math.round(exit.angle * 100));
  }
  assert(exits.size >= 3);
});

test('Small clipped edge holes are counted once and too narrow for larger bugs', () => {
  const { coverage, field, update } = fixture();
  update(rect('corner', -10, -10, 7, 7));
  const exit = coverage.outlet(0, 2, () => .35);
  assert.equal(coverage.count, 1);
  assert(exit && exit.size === 0);
  assert.equal(field.at(exit.x, exit.y), 5);
  assert(exit.x > 0 && exit.y > 0);
  assert.equal(chooseSize(.01, () => .79), 0);
  assert.equal(chooseSize(.01, () => .81), 1);
  assert.equal(chooseSize(.71, () => .98), 2);
});

test('Medium and large connected openings fit the matching scale before the nest stage',()=>{
 const {coverage,update}=fixture();
 update(rect('medium',50,80,65,95));
 assert.equal(coverage.outlet(0,1,()=>.25).size,1);
 update(rect('large',50,80,100,130));
 assert.equal(coverage.outlet(0,2,()=>.25).size,2);
});
test('A first hole gets one batch at .5–1s, including with no living bugs', () => {
  for (const value of [0, .999999]) {
    const round = new Infestation(() => value);
    const births = [], collect = b => births.push(b);
    round.advance(10, 0, collect);
    assert.equal(round.state, 'initial');
    round.sync(10, .001, 1, false);
    round.advance(10.49, 0, collect);
    assert.equal(births.length, 0);
    round.advance(11, 0, collect);
    assert(births.length >= 1 && births.length <= 2);
    assert(births.every(b => b.kind === 'first'));
    assert.equal(round.pending, 0);
  }
});

test('Rescue reuses a ready reservation, quicker stages shorten timers, and merged exits retain rate', () => {
  const round = new Infestation(() => .5);
  const births = [], collect = b => births.push(b);
  round.sync(0, .01, 1, false);
  round.advance(.76, 2, collect);
  round.advance(1, 0, collect);
  assert.equal(round.pending, 2);
  round.advance(1.76, 0, collect);
  assert(births.slice(2).every(b => b.kind === 'rescue'));
  round.sync(2, .89, 9, false);
  round.sync(2.02, .89, 1, false);
  round.advance(2.5, 2, collect);
  assert(births.some(b => b.kind === 'ordinary'));
});

test('Waves stop mid-batch at 90%; living bugs block completion and manual placement remains allowed', () => {
  const round = new Infestation(() => .5);
  const births = [], collect = b => births.push(b);
  round.sync(0, .899, 3, false);
  round.advance(1, 110, collect);
  round.advance(15, 110, collect);
  assert.equal(round.waveCount, 1);
  assert.equal(births.filter(b => b.kind === 'wave').length, 1);
  assert(round.pending >= 14);
  round.sync(15.1, .9, 3, false);
  assert.equal(round.pending, 0);
  assert(round.manualAllowed);
  round.advance(20, 1, collect);
  assert.equal(round.state, 'cleanup');
  round.advance(21, 0, collect);
  assert.equal(round.state, 'complete');
  round.advance(30, 0, collect);
  assert.equal(births.filter(b => b.kind === 'wave').length, 1);
  round.reset();
  assert.equal(round.state, 'initial');
  assert.equal(round.pending, 0);
  assert.equal(round.born, 0);
});

test('Emergence moves through the true lip and hides hit regions until exposed', () => {
  const scenes = new BugScene();
  const b = scenes.emerge(390, 844, 150, 300, 0, 1);
  assert(b.x < 150 && b.emergence);
  assert(!hitBug(b, b.x, b.y, 4));
  for (let i = 0; i < 9; i++) scenes.advance(.035, 390, 844);
  assert(b.emergence || b.x > 150);
  const x = Math.max(150, b.x + b.size * .3);
  assert(scenes.strike(x, 300, () => .5, 15));
  assert(!b.emergence);
});

test('Initial pair and each true death count once including residual heat and airborne deaths', () => {
  const deaths = [];
  const scene = new BugScene(() => .99, { death: (x,y) => deaths.push([x,y]), brood: () => assert.fail() });
  scene.start(390, 844);
  assert.equal(scene.bugs.length, 2);
  const [a,b] = scene.bugs;
  scene.field('freeze', a.x, a.y, 30, 2);
  scene.advance(.05, 390, 844);
  assert.equal(deaths.length, 0);
  scene.field('flamethrower', a.x, a.y, 30, 2);
  scene.blast(b.x, b.y, 1, () => .5);
  for (let i = 0; i < 80; i++) scene.advance(.05, 390, 844);
  assert.equal(deaths.length, 2);
  assert.equal(killBug(a), false);
  scene.reset();
  scene.start(390, 844);
  assert.equal(scene.bugs.length, 2);
});

test('Visibility and orientation pauses compose without a scheduling jump', () => {
  const clock = new GameClock();
  clock.pause(100, 'background');
  clock.pause(110);
  clock.resume(5000, 'background');
  assert.equal(clock.now(6000), 100);
  clock.resume(7000);
  assert.equal(clock.now(7250), 350);
});

test('All existing languages have localized completion text and replay actions', () => {
  assert.equal(locales.length, 30);
  for (const locale of locales) {
    for (const key of ['allBugsEliminated', 'bugsEliminated', 'screenDestroyed', 'playAgain']) {
      assert.notEqual(translate(locale, key), key, locale);
    }
  }
  assert.equal(translate('en', 'allBugsEliminated'), 'All Bugs Eliminated!');
  assert.equal(translate('zh-Hans', 'allBugsEliminated'), '虫子已全部清除！');
});

import { chance, decide } from '../src/bug-escape.ts';
import { crawlCapacity } from '../src/bugs.ts';

test('Escape is event/cycle gated, uses one priority and reserves a surface survivor', () => {
  const {coverage,update}=fixture();
  update(rect('port',120,150,170,220));
  const scene=new BugScene();
  const b=scene.place(90,180,390,844);
  const choose=(random)=>decide(scene.bugs,coverage,.02,1,crawlCapacity,assert.fail,random);
  b.decision=0;
  choose(()=>0);
  assert(!b.escape);
  const other=scene.place(90,180,390,844);
  other.decision=1;
  for(let i=0;i<20;i++)choose(()=>assert.fail('per-frame draw'));
  b.alarm=true;b.rest=0;b.flee=3;
  assert.equal(chance(b,1),.25);
  choose(()=>.2);
  assert.equal(b.escape.state,'seeking');
  b.injury={remaining:Infinity};
  assert.equal(chance(b,1),.35);
  assert.equal(chance(b,.5),.55);
  b.burn={remaining:1};
  assert.equal(chance(b,.5),.15);
});

test('Merged edges retarget seekers, original and alternative exits preserve body fit',()=>{
  const {coverage,update}=fixture();
  const left=rect('left',90,100,130,160),right=rect('right',220,100,270,160);
  update(left,right,rect('slit',130,180,300,182));
  const s=new BugScene();s.start(390,844);
  const b=s.bugs[0];
  Object.assign(b,{x:130,y:135,decision:0});
  decide(s.bugs,coverage,.01,1,crawlCapacity,assert.fail,()=>.01);
  const p=b.escape.outlet;
  assert(p.y<170);
  const original=coverage.refuge(0,0,18,[],()=>.2,true,p);
  assert.deepEqual(original,p);
  const alternate=coverage.refuge(0,0,18,[],()=>p.x>180?.9999:0,true);
  assert.notEqual(alternate.x>180,p.x>180);
  update(rect('merged',50,70,300,175));
  s.advance(.02,390,844,coverage);
  assert(b.escape && b.escape.outlet!==p);
  assert(coverage.validRefuge(b.escape.outlet,18));
});

test('Final destruction reverses entry in place, cancels seeking and retains queued survivors until death',()=>{
  const {coverage,update}=fixture();
  update(rect('left',0,0,340,844));
  const s=new BugScene();
  for(let i=0;i<16;i++)s.place(220,300,390,844);
  const [a,b,d,e]=s.bugs;
  const outlet=coverage.refuge(220,300,16,[],()=>.5);
  for(const bug of [a,b,d,e])bug.escape={state:'hidden',outlet,revision:coverage.revision,remaining:9};
  d.escape.state='seeking';
  e.escape.state='entering';
  e.emergence={x:outlet.x,y:outlet.y,nx:-1,ny:0,age:.4,duration:.75};
  update(rect('all',0,0,390,844));
  s.advance(.02,390,844,coverage);
  assert(a.emergence&&b.escape.forced&&!d.escape&&!e.escape&&e.emergence.reverse);
  assert.equal(s.population.forced,1);
  assert.equal(s.population.total,16);
  assert.equal(s.created,16);
  for(let i=0;i<22;i++)s.advance(.025,390,844,coverage);
  assert(!e.emergence && !s.population.hidden);
  assert.equal(s.created,16);
  s.reset();s.start(390,844);
  assert.equal(s.created,2);
  assert.equal(s.population.surface,2);
});

test('The last hidden survivor comes out before rescue and never consumes a birth slot',()=>{
  const {coverage,update}=fixture();
  update(rect('opening',80,150,170,220));
  const s=new BugScene(), b=s.place(100,170,390,844);
  const outlet=coverage.refuge(100,170,18,[],()=>.5);
  b.escape={state:'hidden',outlet,revision:coverage.revision,remaining:9};
  s.advance(.025,390,844,coverage);
  assert(b.emergence && !b.escape);
  assert.equal(s.population.emerging,1);
  assert.equal(s.created,1);
});

test('Every lip faces the void across ordinary holes, oblique cuts, corners and late islands',()=>{
 const {field,coverage,update}=fixture();
 const diamond={...rect('slant',90,160,230,300),points:[[160,160],[230,230],[160,300],[90,230]]};
 for(const patches of [[rect('middle',100,240,215,368)],[diamond],[rect('corner',-4,-4,18,18)],
    [rect('a',0,0,160,844),rect('b',200,0,390,844),rect('c',160,0,200,400),rect('d',160,440,200,844)]]){
  update(...patches);
  for(let i=0;i<64;i++){
   const random=()=>(i+.5)/64;
   const p=coverage.outlet(i,0,random);
   assert.ok(p);
   const nx=Math.cos(p.angle),ny=Math.sin(p.angle);
   assert.equal(field.at(p.lipX+nx*.2,p.lipY+ny*.2),5);
   assert.notEqual(field.at(p.lipX-nx*.2,p.lipY-ny*.2),5);
   assert(coverage.validRefuge(p,1));
   assert(!coverage.validRefuge({...p,angle:p.angle+Math.PI},1));
  }
 }
});

test('Head crosses before abdomen in both directions and scatter never rotates the hit plane',()=>{
 const {coverage,update}=fixture();
 update(rect('passage',150,220,280,360));
 const p=coverage.refuge(150,280,15,[],()=>.5);
 const nx=Math.cos(p.angle),ny=Math.sin(p.angle);
 const scene=new BugScene();
 const b=scene.emerge(390,844,p.lipX,p.lipY,p.angle,4,0,undefined,'ordinary',p.angle+1.1);
 const advanceToCenter=()=>{
  const e=b.emergence,phase=b.phase;
  const remaining=e.duration*b.antenna/(b.antenna+.76);
  for(let i=0;i<20;i++)scene.advance(remaining/20,390,844);
  assert.notEqual(b.phase,phase);
  assert(Math.hypot(b.x-e.x,b.y-e.y)<.001);
  assert(hitBug(b,e.x+nx*9,e.y+ny*9,4));
  assert(!hitBug(b,e.x-nx*9,e.y-ny*9,4));
 };
 advanceToCenter();
 assert.equal(b.angle,p.angle);
 while(b.emergence)scene.advance(.025,390,844);
 Object.assign(b,{x:p.lipX+nx*b.size*b.antenna,y:p.lipY+ny*b.size*b.antenna,angle:p.angle+Math.PI,
  escape:{state:'seeking',outlet:p,revision:coverage.revision,remaining:0}});
 scene.advance(.01,390,844);
 assert.equal(b.escape.state,'entering');
 advanceToCenter();
 assert(Math.cos(b.angle-p.angle)<-.99);
 while(b.emergence)scene.advance(.025,390,844);
 assert.equal(b.escape.state,'hidden');
 assert(!hitBug(b,b.x,b.y,100));
});

import {HoleAssist,chance as assistChance,assistConfig} from '../src/hole-assist.ts';

test('assist curve, actual contacts, volley and continuous sampling',()=>{
  assert.deepEqual([0,10,12,15,18,20,99].map(assistChance),[0,0,.2,.5,.8,1,1]);
  const {coverage,update}=fixture();update();
  for(const tool of [...Object.keys(assistConfig.intervals),'freeze','fire','creature']){
    const a=new HoleAssist(),action={};let draws=0;
    for(let i=0;i<8;i++)a.contact(tool,100+i,110,action);
    a.settle(15,coverage,()=>{draws++;return .9},assert.fail);
    assert.equal(draws,tool in assistConfig.intervals?1:0);
  }
  for(const hz of [30,60,120]){
    const a=new HoleAssist();let n=0;
    for(let i=0;i<=hz*3;i++){
      a.contact('laser',30,40);
      a.settle(11+i/hz,coverage,()=>{n++;return .99},assert.fail);
    }
    assert.equal(n,7);
  }
});
test('normal new component wins, merge plus new counts, threshold recovers and NEW clears',()=>{
  const {coverage,update,field}=fixture();
  const holes=Array.from({length:5},(_,i)=>rect(String(i),10+i*50,20,25+i*50,35));
  const a=new HoleAssist();
  update(...holes);
  const strike=(t,x=300)=>{
    let n=0;a.contact('hammer',x,30);
    a.settle(t,coverage,()=>0,(x,y,r)=>{
      n++;field.commit('assist',[rect('hole',x-r,y-r,x+r,y+r)]);coverage.sync(844);
    });return n;
  };
  assert.equal(strike(21),0);assert.equal(strike(45),0);
  const bridge=rect('join',20,25,62,30);
  update(...holes,bridge);
  assert.equal(coverage.count,4);assert.equal(coverage.created,5);
  assert.equal(strike(46,12),0);assert.equal(strike(46),1);
  assert.equal(field.layers(300,30).through,true);
  assert.ok(coverage.outlet(46,0,()=>.5));
  update(...holes,bridge,rect('join2',70,25,120,30),rect('fresh',50,200,65,220));
  assert.equal(coverage.created,7);
  assert.equal(strike(90,350),0);
  a.reset(91);assert.equal(strike(92,350),0);
  update(rect('full',0,0,390,844));assert.equal(strike(200),0);
});

import {HoleGrowth} from '../src/hole-growth.ts';
import {infestationConfig} from '../src/infestation-config.ts';
function growthFixture(random=()=>.5){
  const {coverage,field,update}=fixture(),scene=new BugScene(),growth=new HoleGrowth();
  let chips=0;const cues=[];
  const tick=t=>growth.tick(t,coverage,1,random,{admit:(...args)=>scene.admit(...args),chip:(x,y,angle,final,bug)=>{chips++;cues.push({kind:final?'break':'crack',t,bug});},strain:bug=>cues.push({kind:'strain',t,bug}),cancel:bug=>cues.push({kind:'cancel',t,bug})});
  return {coverage,field,scene,growth,tick,update,chips:()=>chips,cues};
}

test('five exact widths across tile seams, downward compatibility and real body clearance',()=>{
  for(const [band,w] of [6,9,12,15,18].entries()){
    const {coverage,update}=fixture();update(rect('seam',61,125,61+w,125+w));
    assert.equal(coverage.mouths[0].level,band+1);
    for(let i=0;i<=band;i++)assert.equal(coverage.outlet(0,i,()=>.23,1,5)?.size,i);
    assert.equal(coverage.outlet(0,band,()=>.23,1,w+.1),undefined);
    if(band<4)assert.equal(coverage.outlet(0,band+1,()=>.23,1,3),undefined);
  }
});

test('independent stage samples include struggle, next body only, 115 seconds and real chips',t=>{
  t.mock.method(Math,'random',()=>.1);
  const {coverage,update,scene,growth,tick,chips,field}=growthFixture();
  update(rect('a',100,100,106,106));tick(0);
  const areas=[coverage.fraction];
  for(const [i,end] of [20,45,75,115].entries()){
    tick(end-3.1);assert.equal(growth.active,0);
    tick(end-3);assert.equal(growth.active,1);
    const b=scene.bugs.at(-1);
    assert(b.emergence.squeezing);assert.equal(b.birth,'expansion');
    assert.ok(b.size>=[24,31,37,43][i]&&b.size<=[30,36,42,49][i]);
    const first=b.x+b.y;
    tick(end-1.5);assert.notEqual(first,b.x+b.y);
    assert.equal(coverage.mouths[0].level,i+1);
    const e=b.emergence;
    assert(hitBug(b,e.x+e.nx*2,e.y+e.ny*2,5));
    assert(!hitBug(b,e.x-e.nx*10,e.y-e.ny*10,2));
    tick(end);
    assert.equal(coverage.mouths[0].level,i+2);
    assert.equal(b.emergence.squeezing,false);
    assert(coverage.fraction>areas.at(-1));areas.push(coverage.fraction);
    assert.equal(coverage.created,1);
  }
  assert.equal(growth.pending,0);assert.equal(scene.created,4);assert(chips()>=8);
  assert(Math.abs(field.sheets.area('board',844)-coverage.fraction*390*844)<1e-5);
  assert.equal(infestationConfig.growth.stages.reduce((s,[a,b])=>s+(a+b)/2,0),115);
});
test('independent deadlines obey global start interval even after lethal interruption',t=>{
  t.mock.method(Math,'random',()=>.1);
  const draws=[.5,0,.5,.10,.5,.15];
  const {coverage,update,scene,growth,tick}=growthFixture(()=>draws.shift()??.5);
  update(...[80,140,200].map(x=>rect(String(x),x,100,x+6,106)));tick(0);
  tick(12);assert.equal(growth.active,1);tick(13);assert.equal(growth.active,1);
  tick(13.7);assert.equal(scene.created,1);
  const b=scene.bugs[0],area=coverage.fraction;
  killBug(b);tick(13.71);
  assert.equal(scene.created,1);assert.equal(growth.active,0);assert.equal(coverage.fraction,area);
  tick(18.49);assert.equal(scene.created,1);
  tick(18.5);assert.equal(scene.created,2);assert.equal(growth.active,1);
  tick(21.5);assert.equal(growth.active,0);
  tick(24.99);assert.equal(scene.created,2);
  tick(25);assert.equal(scene.created,3);assert.equal(growth.active,1);
  update(rect('all',0,0,390,844));tick(25.1);assert.equal(growth.pending,0);
  assert.equal(scene.population.total,2);
});
test('player merge deduplicates, jumps allowed, five maximum holes latch until NEW',t=>{
  t.mock.method(Math,'random',()=>.1);
  const {coverage,update,scene,growth,tick}=growthFixture();
  const pair=[rect('a',90,90,97,97),rect('b',120,90,127,97)];
  update(...pair);tick(0);tick(17);assert.equal(growth.active,1);
  const join=rect('join',94,92,122,94);
  update(...pair,join);tick(17.2);
  assert.equal(growth.pending,1);assert.equal(scene.population.total,1);
  const large=[90,150,210,270,330].map(x=>rect('large'+x,x,84,x+24,108));
  const small=rect('small',50,200,57,207);
  update(...pair,join,...large,small);tick(18);
  assert(growth.locked);assert.equal(growth.pending,0);
  update(...pair,join,...large,small,rect('bridge',100,92,350,95));tick(200);
  assert.equal(coverage.count,2);assert(growth.locked);assert.equal(growth.pending,0);
  assert.ok(coverage.outlet(200,0,()=>.25,1,6));
  growth.reset();tick(201);assert(!growth.locked);assert.equal(growth.pending,1);
});

test('growth sounds follow the actual compression phase and committed cuts; death cancels only that insect',t=>{
 t.mock.method(Math,'random',()=>.1);
 const {coverage,update,scene,tick,cues}=growthFixture();
 update(rect('a',100,100,106,106));tick(0);tick(17);
 const bug=scene.bugs[0];assert(bug);
 tick(17.2);assert.equal(cues.length,0);
 tick(17.32);assert.deepEqual(cues.map(c=>c.kind),['strain']);
 tick(17.4);assert.equal(cues.length,1);
 const area=coverage.fraction;tick(17.61);
 assert(coverage.fraction>area);assert.equal(cues.at(-1).kind,'crack');
 assert(cues.every(c=>c.bug===bug));
 killBug(bug);tick(17.62);assert.equal(cues.at(-1).kind,'cancel');
 const count=cues.length;tick(18);assert.equal(cues.length,count);
});
test('successful final growth uses a distinct breakthrough cue without canceling its natural tail',t=>{
 t.mock.method(Math,'random',()=>.1);
 const {update,scene,tick,cues}=growthFixture();
 update(rect('a',100,100,106,106));tick(0);tick(17);
 const b=scene.bugs[0];for(let i=1;i<=5;i++)tick(17+i*.6+.0001);
 assert.equal(cues.filter(c=>c.bug===b&&c.kind==='break').length,1);
 assert.equal(cues.filter(c=>c.bug===b&&c.kind==='cancel').length,0);
});


test('many ready holes cannot burst after a long tick; NEW resets global cooldown',t=>{
  t.mock.method(Math,'random',()=>.1);
  const {update,scene,growth,tick}=growthFixture();
  update(...Array.from({length:24},(_,i)=>{const x=30+(i%8)*40,y=100+Math.floor(i/8)*50;return rect('dense'+i,x,y,x+6,y+6);}));
  tick(0);tick(17);assert.equal(scene.created,1);
  tick(20);tick(23.49);assert.equal(scene.created,1);
  tick(23.5);assert.equal(scene.created,2);
  tick(26.5);tick(100);assert.equal(scene.created,3);assert.equal(growth.active,1);
  tick(100);assert.equal(scene.created,3);
  growth.reset();tick(0);tick(17);assert.equal(scene.created,4);
});


test('Cleanup threshold is inclusive, not rounded, and NEW restores automatic births',()=>{
 for(const p of [.9,.90001,.95,1]){
  const r=new Infestation(()=>.5);r.sync(0,p,1,p===1);
  assert.equal(r.state,'cleanup');assert(r.manualAllowed);assert.equal(r.pending,0);
  r.advance(100,1,assert.fail);assert.equal(r.state,'cleanup');
  r.advance(101,0,assert.fail);assert.equal(r.state,'complete');assert(!r.manualAllowed);
  r.reset();r.sync(102,.89999,1,false);assert.equal(r.state,'infested');assert(r.pending>0);
 }
 const r=new Infestation();r.sync(0,.9,1,false);r.sync(1,.89,1,false);r.advance(1,0,assert.fail);assert.equal(r.state,'cleanup');r.sync(2,.91,1,false);r.advance(2,0,assert.fail);assert.equal(r.state,'complete');
});

test('Expansion cannot spawn new insects after crossing 90%, even if a timer is due',()=>{
 const {update,tick,growth,scene}=growthFixture();
 update(rect('small',365,100,371,106));tick(0);assert(growth.pending>0);
 update(rect('near',0,0,351,844),rect('small',365,100,371,106));tick(200);
 assert.equal(growth.pending,0);assert.equal(scene.created,0);tick(300);assert.equal(scene.created,0);
});
