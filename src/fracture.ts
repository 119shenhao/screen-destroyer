import {nativeScene} from './engine-native/scene.ts';
import {NativeShapes,ink} from './engine-native/shapes.ts';
import {NativeLines} from './engine-native/lines.ts';
import type {Damage} from './damage';
import {markTiles} from './engine-native/geometry-chunks.ts';

type Point=[number,number];
function random(seed:number){
 let state=(Math.floor(seed*1000003)>>>0)||1;
 return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
}
const point=(a:number,r:number):Point=>[Math.cos(a)*r,Math.sin(a)*r];
const TAU=Math.PI*2;
function interpolate(ray:Point[],t:number):Point{
 const f=Math.max(0,Math.min(ray.length-1,t*(ray.length-1)));const i=Math.min(ray.length-2,Math.floor(f));const k=f-i;
 return [ray[i][0]*(1-k)+ray[i+1][0]*k,ray[i][1]*(1-k)+ray[i+1][1]*k];
}
function impact(shapes:NativeShapes,lines:NativeLines,x:number,y:number,n:number,seed:number,flush:()=>void,first=1){
 const world=(p:Point[]):Point[]=>p.map(q=>[q[0]+x,q[1]+y]);
 const crack=(pts:Point[],width:number,alpha:number)=>{const p=world(pts);lines.path(p,width+1,ink(0x0d131c,alpha*.75),.65,.78);lines.path(p,width,ink(0xf2f9ff,alpha));};
 // Each hit adds a seeded layer. Existing fractures never change direction or disappear.
 for(let level=first;level<=n;level++){
  const rng=random(seed+level*91.73);
  const range=level===1?146:Math.min(245,112+level*19);
  const count=level===1?16:5+(level%3);
  const rays:Point[][]=[];
  const shift=rng()*TAU;
  for(let j=0;j<count;j++){
   const a=shift+(j+(rng()-.5)*.85)*TAU/count;
   const reach=range*(.32+rng()*.86)*(j%5===0?1.35:1);
   const segments=6+Math.floor(rng()*5),pts:Point[]=[point(a,2+rng()*4)];
   let angle=a;
   for(let k=1;k<=segments;k++){
    angle+=(rng()-.5)*.19;
    pts.push(point(angle,reach*k/segments));
   }
   rays.push(pts);
  }
  // Irregular small facets catch light differently; keep the underlying wallpaper visible.
  if(level<=3){
   for(let j=0;j<count;j++){
    const a=rays[j],b=rays[(j+1)%count];
    for(let k=0;k<5;k++){
     const t=.035+k*.095+rng()*.025,u=t+.045+rng()*.07;
     if(rng()<.32)continue;
     const poly=[interpolate(a,t),interpolate(b,t*(.8+rng()*.4)),interpolate(b,u),interpolate(a,u)];
     const pts=world(poly),color=rng()<.5?ink(0xd8efff,.12):ink(0x0a111a,.16);shapes.polygon(pts.reduce((s,p)=>s+p[0],0)/4,pts.reduce((s,p)=>s+p[1],0)/4,pts,color);
    }
   }
  }
  for(let j=0;j<count;j++){
   const ray=rays[j],other=rays[(j+1)%count];
   // Thick inner fracture, then fine jagged continuation to a long tapered tip.
   const width=level===1? .62+rng()*.52:.35+rng()*.49;
   crack(ray.slice(0,Math.ceil(ray.length*.62)),width,.62+rng()*.30);
   crack(ray.slice(Math.ceil(ray.length*.62)-1),width*.48,.36+rng()*.30);
   for(let k=1;k<ray.length-1;k++){
    if(rng()<.30)continue;
    const root=ray[k],prior=ray[k-1],a=Math.atan2(root[1]-prior[1],root[0]-prior[0]);
    const b=a+(rng()<.5?-1:1)*(.38+rng()*.95),len=(8+rng()*29)*(1-k/ray.length*.65);
    const tip:Point=[root[0]+Math.cos(b)*len,root[1]+Math.sin(b)*len];
    const mid:Point=[(root[0]+tip[0])*.5+(rng()-.5)*6,(root[1]+tip[1])*.5+(rng()-.5)*6];
    crack([root,mid,tip],.23+rng()*.24,.34+rng()*.31);
   }
   // Crosslinks meet the actual radial paths, rather than forming identical circular rings.
   const rings=level===1?7:4;
   for(let k=0;k<rings;k++){
    if(rng()<.23)continue;
    const t=.045+k*(level===1?.106:.15)+rng()*.048;
    const u=interpolate(ray,t),v=interpolate(other,t*(.76+rng()*.43));
    const mid:Point=[(u[0]+v[0])*.5+(rng()-.5)*10,(u[1]+v[1])*.5+(rng()-.5)*10];
    crack([u,mid,v],.3+rng()*.42,.42+rng()*.42);
   }
  }
  // Dense tiny crushed-glass veins and glitter around the contact point.
  const core=11+Math.min(level,5)*3;
  for(let k=0;k<(level===1?52:23);k++){
   const a=rng()*TAU,r=3+rng()*core,b=a+(rng()-.5)*1.15;
   const u=point(a,r),v=point(b,r+2+rng()*13),m:Point=[(u[0]+v[0])*.5+(rng()-.5)*3,(u[1]+v[1])*.5+(rng()-.5)*3];
   crack([u,m,v],.24+rng()*.42,.45+rng()*.43);
   if(rng()<.42)shapes.rect(x+u[0],y+u[1],.6+rng()*1.2,.6+rng(),ink(0xf5fbff,.65));
  }
  flush();
 }
}
export function fractureOverlay(screen:HTMLCanvasElement){
 const layer=document.createElement('canvas');layer.id='fracture-overlay';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';screen.after(layer);
 const host=nativeScene(screen),gl=host.gl;let reset=-1,W=0,H=0,tex:WebGLTexture|undefined,fbo:WebGLFramebuffer|undefined,shapes:NativeShapes|undefined,lines:NativeLines|undefined;const painted=new Map<number,number>();
 layer.width=layer.height=1;layer.dataset.renderer='native-fractures';
 return (d:Damage,w:number,h:number)=>{
  const resized=W!==w||H!==h||!tex,full=resized||reset!==d.resetRevision;
  if(!full&&!d.glassDirty.size)return;W=w;H=h;reset=d.resetRevision;
  if(!d.glassSites.length){if(tex)gl.deleteTexture(tex);if(fbo)gl.deleteFramebuffer(fbo);tex=undefined;fbo=undefined;painted.clear();d.glassDirty.clear();host.setStaticPass(layer.id,String(reset),false,()=>{});return;}
  tex??=gl.createTexture()!;fbo??=gl.createFramebuffer()!;shapes??=new NativeShapes(gl);lines??=new NativeLines(gl);
  // The attachment is stable across impacts. Checking completeness on
  // every blast can stall the CPU on earlier GPU work.
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  if(resized){
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);W=H=0;
    throw Error('fracture target incomplete');
   }
  }
  const hh=h/w*390;gl.viewport(0,0,w,h);gl.disable(gl.SCISSOR_TEST);if(full){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);painted.clear();}
  let bytes=0,levels=0;const tiles=new Set<string>();
  const flush=()=>{bytes+=shapes!.draw(390,hh,host.emptyBoard);bytes+=lines!.draw(390,hh,390/w);};
  for(const p of full?d.glassSites:d.glassDirty){const first=(painted.get(p.id)??0)+1;if(first>p.levels)continue;const x=p.x*390,y=p.y*hh;impact(shapes,lines,x,y,p.levels,p.seed,flush,first);painted.set(p.id,p.levels);levels+=p.levels-first+1;markTiles(tiles,{x:x-420,y:y-420,w:840,h:840});}
  // Removed glass is obscured by the canonical material surface at composition
  // time. Do not erase stored fractures; they must survive later hits and resize.
  d.glassDirty.clear();gl.bindFramebuffer(gl.FRAMEBUFFER,null);const image=tex;host.reportStaticWork(layer.id,levels,bytes);host.setStaticPass(layer.id,d.revision+':'+w+':'+h,true,()=>host.drawRetainedImage(image!),full?undefined:tiles);
 };
}
