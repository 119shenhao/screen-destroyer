import type {ArtContext} from './gpu-vector.ts';
// Shared, fictional arcade visual effect. Draw at the local muzzle, +X forward.
const TAU=Math.PI*2;
function seeded(seed:number){let n=(seed*4294967295)>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
export function muzzleFlashAlpha(age:number,duration=.065){return age<0||age>=duration?0:1-age/duration;}
export function paintMuzzleFlash(ctx:ArtContext,age:number,seed:number,size=1,duration=.065){
 const alpha=muzzleFlashAlpha(age,duration);if(!alpha)return;
 const rng=seeded(seed),fade=alpha;ctx.save();ctx.scale(size,size);ctx.globalAlpha=fade;ctx.shadowColor='#ffac3c';ctx.shadowBlur=18;
   ctx.beginPath();for(let j=0;j<14;j++){const a=j*TAU/14,R=j%2?4+rng()*7:12+rng()*17;const x=Math.cos(a)*R*1.35+8,y=Math.sin(a)*R*.7;if(!j)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.closePath();ctx.fillStyle='#ffb33d';ctx.fill();ctx.shadowBlur=7;ctx.fillStyle='#fff8cb';ctx.beginPath();ctx.ellipse(8,0,13,5,0,0,TAU);ctx.fill();ctx.restore();
}

// Shotgun uses a forward-facing fictional visual fan instead of the SMG's
// symmetric star. Geometry is only a stylized game effect in local +X.
export const SHOTGUN_FLASH_DURATION=.085;
export function shotgunFlashRays(seed:number){
 const random=seeded(seed);
 return Array.from({length:9},(_,i)=>{
  const a=(i-4)*.135+(random()-.5)*.065;
  const length=(27+random()*19)*(1-.09*Math.abs(i-4));
  return {angle:a,length,width:2+random()*4};
 });
}
export function paintShotgunFlash(c:ArtContext,age:number,seed:number){
 const alpha=muzzleFlashAlpha(age,SHOTGUN_FLASH_DURATION);if(!alpha)return;
 c.save();c.globalAlpha=alpha;
 const rays=shotgunFlashRays(seed),lengthScale=.78+.22*Math.min(1,age/.018);
 for(const ray of rays){
  const x=Math.cos(ray.angle)*ray.length*lengthScale,y=Math.sin(ray.angle)*ray.length*lengthScale;
  c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(x*.38,y*.44-ray.width,x,y);c.quadraticCurveTo(x*.44,y*.55+ray.width,0,0);
  const g=c.createLinearGradient(0,0,x,y);g.addColorStop(0,'#fff8d0');g.addColorStop(.23,'#ffd06a');g.addColorStop(.62,'rgba(255,117,21,.87)');g.addColorStop(1,'rgba(255,72,8,0)');
  c.fillStyle=g;c.fill();
 }
 const core=c.createLinearGradient(0,0,36,0);core.addColorStop(0,'#ffffef');core.addColorStop(.42,'#fff1ac');core.addColorStop(1,'rgba(255,172,45,0)');
 c.fillStyle=core;c.beginPath();c.moveTo(0,-3.2);c.bezierCurveTo(9,-6,22,-3,36,0);c.bezierCurveTo(22,3,9,6,0,3.2);c.closePath();c.fill();c.restore();
}
