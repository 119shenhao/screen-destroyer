import type {Bug} from './bugs.ts';
import {traits,type Zone} from './creatures.ts';

export function shell(b:Bug){
 const d=traits(b);
 return d.shell+((d.curlShell??d.shell)-d.shell)*(b.curl??0);
}
// Follow moving appendages in the same local coordinate system as the atlas.
export function hitPose(b:Bug,k:number,z:Zone):Zone{
 const d=traits(b),[x,y,w,h]=z,stroke=(b.strike??0)/.18;
 if(d.sting&&k===d.zones.length-1)return [x+30*stroke,y+9*stroke,w,h];
 if(d.wings&&k>=9&&k<9+d.wings)return [x,y*(1+Math.sin(b.phase*3+k*.65)*.14),w,h];
 if(d.grip==='arms'&&(k===d.left[0]||k===d.right[0]))return [x+4*stroke,y,w+2*stroke,h];
 if(d.grip==='forceps'&&k>=9)return [x,y*(1-.7*stroke)+Math.sin(b.phase*.38)*1.6,w,h];
 if(d.id==='house_centipede'&&k>=3)return [x*1.22,y,w+Math.abs(x)*.25,h];
 return localPose(z,b);
}
export function localPose(z:Zone,b:Pick<Bug,'species'|'phase'|'curl'>):Zone{
 const d=traits(b);
 if(!d.segmented)return z;
 const [x,y,w,h]=z,c=b.curl??0,t=(x+18)/36;
 const wave=Math.sin(b.phase*.45+t*5);
 if(d.curlShell){
  const a=d.spiral?t*8.8-1.4:t*5.65-1.4,r=d.spiral?9.2-7.4*t:5.6;
  return [x*(1-c)+Math.cos(a)*r*c,y*(1-c)+Math.sin(a)*r*c,w*(1-.18*c),h*(1-.26*c)];
 }
 const soft=d.id==='slug';
 return [x*(1-c*.36)+wave*1.3,y+wave*(soft?.6:1.4)+Math.cos(t*5)*c*(soft?1:5),w,h*(1+c*.15)];
}
export function posture(b:Bug,dt:number,capacity:number){
 const d=traits(b);
 if(b.escape&&b.curl)b.curl=Math.max(0,b.curl-dt*3);
 if(b.dead||b.air||b.escape||b.emergence||b.electric?.stun||(b.cold??0)>.7)return;
 const danger=b.flee>0||b.mind?.state==='flee';
 if(d.jump){
  b.jumpWait=Math.max(0,(b.jumpWait??0)-dt);
  const legs=1-((b.damage?.[5]??0)+(b.damage?.[8]??0))/2;
  const power=capacity*legs;
  if(danger&&!b.held&&!b.jumpWait&&power>.35&&(b.wounds??0)<.6){
   const v=160*power;
   b.air={jump:true,z:0,vz:212*power,vx:v*Math.cos(b.escapeAngle??b.angle),vy:v*Math.sin(b.escapeAngle??b.angle),spin:0,roll:0,bounces:1};
   b.jumpWait=1.3/power;
  }
 }
 if(!d.segmented)return;
 b.curl=Math.min(1,Math.max(0,(b.curl??0)+dt*(danger?3.5*capacity:-1.7)));
 if(b.rollSpeed){
  b.angle+=b.rollSpeed*dt*.12;
  b.rollSpeed*=Math.exp(-dt*5);
  if(b.rollSpeed<1)b.rollSpeed=0;
 }
 if(d.id==='slug'){
  const trail=b.trail??=[];
  for(const p of trail)p.life-=dt;
  while(trail.length&&trail[0].life<=0)trail.shift();
  const p=trail[trail.length-1];
  if(!p||Math.hypot(p.x-b.x,p.y-b.y)>b.size*.1){
   if(trail.length>=18)trail.shift();
   trail.push({x:b.x,y:b.y,life:1.8});
  }
 }
}
