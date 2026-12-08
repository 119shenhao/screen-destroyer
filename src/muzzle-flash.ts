// Shared, fictional arcade visual effect. Draw at the local muzzle, +X forward.
const TAU=Math.PI*2;
function seeded(seed:number){let n=(seed*4294967295)>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
export function muzzleFlashAlpha(age:number,duration=.065){return age<0||age>=duration?0:1-age/duration;}
export function paintMuzzleFlash(ctx:CanvasRenderingContext2D,age:number,seed:number,size=1,duration=.065){
 const alpha=muzzleFlashAlpha(age,duration);if(!alpha)return;
 const rng=seeded(seed),fade=alpha;ctx.save();ctx.scale(size,size);ctx.globalAlpha=fade;ctx.shadowColor='#ffac3c';ctx.shadowBlur=18;
   ctx.beginPath();for(let j=0;j<14;j++){const a=j*TAU/14,R=j%2?4+rng()*7:12+rng()*17;const x=Math.cos(a)*R*1.35+8,y=Math.sin(a)*R*.7;if(!j)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.closePath();ctx.fillStyle='#ffb33d';ctx.fill();ctx.shadowBlur=7;ctx.fillStyle='#fff8cb';ctx.beginPath();ctx.ellipse(8,0,13,5,0,0,TAU);ctx.fill();ctx.restore();
}
