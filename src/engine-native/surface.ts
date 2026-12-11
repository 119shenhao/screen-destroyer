import {NativeRenderer,unionDamage,type Sprite,type Bounds} from './renderer.ts';
import {NativeShapes,ink} from './shapes.ts';
import {NativeLines} from './lines.ts';
import {NativeOutlines} from './outlines.ts';
import type {Point} from './shapes.ts';
import {damageRegions} from './dirty-regions.ts';
import type {NativeScene} from './scene.ts';
import {makeScar,acidLevel,acidStage,acidOutline} from '../acid-effects.ts';
import {frostTexture,frostLevel,FROST_RADIUS,FROST_VARIANTS,brokenFrostPaths} from '../freeze-effects.ts';
import {makeLaserScar,laserLevel,laserRadius} from '../laser-scars.ts';
import {thermalStage,thermalCrackPaths,thermalOutline} from '../thermal-damage.ts';
import {makeBoard} from '../board.ts';
import {layerAt,LAYER} from '../material-layers.ts';
type Cell={x:number;y:number;seed:number;acid:number;ice:number;burn:number;wet:number;hole:number;thermalDepth:number;laserDepth:number;coldDepth:number;shattered:boolean};
function glow(color:string){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d')!,gradient=g.createRadialGradient(32,32,0,32,32,32);gradient.addColorStop(0,color);gradient.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gradient;g.beginPath();g.arc(32,32,32,0,Math.PI*2);g.fill();return c;}
export class NativeDamageSurface{
 private renderer:NativeRenderer;private shapes:NativeShapes;private lines:NativeLines;private board:WebGLTexture;
 private crackCache=new WeakMap<Cell,ReturnType<typeof thermalCrackPaths>>();private retainedCracks:NativeLines;private crackCells=new Set<Cell>();private frostCache=new WeakMap<Cell,ReturnType<typeof brokenFrostPaths>>();
 private frostSprites:Sprite[]=[];private frostRevision=0;
 private regionW=0;private regionH=0;private outlines:NativeOutlines;private acidUnits=new WeakMap<Cell,Point[]>();private thermalUnits=new WeakMap<Cell,Point[]>();private nearby=new Map<number,Cell[]>();private candidates:Cell[]=[];private all:Cell[]=[];private sprites:Sprite[]=[];
 private canvas:HTMLCanvasElement;
 private host?:NativeScene;
 constructor(canvas:HTMLCanvasElement,w:number,h:number,host?:NativeScene){this.canvas=canvas;this.host=host;
  this.renderer=new NativeRenderer(canvas,390,h/w*390,host?.gl);this.shapes=new NativeShapes(this.renderer.gl);this.lines=new NativeLines(this.renderer.gl);this.outlines=new NativeOutlines(this.renderer.gl);this.retainedCracks=new NativeLines(this.renderer.gl);this.board=host?host.emptyBoard:this.renderer.gl.createTexture()!;
  const a=this.renderer.atlas;for(let v=0;v<6;v++)for(let level=1;level<=8;level++)a.add('acid:'+v+':'+level,makeScar(v,level));
  for(let v=0;v<FROST_VARIANTS;v++)for(const cr of [false,true])a.add('frost:'+v+':'+Number(cr),frostTexture(v,cr));
  for(let i=1;i<=9;i++)a.add('laser:'+i,makeLaserScar(i));a.add('burn',glow('rgb(28,13,8)'));a.add('wet',glow('rgb(145,199,234)'));
  this.resize(w,h);
  canvas.dataset.renderer='native-webgl2-damage';
 }
 resize(w:number,h:number){
  if(this.regionW===w&&this.regionH===h)return false;this.regionW=w;this.regionH=h;this.nearby.clear();
  const r=this.renderer,gl=r.gl;r.logicalH=h/w*390;r.resize(w,h);if(this.host){this.host.setExtra(r.retainedImage);this.board=this.host.emptyBoard;return true;}gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.board);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,makeBoard(w,h,w/390));gl.activeTexture(gl.TEXTURE0);return true;
 }
 paint(cells:Iterable<Cell>,keys:Iterable<string>,tile:number,full:boolean){
  const r=this.renderer,H=r.logicalH,dirtyKeys=[...keys],regions=full?[undefined]:damageRegions(dirtyKeys,tile,390,H);
  if(!regions.length)return 0;r.beginFrame();let total=0,bytes=0,draws=0;
  const all=this.all;all.length=0;for(const bin of this.nearby.values())bin.length=0;for(const c of cells)all.push(c);for(const c of all){const key=Math.floor(c.x/64)+1024*Math.floor(c.y/64);let bin=this.nearby.get(key);if(!bin){bin=[];this.nearby.set(key,bin);}bin.push(c);}if(this.host){this.host.setExtraBoard(false);this.board=this.host.emptyBoard;}const cracked=all.filter(c=>thermalStage(c.thermalDepth)>0);if(cracked.length!==this.crackCells.size||cracked.some(c=>!this.crackCells.has(c))){this.crackCells=new Set(cracked);for(const c of cracked.sort((a,b)=>a.y-b.y||a.x-b.x)){let paths=this.crackCache.get(c);if(!paths){paths=thermalCrackPaths(c);this.crackCache.set(c,paths);}for(const p of paths){this.retainedCracks.path(p.points,p.width+.75,ink(0x100c13,p.alpha*.85),.5,.65);this.retainedCracks.path(p.points,p.width,ink(0xe9f1f4,p.alpha));}}bytes+=this.retainedCracks.retain();}for(const region of regions){const result=this.paintRegion(all,region);total+=result.cells;bytes+=result.bytes;draws+=result.draws;}if(this.host){
   this.host.setExtra(r.retainedImage,full?undefined:dirtyKeys);
   // Reuse the existing atlas and retained compositor. Frost is a translucent
   // surface coating, not a material patch; draw it after the deepest cores.
   const stamps=this.frostSprites;stamps.length=0;
   for(const crystal of [false,true])for(const c of all){const l=frostLevel(c.ice);if(crystal?l<3:!l)continue;
    stamps.push({x:c.x,y:c.y,w:FROST_RADIUS*2,h:FROST_RADIUS*2,uv:r.atlas.get('frost:'+Math.floor(c.seed*7)%FROST_VARIANTS+':'+Number(crystal)),alpha:crystal?.85*Math.pow((l-2)/6,1.35):.79*Math.pow(l/8,1.65)});}
   const host=this.host;host.setStaticPass('surface-frost',String(++this.frostRevision),stamps.length>0,()=>{r.draw(stamps,0,host.staticRegion);},full?undefined:dirtyKeys);
   this.canvas.dataset.frostOverlayStamps=String(stamps.length);
  }else r.present([],0);
  this.canvas.dataset.nativeDraws=String(r.stats.draws+draws);this.canvas.dataset.nativeUploadBytes=String(r.stats.uploads+bytes);this.canvas.dataset.nativeAtlas=String(r.atlas.count);this.canvas.dataset.nativeRegions=String(regions.length);return total;
 }
 private paintRegion(cells:Iterable<Cell>,region?:Bounds){
  const r=this.renderer,H=r.logicalH;
  const area=region??{x:0,y:0,w:390,h:H};
  // Include full 34px support and keep original deterministic order.
  const list=this.candidates;list.length=0;for(let y=Math.floor((area.y-35)/64);y<=Math.floor((area.y+area.h+35)/64);y++)for(let x=Math.floor((area.x-35)/64);x<=Math.floor((area.x+area.w+35)/64);x++){const bin=this.nearby.get(x+1024*y);if(bin)for(const c of bin)if(c.x+35>=area.x&&c.x-35<=area.x+area.w&&c.y+35>=area.y&&c.y-35<=area.y+area.h)list.push(c);}list.sort((a,b)=>a.y-b.y||a.x-b.x);
  let shapeBytes=0,shapeDraws=0;
  const sprites=this.sprites;sprites.length=0;const stamp=(key:string,x:number,y:number,radius:number,alpha=1)=>sprites.push({x,y,w:radius*2,h:radius*2,uv:r.atlas.get(key),alpha});
  const flush=()=>{r.draw(sprites,0,area);sprites.length=0;};
  const geom=()=>{const bytes=this.shapes.draw(390,H,this.board);if(bytes){shapeBytes+=bytes;shapeDraws++;}};
  const g=this.shapes,lines=this.lines;const flushLines=()=>{const bytes=lines.draw(390,H,390/this.regionW);if(bytes){shapeBytes+=bytes;shapeDraws++;}};
  r.updateDamage([],region,()=>{
   // Burn/wet stamps have the same radius and opacity as production. Rare
   // broken/legacy holes split the batch to preserve cell-local paint order.
   for(const c of list){
    if(c.burn>.015)stamp('burn',c.x,c.y,8+c.burn*6,Math.min(.96,c.burn*1.5));
    if(c.hole>.05||c.shattered||(c.coldDepth>=.4&&c.coldDepth<1.3)){
     flush();
     if(c.hole>.05){g.circle(c.x,c.y,2+c.hole*5,ink(0x10121a));if(c.hole>.8){g.rect(c.x-3,c.y-3,6,6,ink(0x274d3b));g.path([[c.x-3,c.y-3],[c.x+3,c.y+3]],.7,ink(0xb29c5a));}}
     if(c.shattered||(c.coldDepth>=.4&&c.coldDepth<1.3)){let paths=this.frostCache.get(c);if(!paths){paths=brokenFrostPaths(c.x,c.y,c.seed);this.frostCache.set(c,paths);}geom();for(const p of paths)lines.path(p.points,p.width,ink(0xdef4fc,.65));flushLines();}
     geom();
    }
    if(c.wet>.05)stamp('wet',c.x,c.y,8,c.wet*.32);
   }
   flush();
   for(const c of list){const l=acidLevel(c.acid);if(l)stamp('acid:'+Math.floor(c.seed*7)%6+':'+l,c.x,c.y,13+l*.75);}flush();
   for(const [stage,radius,color] of [[3,7.6,0x65702c],[3,5.9,0x242f15],[4,8.1,0x77783a],[4,6.6,0x303621],[4,5.3,0x070b08]]){const tint=ink(color);for(const c of list)if(acidStage(c.acid)>=stage){let pts=this.acidUnits.get(c);if(!pts){pts=acidOutline(0,0,1,Math.floor(c.seed*19331),1.12);this.acidUnits.set(c,pts);}this.outlines.add(c.x,c.y,radius,pts,tint,3);}}
   {const bytes=this.outlines.draw(390,H,this.board);if(bytes){shapeBytes+=bytes;shapeDraws++;}}
   if(this.retainedCracks.drawRetained(390,H,390/this.regionW))shapeDraws++;
   if(!this.host)for(const [stage,radius,color,board] of [[2,12,0x402c25,0],[2,10.7,0x14151b,0],[3,10,0x342a23,0],[3,8.8,0x171a16,0],[3,7.9,0xffffff,1],[4,8.8,0x30261e,0],[4,7.5,0x13100f,0],[4,6.5,0x030405,0]]){const tint=ink(color);for(const c of list)if(thermalStage(c.thermalDepth)>=stage){let pts=this.thermalUnits.get(c);if(!pts){pts=thermalOutline({...c,x:0,y:0},1);this.thermalUnits.set(c,pts);}this.outlines.add(c.x,c.y,radius,pts,tint,board===1?1:stage===4&&radius===6.5?0:2);}}
   {const bytes=this.outlines.draw(390,H,this.board);if(bytes){shapeBytes+=bytes;shapeDraws++;}}
   for(const c of list){const l=laserLevel(c.laserDepth);if(l)stamp('laser:'+l,c.x,c.y,laserRadius(l)+5.5);}flush();
   for(const c of list){const l=laserLevel(c.laserDepth);if(l)g.circle(c.x,c.y,laserRadius(l),ink(0x040405),32);}geom();
   // Small, dry thermal fractures only while local glass still exists.
   for(const c of list)if(c.laserDepth>0&&layerAt('laser',c.laserDepth)<LAYER.LCD){
    const r=laserRadius(laserLevel(c.laserDepth));
    for(let i=0;i<4;i++){const a=c.seed+i*1.5708,cs=Math.cos(a),sn=Math.sin(a);const p:Point[]=[[c.x+cs*r*.65,c.y+sn*r*.65],[c.x+cs*(r+2)-sn*1.4,c.y+sn*(r+2)+cs*1.4],[c.x+cs*(r+5),c.y+sn*(r+5)]];lines.path(p,.65,ink(0xe3d7d5,.68));}
   }flushLines();
   if(!this.host)for(const c of list){const l=frostLevel(c.ice);if(l)stamp('frost:'+Math.floor(c.seed*7)%FROST_VARIANTS+':0',c.x,c.y,FROST_RADIUS,.79*Math.pow(l/8,1.65));}flush();
   if(!this.host)for(const c of list){const l=frostLevel(c.ice);if(l>=3)stamp('frost:'+Math.floor(c.seed*7)%FROST_VARIANTS+':1',c.x,c.y,FROST_RADIUS,.85*Math.pow((l-2)/6,1.35));}flush();
  });return {cells:list.length,bytes:shapeBytes,draws:shapeDraws};
 }
}
