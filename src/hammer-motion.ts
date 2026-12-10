// Hammer art coordinates: the lower steel face strikes, never the wooden shaft.
// Motion is constructed around the grip and transformed exactly as ModelBatch.
export const HAMMER_CONTACT_MS=45;
export const HAMMER_CONTACT=HAMMER_CONTACT_MS/1000;
export const HAMMER_HOLD=.024;
export const HAMMER_REBOUND=.075;
export const HAMMER_RECOVER=.095;
export const HAMMER_FACE=[-3,25.5] as const;
export const HAMMER_GRIP=[94,0] as const;
export const HAMMER_ARC_DEGREES=120;
const CONTACT_ANGLE=.49,RAISED_ANGLE=CONTACT_ANGLE+HAMMER_ARC_DEGREES*Math.PI/180;
type Point=readonly [number,number];
export type HammerPose={x:number;y:number;angle:number;sx:number;sy:number;alpha:number;phase:'raised'|'strike'|'contact'|'rebound'|'recover'|'idle'};
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const easeOut=(x:number)=>1-(1-x)*(1-x);
// Slow initial movement, then a strongly accelerating terminal strike.
// Keep a small initial velocity so short, 45ms swings are not visually static.
export function hammerDownstroke(u:number){const x=clamp(u);return .10*x+.90*Math.pow(x,3.1);}
function rotate(p:Point,a:number,sx:number,sy:number):[number,number]{const c=Math.cos(a),s=Math.sin(a),x=p[0]*sx,y=p[1]*sy;return [c*x-s*y,s*x+c*y];}
export function hammerPoint(p:HammerPose,point:Point):[number,number]{const [x,y]=rotate(point,p.angle,p.sx,p.sy);return [p.x+x,p.y+y];}
export function hammerIdle(W:number,H:number):HammerPose{
 return {x:0,y:0,angle:0,sx:1,sy:1,alpha:0,phase:'idle'};
}
// Input provides the real contact timestamp; a slow frame must not visually
// strike before the scheduled damage callback has actually run.
export function hammerSwing(x:number,y:number,W:number,H:number,age:number,contactAge:number):HammerPose{
 const base=Math.min(1,H/350,W/240);
 const m=x>W*.68?-1:1;
 const a0=CONTACT_ANGLE*m;
 const faceDelta:Point=[HAMMER_FACE[0]-HAMMER_GRIP[0],HAMMER_FACE[1]-HAMMER_GRIP[1]];
 const [dx,dy]=rotate(faceDelta,a0,base*m,base);
 const gx=x-dx,gy=y-dy;
 const pivot=(angle:number,k:number,alpha:number,phase:HammerPose['phase'],lift=0,side=0):HammerPose=>{
  const sx=k*m,sy=k,a=angle*m,[rx,ry]=rotate(HAMMER_GRIP,a,sx,sy);
  return {x:gx+side*m-rx,y:gy-lift-ry,angle:a,sx,sy,alpha,phase};
 };
 if(age<0)return hammerIdle(W,H);
 if(contactAge<0||age<contactAge){
  const u=clamp(age/HAMMER_CONTACT),travel=hammerDownstroke(u),a=RAISED_ANGLE+(CONTACT_ANGLE-RAISED_ANGLE)*travel;
  // The wide arc begins further behind the grip, with a little more wrist
  // lift to keep the head raised. The actual contact point remains exact.
  return pivot(a,base*(1+.08*(1-u)),1,u<.28?'raised':'strike',30*base*(1-travel));
 }
 const since=age-contactAge;
 if(since<=HAMMER_HOLD)return pivot(CONTACT_ANGLE,base,1,'contact');
 const r=since-HAMMER_HOLD;
 if(r<HAMMER_REBOUND){const u=easeOut(r/HAMMER_REBOUND);return pivot(CONTACT_ANGLE+.58*u,base*(1+.025*u),1,'rebound',8*base*u);}
 const v=(r-HAMMER_REBOUND)/HAMMER_RECOVER;
 if(v>=1)return hammerIdle(W,H);
 const u=clamp(v);return pivot(CONTACT_ANGLE+.58+.12*u,base*(1+.025*(1-u)),1-u*u,'recover',base*(8+20*u),base*12*u);
}

// Sample two very recent head poses on the exact incoming arc. At the first
// rendered contact frame retain a short incoming smear even on 60Hz phones.
// Never trail the handle, the rebound, or the idle model.
export function hammerTrail(x:number,y:number,W:number,H:number,age:number,contactAge:number):HammerPose[]{
 let end:number,fade=1;
 if(contactAge>=0&&age>=contactAge){const since=age-contactAge;if(since>=.016)return [];end=HAMMER_CONTACT;fade=1-since/.016;}
 else {if(age<HAMMER_CONTACT*.58||age>HAMMER_CONTACT+.008)return [];end=Math.min(age,HAMMER_CONTACT);fade=clamp((end/HAMMER_CONTACT-.58)/.25);}
 const out:HammerPose[]=[];
 for(const [lag,opacity] of [[.0038,.075],[.002,.145]]){const p=hammerSwing(x,y,W,H,Math.max(0,end-lag),-1);out.push({...p,alpha:opacity*fade});}
 return out;
}
