import {NativeShapes,ink,type Point} from './shapes.ts';
import {NativeLines} from './lines.ts';
import type {BulletHole} from '../bullet-hole.ts';
import type {NativeScene} from './scene.ts';
const TAU=Math.PI*2;
function seeded(seed:number){let n=(seed*4294967295)>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
export class BulletMarks{
 private host:NativeScene;private halo:NativeShapes;private core:NativeShapes;private lines:NativeLines;private rim:NativeLines;private H=0;private signature='';private previous:BulletHole[]=[];
 constructor(host:NativeScene){this.host=host;this.halo=new NativeShapes(host.gl);this.core=new NativeShapes(host.gl);this.lines=new NativeLines(host.gl);this.rim=new NativeLines(host.gl);}
 update(id:string,holes:readonly BulletHole[],h:number){const key=holes.length+':'+h+':'+(holes[holes.length-1]?.seed??0);if(key===this.signature&&holes.length===this.previous.length&&(!holes.length||holes[holes.length-1]===this.previous[holes.length-1]))return;const append=h===this.H&&holes.length>=this.previous.length&&this.previous.every((p,i)=>holes[i]===p),start=append?this.previous.length:0;this.signature=key;this.H=h;const tiles=new Set<string>();
  if(!append){this.halo.retain();this.lines.retain();this.core.retain();this.rim.retain();}
  for(let i=start;i<holes.length;i++){const a=holes[i];const r=seeded(a.seed),x=a.x*390,y=a.y*h,rad=3.9+r()*2.2;for(let tx=Math.floor((x-54)/64);tx<=Math.floor((x+54)/64);tx++)for(let ty=Math.floor((y-54)/64);ty<=Math.floor((y+54)/64);ty++)tiles.add(tx+':'+ty);
   this.halo.radial(x,y,rad*2.5,[[0,ink(0xdfecf6,.42)],[.2,ink(0xdfecf6,.42)],[.4,ink(0xdceefa,.38)],[.78,ink(0xebf6ff,.13)],[1,ink(0xe6f5ff,0)]],24);
   const rays=9+Math.floor(r()*5),points:{a:number;len:number;bend:number}[]=[];for(let j=0;j<rays;j++)points.push({a:j*TAU/rays+(r()-.5)*.55,len:rad*(2.4+r()*4.6),bend:(r()-.5)*.30});
   const polar=(a:number,d:number):Point=>[x+Math.cos(a)*d,y+Math.sin(a)*d],crack=(pts:Point[],width:number,alpha:number)=>{this.lines.path(pts,width+.65,ink(0x0d131c,alpha*.48),.65,.78);this.lines.path(pts,width,ink(0xf2f9ff,alpha));};
   for(let k=0;k<2;k++){const R=rad*(1.7+k*.85);for(let j=0;j<rays;j++){if(r()<.18)continue;const p=points[j],next=points[(j+1)%rays],u=polar(p.a,R*(.86+r()*.26)),v=polar(next.a,R*(.86+r()*.26)),mid:Point=[(u[0]+v[0])*.5+(r()-.5)*2,(u[1]+v[1])*.5+(r()-.5)*2];crack([u,mid,v],.35+r()*.25,k?.52:.76);}}
   for(const p of points){const u=polar(p.a,rad),v=polar(p.a+p.bend,p.len*.55),tip=polar(p.a+p.bend*.25,p.len);crack([u,v],.65+r()*.35,.82+r()*.16);crack([v,tip],.35+r()*.28,.52+r()*.26);if(r()<.40){const angle=p.a+p.bend+(r()-.5)*1.5;crack([v,[v[0]+Math.cos(angle)*rad*2,v[1]+Math.sin(angle)*rad*2]],.35,.56);}}
   const core:Point[]=[];for(let j=0;j<14;j++)core.push(polar(j*TAU/14,rad*(.83+r()*.31)));this.core.radialPolygon(x,y,core,[[0,ink(0x050507)],[.72,ink(0x08090b)],[1,ink(0x25272c)]]);this.rim.path([...core,core[0]],.9,ink(0xc5cedd,.68));
  }
  const bytes=this.halo.retain(true)+this.lines.retain(true)+this.core.retain(true)+this.rim.retain(true);if(!append)this.previous.length=0;for(let i=start;i<holes.length;i++)this.previous.push(holes[i]);this.host.reportStaticWork(id,holes.length-start,bytes);this.host.setStaticPass(id,key,holes.length>0,(_gl,w)=>{const dummy=this.host.emptyBoard;this.halo.drawRetained(390,this.H,dummy);this.lines.drawRetained(390,this.H,390/w);this.core.drawRetained(390,this.H,dummy);this.rim.drawRetained(390,this.H,390/w);},append?tiles:undefined);
 }
}
