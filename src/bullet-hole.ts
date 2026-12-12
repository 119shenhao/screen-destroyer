// Shared fictional screen-glass mark. All coordinates are normalized to the game surface.
const TAU=Math.PI*2;
export type BulletHole={id:number;x:number;y:number;seed:number};
function seeded(seed:number){let n=(seed*4294967295)>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
export function paintBulletHole(ctx:CanvasRenderingContext2D,a:BulletHole,H:number){
  const rng=seeded(a.seed),x=a.x*390,y=a.y*H,rad=3.9+rng()*2.2;
  ctx.save();ctx.translate(x,y);ctx.lineJoin='round';ctx.lineCap='round';
  // Preserve the pinhole; use the same bright glass-highlight / offset shadow treatment as hammer fractures.
  const halo=ctx.createRadialGradient(0,0,rad*.5,0,0,rad*2.5);
  halo.addColorStop(0,'rgba(223,236,246,.42)');halo.addColorStop(.40,'rgba(220,238,250,.38)');halo.addColorStop(.78,'rgba(235,246,255,.13)');halo.addColorStop(1,'rgba(230,245,255,0)');
  ctx.fillStyle=halo;ctx.fillRect(-rad*3,-rad*3,rad*6,rad*6);
  const rays=9+Math.floor(rng()*5),points:{a:number;len:number;bend:number}[]=[];
  for(let j=0;j<rays;j++)points.push({a:j*TAU/rays+(rng()-.5)*.55,len:rad*(2.4+rng()*4.6),bend:(rng()-.5)*.30});
  type Point=[number,number];
  const polar=(a:number,r:number):Point=>[Math.cos(a)*r,Math.sin(a)*r];
  const path=(pts:Point[])=>{ctx.beginPath();ctx.moveTo(...pts[0]);for(let j=1;j<pts.length;j++)ctx.lineTo(...pts[j]);};
  // Same palette and offset as fracture.ts, with thinner shadows for the small shot marks.
  const crack=(pts:Point[],width:number,alpha:number)=>{
   ctx.save();ctx.translate(.65,.78);path(pts);ctx.strokeStyle='rgba(13,19,28,'+(alpha*.48)+')';ctx.lineWidth=width+.65;ctx.stroke();ctx.restore();
   path(pts);ctx.strokeStyle='rgba(242,249,255,'+alpha+')';ctx.lineWidth=width;ctx.stroke();
  };
  for(let k=0;k<2;k++){
   const r=rad*(1.7+k*.85);
   for(let j=0;j<rays;j++){
    if(rng()<.18)continue;
    const p=points[j],next=points[(j+1)%rays],u=polar(p.a,r*(.86+rng()*.26)),v=polar(next.a,r*(.86+rng()*.26));
    const mid:Point=[(u[0]+v[0])*.5+(rng()-.5)*2,(u[1]+v[1])*.5+(rng()-.5)*2];
    crack([u,mid,v],.35+rng()*.25,k?.52:.76);
   }
  }
  for(const p of points){
   const u=polar(p.a,rad),v=polar(p.a+p.bend,p.len*.55),tip=polar(p.a+p.bend*.25,p.len);
   crack([u,v],.65+rng()*.35,.82+rng()*.16);crack([v,tip],.35+rng()*.28,.52+rng()*.26);
   if(rng()<.40){const angle=p.a+p.bend+(rng()-.5)*1.5;const end:Point=[v[0]+Math.cos(angle)*rad*2,v[1]+Math.sin(angle)*rad*2];crack([v,end],.35,.56);}
  }
  ctx.beginPath();for(let j=0;j<14;j++){const theta=j*TAU/14,R=rad*(.83+rng()*.31);const px=Math.cos(theta)*R,py=Math.sin(theta)*R;if(j===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.closePath();
  const core=ctx.createRadialGradient(-rad*.15,-rad*.15,0,0,0,rad);core.addColorStop(0,'#050507');core.addColorStop(.72,'#08090b');core.addColorStop(1,'#25272c');
  ctx.fillStyle=core;ctx.fill();ctx.strokeStyle='rgba(197,206,221,.68)';ctx.lineWidth=.9;ctx.stroke();
  ctx.restore();
 }

// Shared jagged inner edge for the physical opening and the glass highlight.
export function aperture(a:BulletHole,H:number):[number,number][] {
 const random=seeded(a.seed),radius=3.9+random()*2.2;
 return Array.from({length:14},(_,i)=>{
  const angle=i*TAU/14,r=radius*(.83+random()*.31);
  return [a.x*390+Math.cos(angle)*r,a.y*H+Math.sin(angle)*r];
 });
}
