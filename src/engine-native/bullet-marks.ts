import {NativeShapes,ink,type Point} from './shapes.ts';
import {NativeLines} from './lines.ts';
import type {BulletHole} from '../bullet-hole.ts';
import type {NativeScene} from './scene.ts';
import {intersects,joinBounds,markTiles} from './geometry-chunks.ts';
import type {Bounds} from './renderer.ts';
const TAU=Math.PI*2;
function seeded(seed:number){let n=(seed*4294967295)>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
class BulletChunk{
 readonly halo:NativeShapes;readonly core:NativeShapes;readonly lines:NativeLines;readonly rim:NativeLines;bounds?:Bounds;count=0;
 constructor(gl:WebGL2RenderingContext){this.halo=new NativeShapes(gl);this.core=new NativeShapes(gl);this.lines=new NativeLines(gl);this.rim=new NativeLines(gl);}
 append(){return this.halo.retain(true)+this.lines.retain(true)+this.core.retain(true)+this.rim.retain(true);}
 seal(){this.halo.seal();this.lines.seal();this.core.seal();this.rim.seal();}
 dispose(){this.halo.dispose();this.lines.dispose();this.core.dispose();this.rim.dispose();}
}
// The two authoritative bullet arrays are append-only between repairs. Keep
// completed 24-impact chunks on GPU, release their growth mirrors, and draw
// only chunks intersecting the dirty composite rectangle.
export class BulletMarks{
 private host:NativeScene;private chunks:BulletChunk[]=[];private H=0;private count=0;private first?:BulletHole;private last?:BulletHole;private revision=0;
 constructor(host:NativeScene){this.host=host;}
 update(id:string,holes:readonly BulletHole[],h:number){
  const append=h===this.H&&holes.length>=this.count&&(!this.count||(holes[0]===this.first&&holes[this.count-1]===this.last));
  if(append&&holes.length===this.count)return;
  if(!append){for(const c of this.chunks)c.dispose();this.chunks.length=0;this.count=0;}
  const start=this.count,tiles=new Set<string>();let bytes=0,chunk:BulletChunk|undefined;
  this.H=h;
  for(let i=start;i<holes.length;i++){
   if(i%24===0){chunk=new BulletChunk(this.host.gl);this.chunks.push(chunk);}else chunk=this.chunks[this.chunks.length-1];
   const a=holes[i],r=seeded(a.seed),x=a.x*390,y=a.y*h,rad=3.9+r()*2.2,bounds={x:x-54,y:y-54,w:108,h:108};markTiles(tiles,bounds);chunk.bounds=joinBounds(chunk.bounds,bounds);
   chunk.halo.radial(x,y,rad*2.5,[[0,ink(0xdfecf6,.42)],[.2,ink(0xdfecf6,.42)],[.4,ink(0xdceefa,.38)],[.78,ink(0xebf6ff,.13)],[1,ink(0xe6f5ff,0)]],24);
   const rays=9+Math.floor(r()*5),points:{a:number;len:number;bend:number}[]=[];for(let j=0;j<rays;j++)points.push({a:j*TAU/rays+(r()-.5)*.55,len:rad*(2.4+r()*4.6),bend:(r()-.5)*.30});
   const lineBatch=chunk.lines,polar=(a:number,d:number):Point=>[x+Math.cos(a)*d,y+Math.sin(a)*d],crack=(pts:Point[],width:number,alpha:number)=>{lineBatch.path(pts,width+.65,ink(0x0d131c,alpha*.48),.65,.78);lineBatch.path(pts,width,ink(0xf2f9ff,alpha));};
   for(let k=0;k<2;k++){const R=rad*(1.7+k*.85);for(let j=0;j<rays;j++){if(r()<.18)continue;const p=points[j],next=points[(j+1)%rays],u=polar(p.a,R*(.86+r()*.26)),v=polar(next.a,R*(.86+r()*.26)),mid:Point=[(u[0]+v[0])*.5+(r()-.5)*2,(u[1]+v[1])*.5+(r()-.5)*2];crack([u,mid,v],.35+r()*.25,k?.52:.76);}}
   for(const p of points){const u=polar(p.a,rad),v=polar(p.a+p.bend,p.len*.55),tip=polar(p.a+p.bend*.25,p.len);crack([u,v],.65+r()*.35,.82+r()*.16);crack([v,tip],.35+r()*.28,.52+r()*.26);if(r()<.40){const angle=p.a+p.bend+(r()-.5)*1.5;crack([v,[v[0]+Math.cos(angle)*rad*2,v[1]+Math.sin(angle)*rad*2]],.35,.56);}}
   const core:Point[]=[];for(let j=0;j<14;j++)core.push(polar(j*TAU/14,rad*(.83+r()*.31)));chunk.core.radialPolygon(x,y,core,[[0,ink(0x050507)],[.72,ink(0x08090b)],[1,ink(0x25272c)]]);chunk.rim.path([...core,core[0]],.9,ink(0xc5cedd,.68));
   chunk.count++;if(chunk.count===24){bytes+=chunk.append();chunk.seal();chunk=undefined;}
  }
  if(chunk)bytes+=chunk.append();this.count=holes.length;this.first=holes[0];this.last=holes[holes.length-1];this.host.reportStaticWork(id,holes.length-start,bytes);
  this.host.setStaticPass(id,String(++this.revision),holes.length>0,(_gl,w)=>{const board=this.host.emptyBoard,region=this.host.staticRegion,live=region?this.chunks.filter(c=>c.bounds&&intersects(c.bounds,region)):this.chunks,pixel=390/w;for(const c of live)c.halo.drawRetained(390,this.H,board);for(const c of live)c.lines.drawRetained(390,this.H,pixel);for(const c of live)c.core.drawRetained(390,this.H,board);for(const c of live)c.rim.drawRetained(390,this.H,pixel);},append?tiles:undefined);
 }
}
