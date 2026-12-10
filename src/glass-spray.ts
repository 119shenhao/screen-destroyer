import type {ArtContext} from './gpu-vector.ts';
// Shared mobile-visible glass flecks; screen-space effects only.
const TAU=Math.PI*2;
export function glassFleck(kind:'drill'|'smg',scale:number,index:number,count:number,phase:number,random:()=>number=Math.random){
 const drill=kind==='drill',a=phase+TAU*(index+(random()-.5)*.6)/count;
 const speed=(drill?250+random()*135:270+random()*165)*scale;
 return {vx:Math.cos(a)*speed,vy:Math.sin(a)*speed-(drill?18:32)*scale,
  size:(drill?1.25+random()*2.05:1.4+random()*2.25)*scale,
  angle:random()*TAU,spin:(random()-.5)*28,life:.42+random()*.23};
}
export function glassAlpha(age:number,life:number){
 return Math.max(0,Math.min(1,(life-age)/(life*.48)));
}
export function paintGlassFleck(g:ArtContext,size:number){
 g.beginPath();g.moveTo(-size,0);g.lineTo(size,-size*.5);g.lineTo(size*.4,size);g.closePath();
 g.fillStyle='#e4f5ff';g.fill();
 g.strokeStyle='rgba(32,53,72,.75)';g.lineWidth=Math.max(.55,size*.24);g.stroke();
 g.beginPath();g.moveTo(-size,0);g.lineTo(size,-size*.5);g.strokeStyle='#ffffff';g.lineWidth=Math.max(.55,size*.25);g.stroke();
}
