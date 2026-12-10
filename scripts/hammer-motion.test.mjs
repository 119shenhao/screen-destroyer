import test from 'node:test';import assert from 'node:assert/strict';
import {hammerSwing,hammerIdle,hammerPoint,hammerDownstroke,hammerTrail,HAMMER_ARC_DEGREES,HAMMER_FACE,HAMMER_GRIP,HAMMER_CONTACT,HAMMER_HOLD,HAMMER_REBOUND,HAMMER_RECOVER} from '../src/hammer-motion.ts';
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
test('steel face lands at tap on both sides, grip never occupies target',()=>{
 for(const [W,H] of [[390,844],[390,300],[320,568],[768,1024]])for(const x of [W*.1,W*.5,W*.9])for(const y of [H*.12,H*.5,H*.88]){
  const p=hammerSwing(x,y,W,H,HAMMER_CONTACT,HAMMER_CONTACT);
  assert.equal(p.phase,'contact');assert(distance(hammerPoint(p,HAMMER_FACE),[x,y])<1e-8);
  assert(distance(hammerPoint(p,HAMMER_GRIP),[x,y])>45);
  assert.equal(p.sx<0,x>W*.68);
  const shaft=hammerPoint(p,[55,0]);assert(distance(shaft,[x,y])>25);
 }
});
test('hammer rotates around grip with accelerating final downstroke and visible rebound',()=>{
 for(const x of [100,330]){
  const pose=t=>hammerSwing(x,320,390,844,t,HAMMER_CONTACT);
  const start=pose(0),mid=pose(HAMMER_CONTACT*.5),late=pose(HAMMER_CONTACT*.75),hit=pose(HAMMER_CONTACT),bounce=pose(HAMMER_CONTACT+HAMMER_HOLD+HAMMER_REBOUND*.5);
  const f=p=>hammerPoint(p,HAMMER_FACE),g=p=>hammerPoint(p,HAMMER_GRIP);
  // A full 120-degree arc passes its apex before descending; measure angular
  // acceleration directly rather than incorrectly requiring monotonic Y.
  const delta=(a,b)=>Math.abs(a.angle-b.angle);
  assert(delta(start,mid)<delta(mid,late)&&delta(mid,late)<delta(late,hit));
  assert(f(mid)[1]<f(hit)[1]&&f(late)[1]<f(hit)[1]);
  assert(distance(f(late),f(hit))>distance(f(start),f(mid)));
  assert(Math.abs(g(start)[0]-g(hit)[0])<1e-8&&Math.abs(g(mid)[0]-g(hit)[0])<1e-8);
  assert(g(start)[1]<g(mid)[1]&&g(mid)[1]<g(hit)[1]);
  assert(f(bounce)[1]<f(hit)[1]-15);assert.equal(bounce.phase,'rebound');
  assert.equal(pose(HAMMER_CONTACT+HAMMER_HOLD+HAMMER_REBOUND+HAMMER_RECOVER+.001).phase,'idle');
 }
});
test('late callback preserves contact phase and pins steel face for a visible hold',()=>{
 const start=hammerSwing(100,320,390,844,.18,-1);assert.equal(start.phase,'strike');
 const late=hammerSwing(100,320,390,844,.184,.18);assert.equal(late.phase,'contact');assert(distance(hammerPoint(late,HAMMER_FACE),[100,320])<1e-8);
});

test('fast hammer completes strike and recovery within a quarter second',()=>{assert.equal(HAMMER_CONTACT,.045);assert(HAMMER_CONTACT+HAMMER_HOLD+HAMMER_REBOUND+HAMMER_RECOVER<.27);});

test('hammer is completely invisible before a swing and after recovery',()=>{assert.equal(hammerIdle(390,844).alpha,0);assert.equal(hammerSwing(100,300,390,844,-1,-1).alpha,0);assert.equal(hammerSwing(100,300,390,844,.5,HAMMER_CONTACT).alpha,0);});

test('45ms downstroke accelerates throughout and covers most of the arc near contact',()=>{assert.equal(hammerDownstroke(0),0);assert.equal(hammerDownstroke(1),1);const q=[0,.25,.5,.75,1].map(hammerDownstroke),segments=q.slice(1).map((v,i)=>v-q[i]);for(let i=1;i<segments.length;i++)assert(segments[i]>segments[i-1]);assert(q[2]<.2);assert(segments[3]>.5);});

test('wider swing and subtle head-only incoming trail maintain exact impact point',()=>{for(const x of [100,330]){const W=390,H=844,y=320,C=HAMMER_CONTACT;const start=hammerSwing(x,y,W,H,0,C),hit=hammerSwing(x,y,W,H,C,C);assert.equal(HAMMER_ARC_DEGREES,120);assert(Math.abs(Math.abs(start.angle-hit.angle)-2*Math.PI/3)<1e-10);assert(hammerPoint(start,HAMMER_FACE)[1]<y-65);assert(distance(hammerPoint(hit,HAMMER_FACE),[x,y])<1e-8);assert.equal(hammerTrail(x,y,W,H,C*.4,C).length,0);const trails=hammerTrail(x,y,W,H,C,C);assert.equal(trails.length,2);for(const p of trails){assert(p.alpha>0&&p.alpha<=.15);assert(hammerPoint(p,HAMMER_FACE)[1]<y);assert(distance(hammerPoint(p,HAMMER_FACE),[x,y])<55);}assert.equal(hammerTrail(x,y,W,H,C+.017,C).length,0);assert.equal(hammerTrail(x,y,W,H,C+HAMMER_HOLD+.03,C).length,0);}});

test('120 degree sweep in 45ms has the requested angular velocity and acceleration',()=>{const p=u=>hammerSwing(120,320,390,844,u*HAMMER_CONTACT,HAMMER_CONTACT);const deg=180/Math.PI;assert(Math.abs(Math.abs(p(0).angle-p(1).angle)*deg-120)<1e-8);const first=Math.abs(p(0).angle-p(.25).angle)*deg/.01125,last=Math.abs(p(.75).angle-p(1).angle)*deg/.01125;assert(last>first*10);assert(last>5800);assert.equal(HAMMER_CONTACT,.045);});
