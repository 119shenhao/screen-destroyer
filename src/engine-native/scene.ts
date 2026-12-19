import {MaterialMesh} from './material-mesh.ts';
import {ViscousLiquidRenderer} from './viscous-liquid.ts';
// Single native WebGL2 game output. Static legacy art is a transitional input,
// grouped by original z-order; upload only after its source revision changes.
// No dynamic Canvas readback or per-frame Canvas-to-WebGL transfers.
import {MaterialStencil} from './material-stencil.ts';
import {program} from './renderer.ts';
import {STATIC_DAMAGE_ORDER} from '../scene-layers.ts';
import {NativeShapes,ink} from './shapes.ts';
import {ModelBatch,type ModelPose} from './models.ts';
import {EffectSprites,type EffectStamp} from './effect-sprites.ts';
import {damageRegions} from './dirty-regions.ts';
import {intersects,markTiles} from './geometry-chunks.ts';
import type {Bounds} from './renderer.ts';
import {makeBoard} from '../board.ts';
import {isThermalPatch,isBlastPatch,thermalRimWidth,type MaterialField,type MaterialPatch,type GunMark} from '../material-surface.ts';
import {CORE_LAYERS} from '../material-layers.ts';
const opaqueBlack=new Float32Array([0,0,0,1]);
const vertex=`#version 300 es
out vec2 uv;void main(){uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(uv*2.-1.,0.,1.);}`;
const fragment=`#version 300 es
precision highp float;uniform sampler2D image;uniform bool flip;in vec2 uv;out vec4 color;
void main(){color=texture(image,vec2(uv.x,flip?1.-uv.y:uv.y));}`;
function image(gl:WebGL2RenderingContext){const t=gl.createTexture()!;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;}
type NativePass=(gl:WebGL2RenderingContext,w:number,h:number)=>void;
// BugDraw can replace the opaque base blit with a cached composite only
// when there is no moving layer between the material and the remains.
export type RemainsBase={revision:number;regions?:readonly Bounds[];paint:(composite?:WebGLTexture)=>void};
type BugPass=(base?:RemainsBase)=>void;
type StaticPass={key:string;draw:NativePass;has:boolean};
const lowerIds=STATIC_DAMAGE_ORDER;
const color=(p:MaterialPatch)=>p.depth===5?'#000000':p.depth===3?'backlight':p.color??(p.depth===4?'board':'#181621');
const compare=(a:MaterialPatch,b:MaterialPatch)=>{const d=a.depth-b.depth;if(d)return d;const x=color(a),y=color(b);return x===y?0:x==='board'?-1:y==='board'?1:x.localeCompare(y);};
// Local, material-colored indentation, not an empty black through-hole.
function gunPit(shape:NativeShapes,m:GunMark,r:number){
 const points=Array.from({length:18},(_,i)=>{const a=i*Math.PI/9+m.seed*6.2831853,d=r*(.88+.07*Math.sin(a*5+m.seed*19)+.04*Math.sin(a*9+m.seed*13));return [m.x+Math.cos(a)*d,m.y+Math.sin(a)*d] as [number,number];});
 if(m.depth===2){
  // Feather the point of contact into the ink without a circular metallic rim.
  shape.radialPolygon(m.x,m.y,points,[[0,ink(0x130d29,.82)],[.46,ink(0x201039,.62)],[1,ink(0x291840,0)]]);
  return;
 }
 const dark=m.depth===3?0x20252e:0x192c23;
 const edge=m.depth===3?0xb0b7c1:0xab9367;
 const opacity=.68+m.wear*.09;
 shape.radialPolygon(m.x,m.y,points,[[0,ink(dark,opacity)],[.48,ink(dark,opacity)],[.75,ink(dark,.65)],[.87,ink(edge,.54)],[1,ink(edge,0)]]);
}
export class NativeScene{
 readonly gl:WebGL2RenderingContext;readonly canvas:HTMLCanvasElement;
 private copy:WebGLProgram;private flip:WebGLUniformLocation|null;private vao:WebGLVertexArrayObject;
 private lcd:WebGLTexture;private staticImage:WebGLTexture;private lcdFbo:WebGLFramebuffer;private staticFbo:WebGLFramebuffer;
 private w=0;private h=0;private dirty=true;staticRegion?:Bounds;private dirtyTiles=new Set<string>();private extra?:WebGLTexture;
 private staticPasses=new Map<string,StaticPass>();
 private revisions=new Map<string,number>();private sourcePresence=new Map<string,boolean>();private sourceElements=new Map<string,HTMLCanvasElement>();private shapes?:NativeShapes;private board?:WebGLTexture;private dummy?:WebGLTexture;private materialRevision=-1;private mask:WebGLRenderbuffer;private materialTiles=new Map<string,{pass:MaterialStencil;mesh:MaterialMesh;shape:NativeShapes;bounds:Bounds;board:boolean}>();private materialHasBoard=false;private extraHasBoard=false;
 private voidTiles=new Map<string,Bounds>();
 private material?:MaterialField;private effect?:NativePass;private liquid?:NativePass;private viscousLiquid?:ViscousLiquidRenderer;private bugs?:BugPass;private foreground?:EffectSprites;private foregroundGroups=new Map<string,readonly EffectStamp[]>();private modelBatch?:ModelBatch;private modelGroups=new Map<string,readonly ModelPose[]>();private overlays=new Map<string,NativePass>();private staticBuilds=0;private uploads=0;private pendingStaticBytes=0;private staticWorkDirty=false;private staticWork=new Map<string,{items:number;bytes:number}>();private foregroundItems:EffectStamp[]=[];private modelItems:ModelPose[]=[];
 constructor(canvas:HTMLCanvasElement){this.canvas=canvas;
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,premultipliedAlpha:true,depth:false,stencil:false,preserveDrawingBuffer:false});if(!gl)throw Error('Native WebGL2 unavailable');this.gl=gl;
  this.copy=program(gl,vertex,fragment);this.flip=gl.getUniformLocation(this.copy,'flip');this.vao=gl.createVertexArray()!;gl.useProgram(this.copy);gl.uniform1i(gl.getUniformLocation(this.copy,'image'),0);
  this.lcd=image(gl);this.staticImage=image(gl);this.lcdFbo=gl.createFramebuffer()!;this.staticFbo=gl.createFramebuffer()!;
  this.mask=gl.createRenderbuffer()!;
  canvas.dataset.nativeContext='single';
 }
 private allocate(t:WebGLTexture,f:WebGLFramebuffer,w:number,h:number){const gl=this.gl;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,w,h,0,gl.RGB,gl.UNSIGNED_BYTE,null);gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Native scene framebuffer incomplete');}}
 resize(w:number,h:number){if(w===this.w&&h===this.h)return false;const gl=this.gl;this.canvas.width=w;this.canvas.height=h;this.w=w;this.h=h;this.allocate(this.lcd,this.lcdFbo,w,h);gl.bindRenderbuffer(gl.RENDERBUFFER,this.mask);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.STENCIL_INDEX8,w,h);
  gl.bindRenderbuffer(gl.RENDERBUFFER,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.staticFbo);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.STENCIL_ATTACHMENT,gl.RENDERBUFFER,this.mask);
  this.allocate(this.staticImage,this.staticFbo,w,h);gl.bindFramebuffer(gl.FRAMEBUFFER,null);this.dirty=true;if(this.board)gl.deleteTexture(this.board);this.board=undefined;this.materialRevision=-1;for(const t of this.materialTiles.values())t.mesh.dispose(gl);this.materialTiles.clear();this.voidTiles.clear();return true;}
 beginLCD(tiles?:Iterable<string>){const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,this.lcdFbo);gl.viewport(0,0,this.w,this.h);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);if(tiles){for(const key of tiles)this.dirtyTiles.add(key);}else this.dirty=true;}
 endLCD(){this.gl.bindFramebuffer(this.gl.FRAMEBUFFER,null);}
 setExtra(t:WebGLTexture,tiles?:Iterable<string>){if(this.extra!==t||!tiles)this.dirty=true;else for(const key of tiles)this.dirtyTiles.add(key);this.extra=t;}
 setExtraBoard(required:boolean){this.extraHasBoard=required;}
 setRevision(id:string,value:number,hasContent:boolean=true){if(this.staticPasses.has(id))return;if(this.revisions.get(id)!==value||this.sourcePresence.get(id)!==hasContent){this.revisions.set(id,value);this.sourcePresence.set(id,hasContent);this.dirty=true;}}
 reportStaticWork(id:string,items:number,bytes:number){this.staticWork.set(id,{items,bytes});this.staticWorkDirty=true;this.pendingStaticBytes+=bytes;}
 setStaticPass(id:string,key:string,has:boolean,draw:NativePass,tiles?:Iterable<string>){const old=this.staticPasses.get(id);if(!old||old.key!==key||old.has!==has){if(tiles){for(const tile of tiles)this.dirtyTiles.add(tile);}else this.dirty=true;}this.staticPasses.set(id,{key,has,draw});}
 setMaterial(field:MaterialField){if(this.material!==field){this.material=field;this.materialRevision=-1;this.dirty=true;}}
 setEffects(pass?:NativePass){this.effect=pass;}
 setLiquid(pass?:NativePass){this.liquid=pass;if(!pass){this.metric('nativeLiquidInstances',0);this.metric('nativeLiquidRegionPixels',0);}}
 drawViscousLiquid(data:Float32Array,count:number,w:number,h:number){
  if(!count||this.gl.isContextLost())return;
  const r=this.viscousLiquid??(this.viscousLiquid=new ViscousLiquidRenderer(this.gl));
  r.draw(data,count,390,h/w*390,w,h,this.staticImage);
  this.metric('nativeLiquidRenderer','viscous-gpu');this.metric('nativeLiquidInstances',r.stats.instances);this.metric('nativeLiquidFieldBytes',r.stats.fieldBytes);this.metric('nativeLiquidRegionPixels',r.stats.regionPixels);this.metric('nativeLiquidUpload',r.stats.uploadBytes);
 }
 setForeground(key:string,items:readonly EffectStamp[]){if(items.length)this.foregroundGroups.set(key,items);else this.foregroundGroups.delete(key);}
 get modelAtlas(){return this.modelBatch??(this.modelBatch=new ModelBatch(this.gl));}
 setBugs(pass?:BugPass){this.bugs=pass;}
 setModels(key:string,items:readonly ModelPose[]){this.modelGroups.set(key,items);}
 clearModels(key:string){this.modelGroups.delete(key);}
 setOverlay(key:string,pass?:NativePass){if(pass)this.overlays.set(key,pass);else this.overlays.delete(key);}
 private source(id:string){let cv=this.sourceElements.get(id);if(!cv){cv=this.canvas.parentElement?.querySelector<HTMLCanvasElement>('#'+id)??undefined;if(cv)this.sourceElements.set(id,cv);}return cv;}
 private staticLayer(id:string){const p=this.staticPasses.get(id);if(p?.has)p.draw(this.gl,this.w,this.h);}
 drawRetainedImage(t:WebGLTexture){this.blit(t,false,true);}
 private blit(t:WebGLTexture,flip=false,blend=true){const gl=this.gl;gl.useProgram(this.copy);gl.bindVertexArray(this.vao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(this.flip,Number(flip));if(blend){gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);}else gl.disable(gl.BLEND);gl.drawArrays(gl.TRIANGLES,0,3);}
 private tileStaging=new Float32Array(2048);
 // Test the same device-pixel centers as the scissor in materialBoard.
 // Re-check skipped tiles after edits, including changes across a rounded seam.
 openPixels(l:number,t:number,r:number,b:number,pad=0){
  const unit=390/this.w;
  return l<r&&t<b&&!!this.fullyOpen?.((Math.max(0,l-pad)+.5)*unit,(Math.max(0,t-pad)+.5)*unit,
   (Math.min(this.w,r+pad)-.5)*unit,(Math.min(this.h,b+pad)-.5)*unit);
 }
 private openTile(x:number,y:number){
  const scale=this.w/390;
  return this.openPixels(Math.floor(x*scale),Math.floor(y*scale),
   Math.min(this.w,Math.floor((x+64)*scale+.000001)),Math.min(this.h,Math.floor((y+64)*scale+.000001)));
 }
 private updateMaterial(){const f=this.material;if(!f||f.revision===this.materialRevision)return;const full=this.materialRevision===-1;this.materialRevision=f.revision;const dirty=new Set(full?[...this.materialTiles.keys(),...f.keys()]:f.dirty);if(full)this.dirty=true;let rebuilt=0,bytes=0;
  for(const [key,b] of this.voidTiles)if(full||!this.openTile(b.x,b.y))dirty.add(key);
  for(const key of dirty){const [tx,ty]=key.split(':').map(Number);
   if(tx<0||ty<0||tx*64>=390||ty*64>=this.h/this.w*390)continue;
   const old=this.materialTiles.get(key);
   if(this.openTile(tx*64,ty*64)){
    if(!this.voidTiles.has(key))this.dirtyTiles.add(key);
    old?.mesh.dispose(this.gl);this.materialTiles.delete(key);
    this.voidTiles.set(key,{x:tx*64,y:ty*64,w:64,h:64});
    continue;
   }
   this.voidTiles.delete(key);this.dirtyTiles.add(key);
   const patches=[...f.inTile(key)].sort(compare);if(!patches.length){old?.mesh.dispose(this.gl);this.materialTiles.delete(key);continue;}

   const shape=old?.shape??new NativeShapes(this.gl),bounds={x:tx*64,y:ty*64,w:64,h:64};let board=false;const center=(p:MaterialPatch)=>{let x=0,y=0;for(const q of p.points){x+=q[0];y+=q[1];}return [x/p.points.length,y/p.points.length] as const;};
   const mesh=old?.mesh??new MaterialMesh(shape,bounds.x,bounds.y,this.w),pass=new MaterialStencil(mesh);
   shape.beginTile(this.tileStaging);
   mesh.begin();
   // Compose the UNION of all rims at a given depth before any core.
   // Adjacent bomb fragments and ordinary mechanical cuts must never draw
   // a bright bevel through another same-depth solid or black opening.
   const expand=(p:MaterialPatch,x:number,y:number,r:number)=>p.points.map(q=>{const dx=q[0]-x,dy=q[1]-y,k=1+r/Math.max(.001,Math.hypot(dx,dy));return [x+dx*k,y+dy*k] as [number,number];});
   const rim=(p:MaterialPatch,w:number,tint:number,mode=0)=>mesh.block(p,'rim'+w,()=>{const [x,y]=center(p);shape.polygon(x,y,expand(p,x,y,w),ink(tint),mode);});
   // Put the fracture lip on the surviving glass OUTSIDE the cut. The union
   // of all openings below clips the inward half, including adjacent holes.
   // No per-shot texture, second context or full-screen mask is needed.
   for(const p of patches){
    if(p.depth!==2||isThermalPatch(p)||isBlastPatch(p))continue;
    mesh.block(p,'lip',()=>{
    const [x,y]=center(p);
    const outer=expand(p,x,y,2.6);
    shape.bevel(x,y,outer,2.6,ink(0xb1dbff,.35),ink(0x101b32,.58));
    shape.bevel(x,y,expand(p,x,y,1.05),1.05,ink(0xeefaff,.92),ink(0xb6d5ee,.72));
    // Uneven facets reflect the top-left light on the broken face.
    for(let i=0;i<p.points.length;i++){
     const a=p.points[i],b=p.points[(i+1)%p.points.length],tip=outer[i];
     const facing=(b[0]-a[0])-(b[1]-a[1]);
     shape.polygon(a[0],a[1],[b,tip,a],facing>0?ink(0xf3fcff,.66):ink(0x627b99,.42));
    }
    });
   }
   pass.detail(mesh.count,0);
   for(const p of patches)if(p.clearLCD)mesh.block(p,'clear',()=>{
    const [x,y]=center(p);
    shape.polygon(x,y,p.points,ink(0xffffff),8);
   });
   for(const depth of CORE_LAYERS){
    const layer=patches.filter(p=>!p.clearLCD&&p.depth===depth),burned=layer.filter(isThermalPatch),normal=layer.filter(p=>!isThermalPatch(p));
    const mask=(1<<(depth-1))-1;
    // Clear apertures and failed LCDs share the same missing-glass bit.
    if(depth===2)pass.solid(mesh.count,mask);
    // Outer union, including blast-specific torn edges and soft dark borders.
    for(const p of burned)rim(p,thermalRimWidth(depth),depth===2?0x49302a:depth===3?0x4e3b31:depth===4?0x59432e:0x65462e,6);
    for(const p of normal)if(isBlastPatch(p)){
     if(depth===2)rim(p,2.0,0x39303d,6);
     else if(depth===3)rim(p,1.35,0x62666c,6);
     else if(depth===4)rim(p,1.5,0x5b5040,6);
     else rim(p,2.6,0x826747,6);
    }else if(depth===5)rim(p,2.6,0x756044);
    if(depth===5){
     // Two continuous nested edge bands, then every black center. No
     // polygon-by-polygon bevels (which created the fish-scale artifact).
     for(const p of layer)rim(p,1.25,isThermalPatch(p)?0x30211a:0x201918,isThermalPatch(p)||isBlastPatch(p)?6:0);
     pass.detail(mesh.count,mask>>1);
     for(const p of layer)mesh.block(p,'void',()=>{const [x,y]=center(p);shape.polygon(x,y,p.points,ink(0x000000));});
     pass.solid(mesh.count,mask);
     continue;
    }
    pass.detail(mesh.count,mask>>1);
    // A single solid same-depth union; all interiors overwrite every rim.
    for(const p of normal){const k=color(p);if(k==='board')board=true;mesh.block(p,'solid',()=>{const [x,y]=center(p);shape.polygon(x,y,p.points,ink(k==='board'||k==='backlight'?0xffffff:parseInt(k.slice(1),16)),p.depth===2?3:k==='board'?1:k==='backlight'?(isBlastPatch(p)?7:2):0);});}
    for(const p of burned){if(depth===4)board=true;mesh.block(p,'burn',()=>{const [x,y]=center(p);shape.polygon(x,y,p.points,ink(depth===2?0x30202a:0xffffff),depth===2?3:depth===3?4:5);});}
    pass.solid(mesh.count,mask);
    for(const mark of f.gunMarksInTile(key))if(mark.depth===depth){const r=f.gunMarkRadius(mark);if(r>=.65)mesh.block(mark,mark.wear+':'+r,()=>gunPit(shape,mark,r));}
    pass.detail(mesh.count,mask);
   }
   pass.shadeAt(mesh.count);
   mesh.block(mesh,'shadow',()=>shape.rect(bounds.x-1,bounds.y-1,66,66,ink(0x090716,.39)));
   bytes+=mesh.upload(this.gl);this.tileStaging=shape.endTile();rebuilt+=mesh.generated;this.materialTiles.set(key,{pass,mesh,shape,bounds,board});
  }f.dirty.clear();this.materialHasBoard=false;for(const t of this.materialTiles.values())if(t.board){this.materialHasBoard=true;break;}this.uploads+=bytes;this.staticWork.set('material-cores',{items:rebuilt,bytes});this.staticWorkDirty=true;
 }
 get emptyBoard(){const gl=this.gl;if(!this.dummy){this.dummy=image(gl);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));}return this.dummy;}
 private boardBuilds=0;
 get boardImage(){const gl=this.gl;if(!this.board){this.board=image(gl);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  const start=performance.now(),art=makeBoard(this.w,this.h,this.w/390),built=performance.now();
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,art);
  art.width=art.height=0; // Upload consumed the temporary board bitmap.
  const bytes=this.w*this.h*4;this.uploads+=bytes;
  this.metric('nativeBoardBuildMs',built-start);this.metric('nativeBoardUploadMs',performance.now()-built);
  this.metric('nativeBoardBuilds',++this.boardBuilds);this.metric('nativeBoardBytes',bytes);
 }return this.board;}
 // The outer compositor still applies frost, dynamic effects and insects.
 // Omit the stencil and all four material draws on proven empty interiors.
 fullyOpen?:(x:number,y:number,X:number,Y:number)=>boolean;
 private elided=0;
 private materialBoard(){
  if(!this.material?.count||!this.staticRegion)return;
  const gl=this.gl,H=this.h/this.w*390,region=this.staticRegion;
  const board=this.materialHasBoard?this.boardImage:this.emptyBoard;
  const scissor=(b:Bounds)=>{
   const l=Math.max(0,Math.floor(b.x*this.w/390)),r=Math.min(this.w,Math.floor((b.x+b.w)*this.w/390+.000001));
   const t=Math.max(0,Math.floor(b.y*this.h/H)),bottom=Math.min(this.h,Math.floor((b.y+b.h)*this.h/H+.000001));
   if(r<=l||bottom<=t)return;
   gl.scissor(l,this.h-bottom,r-l,bottom-t);
   return {l,r,t,bottom};
  };
  const unit=390/this.w;
  for(const b of this.voidTiles.values()){
   if(!intersects(b,region))continue;
   const x=Math.max(b.x,region.x),y=Math.max(b.y,region.y);
   if(scissor({x,y,w:Math.min(b.x+b.w,region.x+region.w)-x,h:Math.min(b.y+b.h,region.y+region.h)-y})){
    gl.clearBufferfv(gl.COLOR,0,opaqueBlack);this.elided++;
   }
  }
  for(const tile of this.materialTiles.values()){
   const b=tile.bounds;
   if(!intersects(b,region))continue;
   const x=Math.max(b.x,region.x),y=Math.max(b.y,region.y);
   const r=Math.min(b.x+b.w,region.x+region.w),bottom=Math.min(b.y+b.h,region.y+region.h);
   const rect=scissor({x,y,w:r-x,h:bottom-y});
   if(!rect)continue;
   if(this.fullyOpen?.((rect.l+.5)*unit,(rect.t+.5)*unit,(rect.r-.5)*unit,(rect.bottom-.5)*unit)){
    gl.clearBufferfv(gl.COLOR,0,opaqueBlack);this.elided++;
   }else tile.shape.drawRetained(390,H,board,this.lcd,tile.pass);
  }
  scissor(region);
 }
 private metric(key:string,value:string|number){const v=String(value);if(this.canvas.dataset[key]!==v)this.canvas.dataset[key]=v;}
 present(){if(!this.w||!this.h||this.gl.isContextLost())return;const gl=this.gl;this.uploads=this.pendingStaticBytes;this.pendingStaticBytes=0;this.elided=0;this.updateMaterial();
  const H=this.h/this.w*390,regions=this.dirty?[{x:0,y:0,w:390,h:H}]:damageRegions(this.dirtyTiles,64,390,H);let area=0;
  if(regions.length){gl.bindFramebuffer(gl.FRAMEBUFFER,this.staticFbo);gl.viewport(0,0,this.w,this.h);gl.enable(gl.SCISSOR_TEST);
   for(const b of regions){const l=Math.floor(b.x*this.w/390),r=Math.min(this.w,Math.floor((b.x+b.w)*this.w/390+.000001)),t=Math.floor(b.y*this.h/H),bottom=Math.min(this.h,Math.floor((b.y+b.h)*this.h/H+.000001));if(r<=l||bottom<=t)continue;gl.scissor(l,this.h-bottom,r-l,bottom-t);this.staticRegion=b;
    // Frost sits above the holes and must still draw on a void.
    if(this.openPixels(l,t,r,bottom)){
     gl.clearBufferfv(gl.COLOR,0,opaqueBlack);this.elided++;
     this.staticLayer('surface-frost');
     continue;
    }
    this.blit(this.lcd,false,false);for(const id of STATIC_DAMAGE_ORDER){if(id==='extra-damage'){if(this.extra)this.blit(this.extra);}else if(id==='material-cores')this.materialBoard();else this.staticLayer(id);}area+=(r-l)*(bottom-t);}
   this.staticRegion=undefined;gl.disable(gl.SCISSOR_TEST);this.staticBuilds++;this.dirty=false;this.dirtyTiles.clear();
  }
  if(this.board&&!this.materialHasBoard&&!this.extraHasBoard&&!this.staticPasses.get('internal-board')?.has){gl.deleteTexture(this.board);this.board=undefined;}
  this.metric('nativeVoidTiles',this.voidTiles.size);this.metric('nativeVoidSkips',this.elided);this.metric('nativeStaticPixels',area);this.metric('nativeStaticPasses',this.staticPasses.size);this.metric('nativeDynamicPasses',Array.from(this.overlays.keys()).join(','));
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.w,this.h);gl.disable(gl.SCISSOR_TEST);
  if(this.bugs&&!this.liquid&&!this.effect){
   this.bugs({revision:this.staticBuilds,regions,paint:(image=this.staticImage)=>this.blit(image,false,false)});
  }else{
   this.blit(this.staticImage,false,false);
   this.liquid?.(gl,this.w,this.h);this.effect?.(gl,this.w,this.h);this.bugs?.();
  }
  if(this.foregroundGroups.size){this.foreground??=new EffectSprites(gl);const list=this.foregroundItems;list.length=0;for(const items of this.foregroundGroups.values())for(const item of items)list.push(item);this.foreground.draw(list,390,H);}const models=this.modelItems;models.length=0;const flushModels=()=>{if(models.length){this.modelAtlas.draw(models,390,H);models.length=0;}};for(const key of ['hammer','smg','drill','saw','tesla','extra','bomb','shards']){const items=this.modelGroups.get(key);if(items)for(const item of items)models.push(item);const overlay=this.overlays.get(key);if(overlay){flushModels();overlay(gl,this.w,this.h);}}flushModels();gl.disable(gl.BLEND);
  let particles=0,modelCount=0,groups='';for(const items of this.foregroundGroups.values())particles+=items.length;for(const [key,items] of this.modelGroups){modelCount+=items.length;groups+=(groups?',':'')+key+':'+items.length;}this.metric('nativeParticleInstances',particles);this.metric('nativeObjects','true');this.metric('nativeModelInstances',modelCount);this.metric('nativeModelGroups',groups);this.metric('nativeStaticBuilds',this.staticBuilds);this.metric('nativeStaticUpload',this.uploads);if(this.staticWorkDirty){this.canvas.dataset.nativeStaticWork=JSON.stringify(Object.fromEntries(this.staticWork));this.staticWorkDirty=false;}
 }
 hideSources(){for(const id of [...lowerIds,'extra-flames','impact-overlay','smg-overlay','drill-overlay','saw-overlay','tesla-overlay','extra-overlay','bomb-overlay','bug-overlay']){const c=this.source(id);if(c)c.style.visibility='hidden';}this.canvas.style.zIndex='70';}
}
const hosts=new WeakMap<HTMLCanvasElement,NativeScene>();
export function nativeScene(canvas:HTMLCanvasElement){let h=hosts.get(canvas);if(!h){h=new NativeScene(canvas);hosts.set(canvas,h);}return h;}
