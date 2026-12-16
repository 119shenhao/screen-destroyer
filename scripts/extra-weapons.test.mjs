import test from 'node:test';
import assert from 'node:assert/strict';
import {ExtraState,EXTRA_MODES,gridCapacity,MAX_FIRE_SOURCES,MAX_ACID_POOLS,shotgunMuzzlePose,shotgunTracerSegments,makeExtraParticle,GUN_IMPACT_SMOKE_COUNT,gunImpactSmokeOpacity,extraParticleAlpha} from '../src/extra-weapons.ts';
const noop=()=>{};
test('five tools, cumulative thermal damage and cooling',()=>{const s=new ExtraState();assert.equal(EXTRA_MODES.length,5);for(let i=0;i<9;i++)s.dose('laser',100,100,.25,i*.05);assert.equal(s.stage,4);s.step(1,.05,390,844,noop);assert.ok(s.cells.get('10:10').heat<1);});
test('freeze shatters and heat melts ice',()=>{const s=new ExtraState();s.dose('freeze',100,100,1,0);s.dose('flamethrower',100,100,.3,0);assert.ok(s.cells.get('10:10').ice<1);assert.ok(s.shatter(100,100)>0);assert.equal(s.cells.get('10:10').ice,0);});
test('shotgun creates independent pellet impacts; reset clears everything',()=>{const s=new ExtraState();let n=0;s.start('shotgun',150,150,0,390,844,()=>n++);assert.equal(n,8);assert.equal(s.pelletHoles.length,8);assert.equal(s.cells.size,0);const first=s.pelletHoles.map(h=>({...h}));assert.equal(new Set(first.map(h=>h.id)).size,8);assert.ok(first.every(h=>h.x>=0&&h.x<=1&&h.y>=0&&h.y<=1));s.start('shotgun',150,150,.5,390,844,noop);assert.equal(s.pelletHoles.length,16);assert.deepEqual(s.pelletHoles.slice(0,8),first);assert.equal(s.held,false);s.reset();assert.equal(s.pelletHoles.length,0);assert.equal(s.cells.size,0);assert.equal(s.stage,0);});
test('acid first settles then flows after release',()=>{const s=new ExtraState();s.start('acid',150,150,0,390,844,noop);s.step(0,.03,390,844,noop);s.stop();const y=s.pools[0].y;s.step(.1,.05,390,844,noop);assert.equal(s.pools[0].y,y);s.step(.3,.05,390,844,noop);assert.ok(s.pools[0].y>y);assert.ok(s.cells.size<=gridCapacity(390,844));});
test('flame sites expire and freezing extinguishes them',()=>{const s=new ExtraState();s.dose('flamethrower',100,100,1,1);assert.ok(s.cells.get('10:10').fireUntil>1);s.dose('freeze',100,100,1,2);assert.equal(s.cells.get('10:10').fireUntil,2);});

test('flame spreads after release but only to a limited number of cells',()=>{const s=new ExtraState();s.dose('flamethrower',150,150,1,0);s.step(.5,.05,390,844,noop);assert.ok(s.cells.size>1);for(let i=0;i<140;i++)s.step(.55+i*.05,.05,390,844,noop);assert.ok(s.cells.size<=3);assert.ok([...s.cells.values()].every(c=>c.fireUntil<8));});

test('all portrait grid positions remain available after more than 1800 mixed weapon contacts',()=>{
 const s=new ExtraState(),modes=['flamethrower','acid','laser','freeze'];let i=0;
 for(let y=0;y<=850;y+=10)for(let x=0;x<=390;x+=10)s.dose(modes[i++%4],x,y,.2,0);
 assert.equal(s.cells.size,gridCapacity(390,846));
 for(const mode of modes)s.dose(mode,390,850,1,1);
 const last=s.cells.get('39:85');assert(last.thermalDepth>0&&last.acid>0&&last.laserDepth>0&&last.ice>0);
 s.reset();assert.equal(s.cells.size,0);
});
test('flame samples actual grid centers near the edge',()=>{
 const s=new ExtraState();s.start('flamethrower',386,846,0,390,846,noop);s.step(0,0,390,846,noop);
 assert(s.cells.has('39:85'));assert(s.cells.get('39:85').thermalDepth>s.cells.get('37:83').thermalDepth);
});
test('long flame sweep has bounded grouped sources and settled scars stay cached',()=>{
 const s=new ExtraState();s.start('flamethrower',30,30,0,390,844,noop);
 for(let i=0;i<900;i++){const t=i/30;s.move(35+(i%70)*4.4,35+(Math.floor(i/70)%12)*61);s.step(t,1/30,390,844,noop);assert.ok(s.fireSources(t,1).length<=MAX_FIRE_SOURCES);assert.ok(s.cells.size<=gridCapacity(390,844));}
 assert.ok(s.cells.size>100);s.stop();
 for(let i=900;i<1260;i++)s.step(i/30,1/30,390,844,noop);
 assert.equal(s.dynamic.size,0);assert.equal(s.fireSources(42,1).length,0);assert.ok(s.cells.size>100);
 s.takeDirty();const revision=s.revision;s.step(43,.05,390,844,noop);assert.equal(s.revision,revision);assert.equal(s.takeDirty().length,0);
 s.dose('laser',20,20,1,44);assert.ok(s.takeDirty().length<=4);s.reset();assert.equal(s.dynamic.size,0);assert.equal(s.dirty.size,0);
});

test('long acid sweep stays bounded, then drains without losing persistent scars',()=>{
 const s=new ExtraState();s.start('acid',35,35,0,390,844,noop);
 for(let i=0;i<1800;i++){const t=i/60;s.move(35+(i%100)*3.2,35+(Math.floor(i/100)%10)*65);s.step(t,1/60,390,844,noop);assert.ok(s.pools.length<=MAX_ACID_POOLS);}
 assert.ok(s.cells.size>100);s.stop();
 for(let i=1800;i<2040;i++)s.step(i/60,1/60,390,844,noop);
 assert.equal(s.pools.length,0);assert.equal(s.animating,false);assert.ok(s.cells.size>100);
 s.takeDirty();const revision=s.revision;s.step(35,.016,390,844,noop);assert.equal(s.revision,revision);
});
test('overlapping acid pools aggregate damage and contact instead of per-drop every frame',()=>{
 const s=new ExtraState();let hits=0;
 for(let i=0;i<MAX_ACID_POOLS;i++)s.pools.push({x:100,y:844,vx:0,vy:0,life:3,expires:3});
 for(let i=0;i<60;i++)s.step(i/60,1/60,390,844,()=>hits++);
 assert.ok(hits<=12,'one grouped contact per 100ms');assert.ok(s.cells.get('10:84').acid>.8);
 s.reset();assert.equal(s.pools.length,0);assert.equal(s.animating,false);
});

test('directional fire jet has bounded transparent turbulent raster and a hot root',async()=>{
 const {renderFlameJet,JET_WIDTH:w,JET_HEIGHT:h}=await import('../src/flame-jet.ts');
 const a=new Uint8ClampedArray(w*h*4),b=new Uint8ClampedArray(a.length);
 renderFlameJet(a,1,220);renderFlameJet(b,1.09,220);
 assert.notDeepEqual(a,b);
 const pixel=(x,y,k)=>a[(y*w+x)*4+k];
 for(let y=0;y<h;y++){assert.equal(pixel(0,y,3),0);assert.equal(pixel(w-1,y,3),0);}
 const column=x=>Array.from({length:h},(_,y)=>pixel(x,y,3)).filter(v=>v>60).length;
 assert.ok(column(Math.floor(w*.60))>column(Math.floor(w*.08)));
 assert.ok(pixel(Math.floor(w*.12),Math.floor(h/2),0)>200);
 assert.ok(a.some((v,i)=>i%4===3&&v>150));
});

test('held flame burns glass, display, board and then through with a cooler perimeter',async()=>{
 const {thermalStage}=await import('../src/thermal-damage.ts');
 const s=new ExtraState();s.start('flamethrower',150,150,0,390,844,noop);
 const stages=new Set();for(let i=0;i<210;i++){s.step(i/60,1/60,390,844,noop);stages.add(thermalStage(s.cells.get('15:15').thermalDepth));}
 for(const level of [1,2,3,4])assert.ok(stages.has(level),'must visit stage '+level);
 assert.equal(thermalStage(s.cells.get('15:15').thermalDepth),4);
 assert.ok(thermalStage(s.cells.get('18:15').thermalDepth)<4);
 assert.ok([...s.cells.values()].some(c=>thermalStage(c.thermalDepth)===3),'visible board ring');
 s.stop();for(let i=210;i<480;i++)s.step(i/60,1/60,390,844,noop);
 assert.equal(thermalStage(s.cells.get('15:15').thermalDepth),4);
 s.dose('freeze',150,150,1,8);assert.equal(thermalStage(s.cells.get('15:15').thermalDepth),4);
 s.reset();assert.equal(s.cells.size,0);
});
test('other weapons do not accumulate flame penetration',()=>{
 const s=new ExtraState();for(let i=0;i<30;i++){s.dose('laser',100,100,.25,i*.1);s.dose('acid',120,100,.25,i*.1);}
 assert.equal(s.cells.get('10:10').thermalDepth,0);assert.equal(s.cells.get('12:10').thermalDepth,0);
});

test('laser immediately leaves dry black ablation; native cell does not create unrelated glass or fire effects',async()=>{
 const {laserLevel,laserRadius,LASER_MAX_DEPTH}=await import('../src/laser-scars.ts');
 const s=new ExtraState();s.start('laser',150,150,0,390,844,noop);s.step(0,0,390,844,noop);
 const c=s.cells.get('15:15'),first=c.laserDepth;
 assert.ok(first>0);assert.ok(laserRadius(laserLevel(first))>=7.8);
 for(let i=1;i<180;i++)s.step(i/60,1/60,390,844,noop);
 assert.equal(c.laserDepth,LASER_MAX_DEPTH);
 assert.ok(laserRadius(laserLevel(c.laserDepth))>laserRadius(laserLevel(first)));
 assert.equal(c.hole,0);assert.equal(c.thermalDepth,0);assert.equal(c.burn,0);assert.equal(c.wet,0);assert.equal(c.ice,0);assert.equal(c.shattered,false);assert.equal(c.fireUntil,0);
 s.stop();for(let i=180;i<420;i++)s.step(i/60,1/60,390,844,noop);
 assert.equal(s.animating,false);assert.equal(c.laserDepth,LASER_MAX_DEPTH);
 s.reset();assert.equal(s.cells.size,0);
});
test('laser dries previously frozen or wet cells without generating a new wet layer',()=>{
 const s=new ExtraState();s.dose('freeze',100,100,1,0);s.dose('flamethrower',100,100,.3,.1);
 const c=s.cells.get('10:10');assert.ok(c.wet>0);s.dose('laser',100,100,.25,.2);
 assert.equal(c.wet,0);assert.equal(c.ice,0);assert.ok(c.laserDepth>0);
});
test('laser drag joins grid cells and never creates the old hole or char layers',()=>{
 const s=new ExtraState();s.start('laser',30,100,0,390,844,noop);s.step(0,0,390,844,noop);
 s.move(130,100);s.step(.05,.05,390,844,noop);
 for(let x=3;x<=13;x++){const c=s.cells.get(x+':10');assert.ok(c?.laserDepth>0);assert.equal(c.hole,0);assert.equal(c.burn,0);}
});

test('cold mist is a bounded pale transparent animated plume with a widening profile',async()=>{
 const {renderColdMist,MIST_WIDTH:w,MIST_HEIGHT:h}=await import('../src/freeze-effects.ts');
 const a=new Uint8ClampedArray(w*h*4),b=new Uint8ClampedArray(a.length);
 renderColdMist(a,1,200);renderColdMist(b,1.1,200);assert.notDeepEqual(a,b);
 const at=(x,y,k)=>a[(y*w+x)*4+k];
 for(let y=0;y<h;y++){assert.equal(at(0,y,3),0);assert.equal(at(w-1,y,3),0);}
 const column=x=>Array.from({length:h},(_,y)=>at(x,y,3)).filter(v=>v>30).length;
 assert.ok(column(Math.floor(w*.65))>column(Math.floor(w*.07)));
 let visible=0;for(let i=0;i<a.length;i+=4)if(a[i+3]>0){visible++;assert.ok(a[i]<=a[i+1]&&a[i+1]<=a[i+2]);assert.ok(a[i+3]<=222);}
 assert.ok(visible>0);
});
test('freeze progresses from misty frost to dense ice, melts, shatters and resets',async()=>{
 const {frostLevel}=await import('../src/freeze-effects.ts');
 const s=new ExtraState();s.start('freeze',150,150,0,390,844,noop);s.step(0,0,390,844,noop);
 const cell=s.cells.get('15:15'),first=frostLevel(cell.ice);assert.ok(first>0&&first<3);
 for(let i=1;i<120;i++)s.step(i/60,1/60,390,844,noop);
 assert.equal(frostLevel(cell.ice),8);assert.equal(cell.wet,0);assert.equal(cell.shattered,false);
 s.stop();s.dose('flamethrower',150,150,.2,3);assert.ok(frostLevel(cell.ice)<8);assert.ok(cell.wet>0);
 assert.ok(s.shatter(150,150)>0);assert.equal(frostLevel(cell.ice),0);assert.equal(cell.shattered,true);
 s.reset();assert.equal(s.cells.size,0);
});

test('stationary freeze is circular, symmetric and never saturates its perimeter',async()=>{
 const {frostWeight}=await import('../src/freeze-effects.ts');
 const s=new ExtraState();s.start('freeze',150,150,0,390,844,noop);
 for(let i=0;i<1200;i++)s.step(i/60,1/60,390,844,noop);
 const ice=(x,y)=>s.cells.get(x+':'+y)?.ice??0;
 assert.equal(ice(15,15),1);assert.ok(ice(16,15)>ice(17,15));assert.ok(ice(17,15)>0);
 assert.equal(ice(16,15),ice(14,15));assert.equal(ice(16,15),ice(15,16));assert.equal(ice(17,15),ice(15,17));assert.equal(ice(18,15),0);
 assert.ok(ice(17,17)<ice(17,15));assert.ok(ice(17,15)<=frostWeight(20));
 const off=new ExtraState();off.start('freeze',154,156,0,390,844,noop);
 for(let i=0;i<1200;i++)off.step(i/60,1/60,390,844,noop);
 for(const c of off.cells.values())assert.ok(c.ice<=frostWeight(Math.hypot(c.x-154,c.y-156))+1e-8);
});

test('acid impact forms a broad persistent pitted area and through holes with a dry reset',async()=>{
 const {acidStage,acidWeight}=await import('../src/acid-effects.ts');
 const s=new ExtraState();s.start('acid',150,150,0,390,844,noop);s.step(0,0,390,844,noop);
 const c=s.cells.get('15:15');assert.ok(c.acid>0);assert.ok(s.cells.size>1);assert.ok(c.acid>s.cells.get('16:15').acid);
 assert.equal(acidWeight(18),0);assert.ok(acidWeight(10)>acidWeight(15));
 for(let i=1;i<180;i++)s.step(i/60,1/60,390,844,noop);
 assert.equal(acidStage(c.acid),4);assert.equal(c.thermalDepth,0);assert.equal(c.laserDepth,0);assert.equal(c.shattered,false);
 s.stop();for(let i=180;i<420;i++)s.step(i/60,1/60,390,844,noop);
 assert.equal(s.pools.length,0);assert.equal(acidStage(c.acid),4);assert.equal(s.animating,false);
 s.reset();assert.equal(s.cells.size,0);
});
test('acid jet profile is continuous, widening, and time-varying without unbounded particles',async()=>{
 const {acidJetProfile,ACID_DROPLETS}=await import('../src/acid-effects.ts');
 assert.equal(ACID_DROPLETS,16);assert.equal(acidJetProfile(0,1).offset,0);
 assert.ok(acidJetProfile(1,1).width>acidJetProfile(0,1).width);
 assert.notDeepEqual(acidJetProfile(.7,1),acidJetProfile(.7,1.1));
 for(let i=0;i<=100;i++){const p=acidJetProfile(i/100,1);assert.ok(Math.abs(p.offset)<=3.6&&p.width>=3&&p.width<=9);}
});

test('acid splash spreads outward, falls, fades and keeps a finite runoff lifetime',async()=>{
 const {acidSplashPose,acidRunoffFade,ACID_POOL_LIFE,ACID_SPLASH_COUNT}=await import('../src/acid-effects.ts');
 const first=acidSplashPose(0,0,7),later=acidSplashPose(0,.12,7);assert.equal(first.x,0);assert.ok(Math.hypot(later.x,later.y)>5);assert.equal(ACID_SPLASH_COUNT,12);assert.equal(acidSplashPose(0,.5,7).alpha,0);
 assert.equal(acidRunoffFade(0),0);assert.ok(acidRunoffFade(.2)<acidRunoffFade(.6));
 const s=new ExtraState();s.start('acid',150,150,0,390,844,noop);s.step(0,.03,390,844,noop);s.stop();assert.equal(s.pools[0].expires,ACID_POOL_LIFE);
 let contacts=0;for(let i=1;i<240;i++)s.step(i/60,1/60,390,844,()=>contacts++);
 assert.ok(contacts>0);assert.equal(s.pools.length,0);assert.equal(s.animating,false);
});

test('freeze coats every material including void without repairing it or creating material inside it',()=>{
 for(const depth of [0,1,2,3,4,5]){const s=new ExtraState();s.materialAt=()=>depth;
  for(let i=0;i<8;i++)s.dose('freeze',100,100,.16,i*.1);
  const c=s.cells.get('10:10');assert.equal(c.ice,1);if(depth===5){assert.equal(c.coldDepth,0);assert.equal(c.hole,0);}
  assert.ok(s.shatter(100,100)>0);assert.equal(c.ice,0);if(depth>=2){assert.equal(c.hole,0);assert.equal(c.shattered,false);}
  s.reset();assert.equal(s.cells.size,0);
 }
});


test('laser feedback visits all five contact layers, inherits foreign depth and retains dry damage',async()=>{
 const {layerAt}=await import('../src/material-layers.ts');
 const {MaterialField,extraMaterials}=await import('../src/material-surface.ts');
 const s=new ExtraState(),field=new MaterialField(),seen=new Set();
 s.materialAt=(x,y)=>field.at(x,y);
 s.start('laser',150,150,0,390,844,noop);
 for(let i=0;i<180;i++){s.step(i/60,1/60,390,844,noop);field.replace('extra',extraMaterials(s));seen.add(s.laserLayer);}
 assert.deepEqual([...seen],[1,2,3,4,5]);assert.equal(field.at(150,150),5);
 const c=s.cells.get('15:15'),depth=c.laserDepth;
 s.stop();for(let i=180;i<420;i++)s.step(i/60,1/60,390,844,noop);
 assert.equal(c.laserDepth,depth);assert.equal(c.fireUntil,0);assert.equal(c.wet,0);
 const foreign=new ExtraState();foreign.materialAt=()=>3;foreign.start('laser',100,100,0,390,844,noop);foreign.step(0,0,390,844,noop);
 assert.equal(foreign.laserLayer,3);assert.equal(layerAt('laser',foreign.cells.get('10:10').laserDepth),3);
 foreign.materialAt=()=>5;foreign.move(300,300);foreign.step(.06,.05,390,844,noop);assert.equal(foreign.laserLayer,5);assert.equal(foreign.cells.has('30:30'),false);
});
test('laser residue is bounded, cools and dissipates without affecting permanent damage',async()=>{
 const {LaserFeedback,LASER_HOT_LIMIT,LASER_PARTICLE_LIMIT,LASER_PROFILES}=await import('../src/laser-feedback.ts');
 const fx=new LaserFeedback();
 for(let i=0;i<1200;i++){const t=i/60;fx.contact((i%39)*10,(i%80)*10,(i%5)+1,t);fx.step(t);assert(fx.hotCount<=LASER_HOT_LIMIT);assert(fx.stamps(t).length<=LASER_HOT_LIMIT+LASER_PARTICLE_LIMIT);}
 assert.deepEqual(fx.stages,[1,2,3,4,5]);assert(fx.smokeCount>0);assert(LASER_PROFILES[4].opacity>LASER_PROFILES[1].opacity);assert.equal(LASER_PROFILES[5].sparks,0);
 fx.step(24);assert.equal(fx.animating,false);fx.reset();assert.equal(fx.stages.length,0);
});
test('six independent laser sound buffers are finite, distinct and loop-edge tapered',async()=>{
 const {laserSamples,LASER_CONTACT_SOUNDS}=await import('../src/laser-audio.ts');
 const kinds=['laser-beam',...Object.values(LASER_CONTACT_SOUNDS)];
 const data=kinds.map(k=>{let seed=19;return laserSamples(24000,k,()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;});});
 for(const pcm of data){assert.equal(pcm.length,38400);assert.equal(Math.abs(pcm[0]),0);assert.equal(Math.abs(pcm.at(-1)),0);assert(pcm.every(v=>Number.isFinite(v)&&Math.abs(v)<=.9));assert(pcm.some(v=>Math.abs(v)>.01));}
 for(let i=0;i<data.length;i++)for(let j=0;j<i;j++)assert.notDeepEqual(data[i],data[j]);
});

test('shotgun volley records exactly the eight screen impact coordinates, even on exposed material',()=>{
 const s=new ExtraState(),hits=[],material=[];
 s.pelletImpact=(x,y)=>{material.push({x,y});return {glass:false,after:4};};
 s.start('shotgun',195,250,1,390,844,(_kind,x,y)=>hits.push({x,y}));
 assert.equal(s.pelletHoles.length,0);assert.equal(hits.length,8);
 assert.deepEqual(s.shotgunVolley.impacts,hits);assert.deepEqual(material,hits);
 const p=shotgunMuzzlePose({x:195,y:250},844,0);
 assert.deepEqual(s.shotgunVolley.origin,{x:p.muzzleX,y:p.muzzleY});
 const saved=JSON.stringify(s.shotgunVolley);s.move(50,50);assert.equal(JSON.stringify(s.shotgunVolley),saved);
 for(const [i,hit] of hits.entries()){
  const segments=shotgunTracerSegments(s.shotgunVolley.origin,hit,(i*.61803398875)%1);
  assert(segments.length>=2&&segments.length<=3);
  assert.deepEqual(segments[0].start,[p.muzzleX,p.muzzleY]);
  assert(Math.hypot(segments.at(-1).end[0]-hit.x,segments.at(-1).end[1]-hit.y)<1e-9);
  for(let j=1;j<segments.length;j++)assert(Math.hypot(segments[j].start[0]-segments[j-1].end[0],segments[j].start[1]-segments[j-1].end[1])>0);
 }
 s.reset();assert.equal(s.shotgunVolley,undefined);
 s.start('shotgun',5,5,2,390,844,noop);assert.equal(s.shotgunVolley.impacts.length,8);s.start('laser',5,5,3,390,844,noop);assert.equal(s.shotgunVolley,undefined);
});

test('shotgun visual muzzle follows mirrored barrel center throughout recoil',()=>{
 for(const aim of [{x:80,y:240},{x:310,y:240},{x:190,y:800}])for(const age of [0,.016,.033,.065,.085,.16]){
  const p=shotgunMuzzlePose(aim,844,age),dx=p.muzzleX-p.x,dy=p.muzzleY-p.y;
  assert(Math.abs(dx*Math.cos(p.angle)+dy*Math.sin(p.angle))<1e-9);
  assert(Math.abs(-dx*Math.sin(p.angle)+dy*Math.cos(p.angle)+4.5*p.mirror)<1e-9);
  const parts=shotgunTracerSegments({x:p.muzzleX,y:p.muzzleY},aim,.42);
  assert.deepEqual(parts[0].start,[p.muzzleX,p.muzzleY]);
 }
});

test('shared gun impact smoke retains the original shotgun emission profile',()=>{
 assert.equal(GUN_IMPACT_SMOKE_COUNT,9);
 const make=values=>{let i=0;return makeExtraParticle(123,456,'smoke',()=>values[i++]);};
 const a=make([0,0,0]),b=make([.25,.999,.999]);
 assert.deepEqual(a,{x:123,y:456,vx:35,vy:-20,age:0,life:1.1,size:9,kind:'smoke'});
 assert(Math.abs(b.vx)<1e-9);assert(b.vy>139&&b.vy<140);assert(b.size>16.9&&b.size<17);assert.equal(b.life,1.1);
});

test('SMG impact smoke is half as opaque as shotgun at every age; other particles are unchanged',()=>{
 const p=makeExtraParticle(123,456,'smoke',()=>.5);
 for(const age of [0,.275,.55,.825,1.1,1.2]){
  const a={...p,age};const shotgun=extraParticleAlpha({...a,opacity:gunImpactSmokeOpacity('shotgun')});
  const smg=extraParticleAlpha({...a,opacity:gunImpactSmokeOpacity('smg')});
  assert.equal(shotgun,extraParticleAlpha(a));assert.equal(smg,shotgun*.5);
 }
 assert.equal(p.life,1.1);assert.equal(p.size,13);assert.equal(GUN_IMPACT_SMOKE_COUNT,9);
});

test('shotgun muzzle smoke is a separate cosmetic puff for each shot, using the SMG sprite',async()=>{
 const {SHOTGUN_MUZZLE_SMOKE_LIFE,MAX_SHOTGUN_MUZZLE_SMOKE}=await import('../src/extra-weapons.ts');
 const s=new ExtraState(),aim={x:150,y:250},h=844;
 assert.equal(s.muzzleSmokeStamps(0,h).length,0);
 s.start('shotgun',aim.x,aim.y,0,390,h,noop);
 const p=shotgunMuzzlePose(aim,h,0),[stamp]=s.muzzleSmokeStamps(0,h);
 assert.equal(stamp.kind,'smg-smoke');assert.equal(stamp.x,p.muzzleX);assert.equal(stamp.y,p.muzzleY);assert.equal(stamp.alpha,.22);assert.equal(stamp.w,24);assert.equal(stamp.h,24);assert.equal(stamp.growth,5);assert.equal(stamp.vx,Math.cos(p.angle)*25);assert.equal(stamp.vy,-35);assert.equal(stamp.accel,0);
 assert.equal(s.muzzleSmokeStamps(-.01,h).length,0);assert.equal(s.muzzleSmokeStamps(SHOTGUN_MUZZLE_SMOKE_LIFE,h).length,0);
 const [half]=s.muzzleSmokeStamps(.22,h*2);assert.equal(half.alpha,.11);assert.equal(half.y,p.muzzleY*2);assert.equal(half.age,.22);
 s.move(350,200);assert.deepEqual(s.muzzleSmokeStamps(0,h),[stamp]);
 s.start('shotgun',350,200,.1,390,h,noop);assert.equal(s.muzzleSmokeStamps(.1,h).length,2);assert(s.animating);
 s.step(.45,.05,390,h,noop);assert.equal(s.shotgunMuzzleSmoke.length,1);assert.equal(s.muzzleSmokeStamps(.45,h).length,1);
 s.step(.6,.05,390,h,noop);assert.equal(s.shotgunMuzzleSmoke.length,0);assert.equal(s.animating,true,'existing shell still animates');
 for(let i=0;i<MAX_SHOTGUN_MUZZLE_SMOKE+2;i++)s.start('shotgun',150,250,1+i*.001,390,h,noop);
 assert.equal(s.shotgunMuzzleSmoke.length,MAX_SHOTGUN_MUZZLE_SMOKE);s.clearShotgunMuzzleSmoke();assert.equal(s.muzzleSmokeStamps(1.05,h).length,0);
 s.start('shotgun',150,250,2,390,h,noop);s.start('laser',100,100,2.1,390,h,noop);assert.equal(s.shotgunMuzzleSmoke.length,0);
 s.start('shotgun',150,250,3,390,h,noop);s.reset();assert.equal(s.shotgunMuzzleSmoke.length,0);assert.equal(s.muzzleSmokeStamps(3,h).length,0);
});

test('shotgun cosmetic shell rotates with both game poses, stays independent and resets',async()=>{
 const {shotgunCase,shotgunCaseStamp,SHOTGUN_CASE_FX:k}=await import('../src/extra-weapons.ts');
 const diff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
 for(const h of [844,692,520])for(const x of [50,340]){
  const poses=[100,250,Math.max(150,h-210)].map(y=>shotgunMuzzlePose({x,y},h,0));
  const p=poses[0],a=shotgunCase(p,h,0,()=>.5);
  const stamp=shotgunCaseStamp(a,0,h);assert.equal(stamp.kind,'shotgun-case');assert.equal(stamp.w,k.length);assert.equal(stamp.h,k.height);assert.equal(stamp.alpha,1);
  assert(Math.abs(stamp.x-p.x-Math.cos(p.angle)*k.portX+Math.sin(p.angle)*k.portY*p.mirror)<1e-8);
  assert(Math.abs(stamp.y-p.y-Math.sin(p.angle)*k.portX-Math.cos(p.angle)*k.portY*p.mirror)<1e-8);
  for(const q of poses.slice(1)){
   const c=shotgunCase(q,h,0,()=>.5),delta=diff(q.angle,p.angle);
   assert(Math.abs(diff(Math.atan2(c.vy,c.vx),Math.atan2(a.vy,a.vx))-delta)<1e-8);
   assert(Math.abs(diff(Math.atan2(c.kickY,c.kickX),Math.atan2(a.kickY,a.kickX))-delta)<1e-8);
   assert(Math.abs(diff(c.angle,a.angle)-delta)<1e-8);
  }
  assert.equal(shotgunCaseStamp(a,-.01,h),undefined);assert.equal(shotgunCaseStamp(a,k.life,h),undefined);
 }
 const s=new ExtraState();let hits=0;
 s.start('shotgun',340,250,0,390,844,()=>hits++);assert.equal(hits,8);assert.equal(s.shotgunCaseEmitted,1);assert.equal(s.shotgunCases.length,1);
 const before=s.caseStamps(.05,844);assert.equal(before.length,1);s.move(50,100);s.stop();assert.deepEqual(s.caseStamps(.05,844),before);
 s.start('shotgun',50,250,.1,390,844,noop);assert.equal(s.shotgunCaseEmitted,2);assert.equal(s.shotgunCases.length,2);
 s.start('laser',100,100,.2,390,844,noop);s.stop();assert.equal(s.shotgunCases.length,2);
 s.step(2,.05,390,844,noop);assert.equal(s.shotgunCases.length,0);assert.equal(s.animating,false);
 s.start('shotgun',150,250,3,390,844,noop);s.reset();assert.equal(s.shotgunCaseEmitted,0);assert.equal(s.caseStamps(3,844).length,0);
});
test('shotgun guard is a filled ring with an independent trigger and complete wooden grip',async()=>{
 const {paintShotgun,SHOTGUN_ART_REV}=await import('../src/engine-native/tool-art.ts');
 const calls=[];const c=new Proxy({},{get:(_,key)=>key==='createLinearGradient'?()=>({addColorStop(){}}):(...args)=>calls.push([key,...args]),set:()=>true});
 paintShotgun(c);assert.equal(SHOTGUN_ART_REV,'shotgun-grip-v2');
 assert(calls.some(v=>v[0]==='fill'&&v[1]==='evenodd'));
 assert(calls.some(v=>v[0]==='quadraticCurveTo'&&v[1]===-104&&v[2]===15));
 assert(calls.some(v=>v[0]==='lineTo'&&v[1]===-137&&v[2]===27));
});

test('shotgun case landing cue is per volley, delayed, survives switching and clears on NEW',async()=>{
 const {shotgunCaseLandingDelay,SHOTGUN_CASE_FX:k}=await import('../src/extra-weapons.ts');
 const s=new ExtraState();let played=0,hits=0;const play=()=>played++;
 s.start('shotgun',340,250,0,390,844,()=>hits++);assert.equal(hits,8);
 const shell=s.shotgunCases[0],delay=shotgunCaseLandingDelay(shell);
 const y=t=>-shell.bottom+shell.kickY*(1-Math.exp(-t/k.kickTime))+shell.vy*t+k.gravity*t*t;
 assert(delay>=.45&&delay<3);assert(y(delay)>=k.length-1e-4);
 assert.equal(delay,shotgunCaseLandingDelay({...shell,vx:9000}));
 s.stop();s.start('laser',150,250,.01,390,844,noop);s.stop();
 s.step(delay-.001,.05,390,844,noop,play);assert.equal(played,0);
 s.step(delay,.001,390,844,noop,play);assert.equal(played,1);
 s.step(delay+.01,.01,390,844,noop,play);assert.equal(played,1);
 s.start('shotgun',50,250,4,390,844,noop);s.reset();
 s.step(6,.05,390,844,noop,play);assert.equal(played,1);
});
test('the four independent shotgun MP3 assets match the owner-approved samples and are separate from SMG',async()=>{
 const {SHOTGUN_CASE_FILES,SHOTGUN_CASE_AUDIO:c}=await import('../src/shotgun-audio.ts');
 const {SMG_CASE_FILES,SMG_CASE_AUDIO:m}=await import('../src/smg-case-audio.ts');
 const {readFileSync}=await import('node:fs');
 const {createHash}=await import('node:crypto');
 const expected=["2de3250e36bae24dbe36b923a6b1fa267c7f708e","95d121ca61807a473a35ada271644a91446c985b","51a83400a85185dc9c68220cc77fbdc8c1dffac9","62f2e5d76a13944f19ce55d34c6dd24452a24fe1"];
 assert.equal(c.variants,4);assert.equal(SHOTGUN_CASE_FILES.length,4);
 assert.equal(new Set([...SMG_CASE_FILES,...SHOTGUN_CASE_FILES]).size,8);
 assert(c.gainMin>m.gainMin&&c.gainMax>m.gainMax&&c.gainMax<.85);
 for(const [i,path] of SHOTGUN_CASE_FILES.entries()){
  assert(path.startsWith('audio/shotgun-case/')&&path.endsWith('.mp3'));
  const data=readFileSync(new URL('../public/'+path,import.meta.url));
  assert.equal(createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex'),expected[i]);assert(data.length>4096);
 }
});
