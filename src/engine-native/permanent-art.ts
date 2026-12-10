import {NativeShapes,ink,type Point,type Ink} from './shapes.ts';
import {NativeLines} from './lines.ts';
import type {NativeScene} from './scene.ts';
import {GeometryChunks,intersects} from './geometry-chunks.ts';
import type {Bounds} from './renderer.ts';
import type {Bore} from '../drill.ts';
import type {Cut} from '../saw.ts';
const TAU=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v));
const rng=(seed:number)=>{let n=(seed*4294967295)>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};};
const mix=(a:Ink,b:Ink,u:number):Ink=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u,a[3]+(b[3]-a[3])*u];
const ramp=(u:number,colors:readonly Ink[])=>{const f=clamp(u)*(colors.length-1),i=Math.min(colors.length-2,Math.floor(f));return mix(colors[i],colors[i+1],f-i);};
class Art{
 readonly bg:NativeShapes;readonly lines:NativeLines;readonly core:NativeShapes;readonly detail:NativeLines;readonly top:NativeShapes;readonly finish:NativeLines;
 constructor(gl:WebGL2RenderingContext){this.bg=new NativeShapes(gl);this.lines=new NativeLines(gl);this.core=new NativeShapes(gl);this.detail=new NativeLines(gl);this.top=new NativeShapes(gl);this.finish=new NativeLines(gl);}
 retain(){return this.bg.retain()+this.lines.retain()+this.core.retain()+this.detail.retain()+this.finish.retain()+this.top.retain();}
 dispose(){this.bg.dispose();this.lines.dispose();this.core.dispose();this.detail.dispose();this.finish.dispose();this.top.dispose();}
 draw(host:NativeScene,w:number,h:number){const b=host.emptyBoard;this.bg.drawRetained(390,h,b);this.lines.drawRetained(390,h,390/w);this.core.drawRetained(390,h,b);this.detail.drawRetained(390,h,390/w);this.top.drawRetained(390,h,b);}
}
type Entry={chunks:GeometryChunks<Art>;fault?:Art;faultKey:string;hasFault:boolean};
const cache=new WeakMap<NativeScene,Map<string,Entry>>();
function entry(host:NativeScene,id:string){let m=cache.get(host);if(!m){m=new Map();cache.set(host,m);}let e=m.get(id);if(!e){e={chunks:new GeometryChunks<Art>(),faultKey:'',hasFault:false};m.set(id,e);}return e;}
function area(x:number,y:number,r:number):Bounds{return {x:x-r,y:y-r,w:2*r,h:2*r};}
function drawEntry(host:NativeScene,e:Entry,w:number,H:number){const board=host.emptyBoard,items=e.chunks.chunks,region=host.staticRegion,pixel=390/w;const live=region?items.filter(c=>intersects(c.bounds,region)):items;
 if(e.hasFault)e.fault!.bg.drawRetained(390,H,board);
 for(const phase of ['bg','lines','core','detail','finish','top'] as const)for(const {art:a} of live){if(phase==='bg'||phase==='core'||phase==='top')a[phase].drawRetained(390,H,board);else a[phase].drawRetained(390,H,pixel);}
}
function update<T>(host:NativeScene,id:string,key:string,items:readonly T[],aspect:string,H:number,signature:(v:T)=>string,bounds:(v:T)=>Bounds,build:(a:Art,items:readonly T[])=>number,force=false,extraBytes=0){const e=entry(host,id),r=e.chunks.update(items,aspect,signature,bounds,()=>new Art(host.gl),build,a=>a.dispose());host.reportStaticWork(id,r.rebuilt,r.bytes+extraBytes);host.setStaticPass(id,key,!!(items.length||e.hasFault),(_gl,w)=>drawEntry(host,e,w,H),r.full||force?undefined:r.tiles);}
export function drillArt(host:NativeScene,id:string,holes:readonly Bore[],H:number,key:string){
 update(host,id,key,holes,String(H),H,b=>[b.x,b.y,b.seed,b.depth,b.level].join(':'),b=>area(b.x*390,b.y*H,60),(a,part)=>{
 for(const b of part){const r=rng(b.seed),depth=b.depth,stage=depth>=1.5?4:depth>=.8?3:depth>=.3?2:1,R=3+Math.min(1.7,depth)*7,x=b.x*390,y=b.y*H,polar=(angle:number,d:number):Point=>[x+Math.cos(angle)*d,y+Math.sin(angle)*d];
  a.bg.radial(x,y,R*2.1,[[0,ink(0xedf9ff,.72)],[1,ink(0xf0faff,0)]]);
  const n=stage===1?6:stage===2?13:19;
  for(let j=0;j<n;j++){const ang=j*TAU/n+r()*.38,len=(R+8+r()*19)*Math.min(1,.5+depth),mid=ang+(r()-.5)*.25,p=[polar(ang,R*.65),polar(mid,len*.55),polar(ang,len)];a.lines.path(p,1.6,ink(0x0d131c,.35),.65,.78);a.lines.path(p,.55+r()*.4,ink(0xf2f9ff,.87));}
  for(let j=0;j<22;j++){const ang=r()*TAU,rr=R*(.55+r()*.95),p=polar(ang,rr);a.bg.rect(p[0],p[1],.5+r()*1.4,.6+r(),ink(0xf1fcff,.65));}
  const shape=(f:number)=>{const q=rng(b.seed+.123),p:Point[]=[];for(let j=0;j<22;j++)p.push(polar(j*TAU/22,R*f*(.86+q()*.25)));return p;};
  if(stage>=3){const outer=shape(1.18),inner=shape(1),colors=[ink(0x6ae2ef),ink(0xaf67cf),ink(0xe6ad6d),ink(0x537ff2)];a.core.gradientPolygon(x,y,outer,(X,Y)=>ramp(((X-x)+(Y-y))/(4*R)+.5,colors));a.core.polygon(x,y,inner,ink(0x080b10));a.detail.path([...inner,inner[0]],1,ink(0x33383e));}
  else{const p=shape(.65);a.core.polygon(x,y,p,stage===1?ink(0xeefaff,.52):ink(0xb8cfdc,.8));a.detail.path([...p,p[0]],.75,ink(0xf3fbff));}
 }
 return a.retain();});
}
export function sawArt(host:NativeScene,id:string,cells:Iterable<Cut>,faults:readonly {vertical:boolean;at:number;color:string;width:number}[],sourceH:number,H:number,key:string){
 const e=entry(host,id),stretch=H/sourceH,all=[...cells],faultKey=H+':'+sourceH+':'+faults.map(l=>[l.vertical,l.at,l.color,l.width].join(':')).join('|'),changed=e.faultKey!==faultKey;let bytes=0;if(changed){e.faultKey=faultKey;e.hasFault=!!faults.length;e.fault??=new Art(host.gl);for(const l of faults){const c=ink(parseInt(l.color.slice(1),16),.85);if(l.vertical)e.fault.bg.rect(l.at,0,l.width,H,c);else e.fault.bg.rect(0,l.at*stretch,390,l.width*stretch,c);}bytes=e.fault.retain();}
 update(host,id,key,all,H+':'+sourceH,H,c=>[c.x,c.y,c.stage,c.angle,c.seed].join(':'),c=>area(c.x,c.y*stretch,40*Math.max(1,stretch)),(a,all)=>{
 const stroke=(c:Cut,w:number,tint:Ink,lines:NativeLines)=>{const dx=Math.cos(c.angle)*3.8,dy=Math.sin(c.angle)*3.8;lines.path([[c.x-dx,(c.y-dy)*stretch],[c.x+dx,(c.y+dy)*stretch]],w*Math.sqrt(stretch),tint);};
 for(const c of all){stroke(c,c.stage===1?6:c.stage===2?13:19,ink(0x273943,.78),a.lines);stroke(c,c.stage===1?3.2:c.stage===2?10:15,ink(0xd1e5eb),a.lines);if(c.stage===1)for(const sign of [-1,1]){const z=c.angle+sign*(.7+c.seed*.6),L=6+c.seed*9;a.lines.path([[c.x,c.y*stretch],[c.x+Math.cos(z)*L*.58,(c.y+Math.sin(z)*L*.58)*stretch],[c.x+Math.cos(z+.25)*L,(c.y+Math.sin(z+.25)*L)*stretch]],.75,ink(0xe8faff,.78));}}
 for(const c of all)if(c.stage>=2){stroke(c,c.stage===2?9:14,ink(c.stage===2?0x463347:0x181d1b),a.detail);stroke(c,c.stage===2?7:11,ink(0x0d1116),a.detail);}
 for(const c of all)if(c.stage>=3){stroke(c,8,ink(c.stage===4?0x342b22:0x385645),a.finish);if(c.stage===3){a.finish.path([[c.x-2,(c.y+2)*stretch],[c.x,(c.y-2)*stretch],[c.x+2,(c.y-2)*stretch]],.9,ink(c.seed>.5?0xb8a36a:0x769d6a));if(c.seed>.79)a.top.rect(c.x-2,(c.y-1.4)*stretch,4,2.8*stretch,ink(0x1b2526));}else stroke(c,5,ink(0x151315),a.finish);}
 return a.retain();},changed,bytes);
}
export function teslaArt(host:NativeScene,id:string,scars:Iterable<{x:number;y:number;dose:number;seed:number}>,H:number,key:string){
 const all=[...scars];update(host,id,key,all,String(H),H,m=>[m.x,m.y,m.dose,m.seed].join(':'),m=>area(m.x*390,m.y*H,32),(a,part)=>{for(const m of part){const x=m.x*390,y=m.y*H,r=7+21*m.dose;a.bg.radial(x,y,r,[[0,m.dose>=.52?ink(0x050811,.96):ink(0x2e1a36,.58)],[.45,ink(0x27132b,m.dose*.87)],[.76,ink(0x8b4324,m.dose*.53)],[1,ink(0x5f2a16,0)]]);
  if(m.dose>=.52)for(let i=0;i<5;i++){const X=(i-2)*3,rad=r*.76,maxY=Math.sqrt(Math.max(0,rad*rad-X*X)),top=Math.max(-maxY,-r*.65+Math.sin(m.seed+i)*4),bottom=Math.min(maxY,top+r*1.3);if(bottom>top)a.core.rect(x+X,y+top,1.1,bottom-top,ink([0x1d9cd5,0xbc42ad,0x54bf75][i%3],.45));}
 }return a.retain();});
}
