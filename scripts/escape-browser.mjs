// Run against the real Vite game. Force only individual probability draws
// and fixture geometry. All movement, damage, clipping and clocks are live.
export async function escapeChecks(page, reset, setFixture, waitData, checks) {
  await reset(page);
  await page.evaluate(() => {
    const f=window.infestationTest;
    window.rect=(id,x,y,X,Y)=>({id,depth:5,signature:[x,y,X,Y].join(':'),bounds:[x,y,X,Y],points:[[x,y],[X,y],[X,Y],[x,Y]]});
    f.setMaterial([window.rect('small',65,130,69,134),window.rect('wide',170,200,225,260)]);
  });
  await waitData(page,'outlets',2);
  await page.evaluate(async()=>{
    const {decide,chance}=await import('/src/bug-escape.ts');
    const {crawlCapacity,crawlDrive,hitBug}=await import('/src/bugs.ts');
    const {igniteBody}=await import('/src/bug-burn.ts');
    const f=window.infestationTest, s=f.getScene(), c=f.coverage();
    const verify=(ok,name)=>{if(!ok)throw Error(name);};
    const [b,other]=s.bugs;
    Object.assign(b,{x:95,y:230,decision:0,flee:0});
    Object.assign(other,{x:350,y:660,rest:100});
    const tick=()=>s.advance(.025,390,844,c);
    const until=(predicate,n=600)=>{while(!predicate()&&n-->0)tick();verify(predicate(),'state timeout '+JSON.stringify(b));};
    const roll=(p)=>decide(s.bugs,c,.01,1,crawlCapacity,()=>{throw Error('unexpected return');},()=>p);
    roll(.04);
    verify(b.escape?.state==='seeking'&&b.escape.outlet.x>150,'normal decision / tiny hole');
    const old=b.escape.outlet;
    f.setMaterial([window.rect('merged',140,175,250,280)]);
    c.sync(f.size().H);
    tick();
    verify(b.escape && b.escape.outlet!==old&&c.validRefuge(b.escape.outlet,18),'destroyed target replaced');
    f.setMaterial([window.rect('wide',170,200,225,260),window.rect('second',245,200,290,260)]);
    c.sync(f.size().H);
    tick();
    b.cold=1;const x=b.x;tick();verify(b.x===x&&!b.emergence,'freeze');
    b.cold=0;
    s.strike(b.x+52,b.y,()=>.5,4.5,'smg');
    verify(b.flee>0&&!b.air,'near gunshot');
    b.escape=undefined;b.rest=0;
    roll(.18);verify(b.escape?.state==='seeking','panic decision');
    const shockX=b.x+64;
    verify(!hitBug(b,shockX,b.y,13),'shock fixture must miss all body parts');
    s.strike(shockX,b.y,()=>.5,13,'hammer');
    verify(b.air&&!b.escape,'launch cancels seeking');
    while(b.air){tick();verify(!b.emergence,'airborne entry');}
    b.x=120;b.y=235;b.rest=0;b.decision=0;
    b.damage=[0,.16,0,1,0,0,0,0,0];
    b.injury={total:Infinity,remaining:Infinity,steer:0,nextTurn:.1,headless:false};
    const id=b.id, created=s.created, palette=b.palette, size=b.size;
    roll(.31);
    verify(b.escape&&chance(b,crawlCapacity(b))===.35,'injury decision');
    const before=[b.x,b.y],speed=crawlDrive(b);
    tick();verify(Math.hypot(b.x-before[0],b.y-before[1])<=speed*.025+.01,'injury speed');
    until(()=>b.escape?.state==='entering');
    until(()=>b.emergence.age/b.emergence.duration>.51);
    const e=b.emergence;
    verify(!hitBug(b,e.x-e.nx*8,e.y-e.ny*8,2)&&hitBug(b,e.x+e.nx*6,e.y+e.ny*6,4),'lip hit mask');
    until(()=>b.escape?.state==='hidden');
    verify(b.escape.remaining>=3&&b.escape.remaining<=10,'hide duration');
    verify(!s.strike(b.x,b.y)&&!s.field('laser',b.x,b.y,3,4)&&!s.electrocute(b.x,b.y)&&!s.blast(b.x,b.y),'underground isolation');
    until(()=>!!b.emergence);
    verify(s.bugs.includes(b)&&b.id===id&&b.damage[3]===1&&b.palette===palette&&b.size===size&&s.created===created,'same survivor');
    until(()=>!b.emergence);
    verify(b.rest>=3&&b.rest<=5,'return cooldown');
    const repeat=()=>{b.x=120;b.y=230;b.rest=0;b.decision=0;roll(.01);until(()=>b.escape?.state==='entering');};
    repeat();
    until(()=>b.escape?.state==='hidden');
    const first=b.escape.outlet;
    const exitAt=(value)=>{
      b.escape.remaining=0;
      decide(s.bugs,c,.01,1,crawlCapacity,(bug,x,y,a)=>s.exit(bug,x,y,a),()=>value);
      verify(!!b.emergence,'exit selected');
    };
    exitAt(.01);
    verify(Math.hypot(first.x-b.emergence.x,first.y-b.emergence.y)<1,'original exit');
    until(()=>!b.emergence);
    repeat();until(()=>b.escape?.state==='hidden');
    const second=b.escape.outlet;
    const choices=[.9];
    b.escape.remaining=0;
    decide(s.bugs,c,.01,1,crawlCapacity,(bug,x,y,a)=>s.exit(bug,x,y,a),()=>choices.shift()??(second.x<240?0:.999999));
    verify((second.x<240)!==(b.emergence.x<240),'alternate exit');
    until(()=>!b.emergence);
    repeat();
    b.burn=igniteBody(undefined,()=>1);b.thermal=.97;
    verify(chance(b,.25)===.15,'burn priority');
    until(()=>b.escape?.state==='hidden');
    const kills=s.squashed;
    until(()=>b.dead);
    verify(!s.bugs.includes(b)&&s.squashed===kills+1,'hidden fire death');
    const victim=s.place(120,230,390,844);
    victim.decision=0;roll(.01);
    until(()=>victim.escape?.state==='entering');
    until(()=>victim.emergence.age/victim.emergence.duration>.25);
    s.field('laser',victim.x,victim.y,12,4);
    verify(victim.dead&&!victim.emergence&&!victim.escape,'entry death');
    window.escapeVerify=verify;
  });
  checks('Normal, scared and injured seekers, tiny aperture, freeze and flight','Entry hit plane, lethal laser, same entity and cooldown','Hidden isolation and lethal ongoing burn');
  await reset(page);
  await setFixture(page,'island');
  await waitData(page,'round','infested');
  await page.evaluate(async()=>{
    const {decide}=await import('/src/bug-escape.ts');
    const {crawlCapacity}=await import('/src/bugs.ts');
    const f=window.infestationTest,s=f.getScene(),c=f.coverage(),verify=window.escapeVerify;
    // Keep the evacuation identity oracle independent of post-return predation.
    // The mixed endurance test separately requires real hostile attacks.
    const roster=[...(await import('/src/creatures.ts')).species.values()];
    while(s.bugs.length<100){
      const i=s.bugs.length;
      s.spawn(390,844,{source:'scene',species:roster[i%roster.length],band:i%5});
    }
    verify(new Set(s.bugs.map(b=>b.species.id)).size===9,'mixed evacuation roster');
    for(const b of s.bugs)Object.assign(b,{x:145,y:415,decision:0,rest:0,team:"refuge"});
    decide(s.bugs,c,.01,1,crawlCapacity,()=>{},()=>.02);
    verify(s.population.seeking===25,'reservation limit');
    for(let i=0;i<300&&s.population.hidden<25;i++)s.advance(.025,390,844,c);
    const hidden=s.bugs.filter(b=>b.escape?.state==='hidden');
    verify(hidden.length>5&&hidden.every(b=>Math.hypot(b.escape.outlet.x-195,b.escape.outlet.y-422)<2),'island refuge');
    window.survivors=hidden;
    window.baseCreated=s.created;
  });
  await setFixture(page,'filled');
  await waitData(page,'round','cleanup');
  await page.evaluate(()=>{
    const s=window.infestationTest.getScene();
    window.escapeVerify(s.population.forced>0&&!s.population.seeking&&!s.population.entering,'final queue');
    window.cleanupCreated=s.created;
  });
  await page.waitForFunction(()=>!window.infestationTest.getScene().population.hidden);
  await page.evaluate(()=>{
    const s=window.infestationTest.getScene();
    window.escapeVerify(s.created===window.cleanupCreated,'birth during evacuation');
    window.escapeVerify(window.survivors.every(b=>s.bugs.includes(b)&&!b.dead),'lost returning individual');
    window.escapeVerify(!s.population.entering&&!s.population.seeking,'new seeker during evacuation');
    window.escapeVerify(document.querySelector('#round-complete').hidden,'early completion');
    window.escapeVerify(s.bugs.some(b=>b.emergence&&Math.hypot(b.emergence.x-195,b.emergence.y-422)<2),'last edge');
  });
  await reset(page);
  await page.evaluate(()=>{
    const s=window.infestationTest.getScene();
    window.escapeVerify(s.created===2&&!s.population.hidden&&!s.population.forced&&s.bugs.every(b=>!b.escape&&!b.emergence),'clean reset');
  });
  checks('100 insects reserve real board edges, staggered forced return without births or early win, NEW');
}
