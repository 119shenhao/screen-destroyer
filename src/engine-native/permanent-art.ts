import {NativeShapes,ink,type Point,type Ink} from './shapes.ts';
import {NativeLines} from './lines.ts';
import type {NativeScene} from './scene.ts';
import type {Bore} from '../drill.ts';
import type {Cut} from '../saw.ts';
const TAU=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v));
const rng=(seed:number)=>{let n=(seed*4294967295)>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};};
const mix=(a:Ink,b:Ink,u:number):Ink=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u,a[3]+(b[3]-a[3])*u];
const ramp=(u:number,colors:readonly Ink[])=>{const f=clamp(u)*(colors.length-1),i=Math.min(colors.length-2,Math.floor(f));return mix(colors[i],colors[i+1],f-i);};
class Art{
 readonly bg:NativeShapes;readonly lines:NativeLines;readonly core:NativeShapes;readonly detail:NativeLines;readonly top:NativeShapes;
 constructor(gl:WebGL2RenderingContext){this.bg=new NativeShapes(gl);this.lines=new NativeLines(gl);this.core=new NativeShapes(gl);this.detail=new NativeLines(gl);this.top=new NativeShapes(gl);}
 retain(){this.bg.retain();this.lines.retain();this.core.retain();this.detail.retain();this.top.retain();}
 draw(host:NativeScene,w:number,h:number){const b=host.emptyBoard;this.bg.drawRetained(390,h,b);this.lines.drawRetained(390,h,390/w);this.core.drawRetained(390,h,b);this.detail.drawRetained(390,h,390/w);this.top.drawRetained(390,h,b);}
}
const cache=new WeakMap<NativeScene,Map<string,Art>>();
function art(host:NativeScene,id:string){let m=cache.get(host);if(!m){m=new Map();cache.set(host,m);}let a=m.get(id);if(!a){a=new Art(host.gl);m.set(id,a);}return a;}
export function drillArt(host:NativeScene,id:string,holes:readonly Bore[],H:number,key:string){
 const a=art(host,id);
 for(const b of holes){const r=rng(b.seed),depth=b.depth,stage=depth>=1.5?4:depth>=.8?3:depth>=.3?2:1,R=3+Math.min(1.7,depth)*7,x=b.x*390,y=b.y*H,polar=(angle:number,d:number):Point=>[x+Math.cos(angle)*d,y+Math.sin(angle)*d];
  a.bg.radial(x,y,R*2.1,[[0,ink(0xedf9ff,.72)],[1,ink(0xf0faff,0)]]);
  const n=stage===1?6:stage===2?13:19;
  for(let j=0;j<n;j++){const ang=j*TAU/n+r()*.38,len=(R+8+r()*19)*Math.min(1,.5+depth),mid=ang+(r()-.5)*.25,p=[polar(ang,R*.65),polar(mid,len*.55),polar(ang,len)];a.lines.path(p,1.6,ink(0x0d131c,.35),.65,.78);a.lines.path(p,.55+r()*.4,ink(0xf2f9ff,.87));}
  for(let j=0;j<22;j++){const ang=r()*TAU,rr=R*(.55+r()*.95),p=polar(ang,rr);a.bg.rect(p[0],p[1],.5+r()*1.4,.6+r(),ink(0xf1fcff,.65));}
  const shape=(f:number)=>{const q=rng(b.seed+.123),p:Point[]=[];for(let j=0;j<22;j++)p.push(polar(j*TAU/22,R*f*(.86+q()*.25)));return p;};
  if(stage>=3){const outer=shape(1.18),inner=shape(1),colors=[ink(0x6ae2ef),ink(0xaf67cf),ink(0xe6ad6d),ink(0x537ff2)];a.core.gradientPolygon(x,y,outer,(X,Y)=>ramp(((X-x)+(Y-y))/(4*R)+.5,colors));a.core.polygon(x,y,inner,ink(0x080b10));a.detail.path([...inner,inner[0]],1,ink(0x33383e));}
  else{const p=shape(.65);a.core.polygon(x,y,p,stage===1?ink(0xeefaff,.52):ink(0xb8cfdc,.8));a.detail.path([...p,p[0]],.75,ink(0xf3fbff));}
 }
 a.retain();host.setStaticPass(id,key,!!holes.length,(_gl,w)=>a.draw(host,w,H));
}
export function sawArt(host:NativeScene,id:string,cells:Iterable<Cut>,faults:readonly {vertical:boolean;at:number;color:string;width:number}[],sourceH:number,H:number,key:string){
 const a=art(host,id),stretch=H/sourceH,all=[...cells];for(const l of faults){const c=ink(parseInt(l.color.slice(1),16),.85);if(l.vertical)a.bg.rect(l.at,0,l.width,H,c);else a.bg.rect(0,l.at*stretch,390,l.width*stretch,c);}
 const stroke=(c:Cut,w:number,tint:Ink,lines:NativeLines)=>{const dx=Math.cos(c.angle)*3.8,dy=Math.sin(c.angle)*3.8;lines.path([[c.x-dx,(c.y-dy)*stretch],[c.x+dx,(c.y+dy)*stretch]],w*Math.sqrt(stretch),tint);};
 for(const c of all){stroke(c,c.stage===1?6:c.stage===2?13:19,ink(0x273943,.78),a.lines);stroke(c,c.stage===1?3.2:c.stage===2?10:15,ink(0xd1e5eb),a.lines);if(c.stage===1)for(const sign of [-1,1]){const z=c.angle+sign*(.7+c.seed*.6),L=6+c.seed*9;a.lines.path([[c.x,c.y*stretch],[c.x+Math.cos(z)*L*.58,(c.y+Math.sin(z)*L*.58)*stretch],[c.x+Math.cos(z+.25)*L,(c.y+Math.sin(z+.25)*L)*stretch]],.75,ink(0xe8faff,.78));}}
 for(const c of all)if(c.stage>=2){stroke(c,c.stage===2?9:14,ink(c.stage===2?0x463347:0x181d1b),a.detail);stroke(c,c.stage===2?7:11,ink(0x0d1116),a.detail);}
 for(const c of all)if(c.stage>=3){stroke(c,8,ink(c.stage===4?0x342b22:0x385645),a.detail);if(c.stage===3){a.detail.path([[c.x-2,(c.y+2)*stretch],[c.x,(c.y-2)*stretch],[c.x+2,(c.y-2)*stretch]],.9,ink(c.seed>.5?0xb8a36a:0x769d6a));if(c.seed>.79)a.top.rect(c.x-2,(c.y-1.4)*stretch,4,2.8*stretch,ink(0x1b2526));}else stroke(c,5,ink(0x151315),a.detail);}
 a.retain();host.setStaticPass(id,key,!!(all.length||faults.length),(_gl,w)=>a.draw(host,w,H));
}
export function teslaArt(host:NativeScene,id:string,scars:Iterable<{x:number;y:number;dose:number;seed:number}>,H:number,key:string){
 const a=art(host,id),all=[...scars];for(const m of all){const x=m.x*390,y=m.y*H,r=7+21*m.dose;a.bg.radial(x,y,r,[[0,m.dose>=.52?ink(0x050811,.96):ink(0x2e1a36,.58)],[.45,ink(0x27132b,m.dose*.87)],[.76,ink(0x8b4324,m.dose*.53)],[1,ink(0x5f2a16,0)]]);
  if(m.dose>=.52)for(let i=0;i<5;i++){const X=(i-2)*3,rad=r*.76,maxY=Math.sqrt(Math.max(0,rad*rad-X*X)),top=Math.max(-maxY,-r*.65+Math.sin(m.seed+i)*4),bottom=Math.min(maxY,top+r*1.3);if(bottom>top)a.core.rect(x+X,y+top,1.1,bottom-top,ink([0x1d9cd5,0xbc42ad,0x54bf75][i%3],.45));}
 }a.retain();host.setStaticPass(id,key,!!all.length,(_gl,w)=>a.draw(host,w,H));
}
