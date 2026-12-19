import {RemainsTiles} from './remains-tiles.ts';
import {RemainsList,type Command} from './remains.ts';
import type {RemainsBase} from './scene.ts';

// A single opaque, device-resolution layer. Compositing translucent remains
// against transparent black first would round every overlapping edge twice.
// Include the real material image, and only reuse for that exact revision.
const cell=4,minMarks=32,maxPixels=4*1024*1024;
type Entry={source:RemainsList;revision:number;rest?:RemainsList};

export class RemainsComposite{
 private gl:WebGL2RenderingContext;
 readonly tiles=new RemainsTiles();
 private layer:RemainsList[]=[];
 private image?:WebGLTexture;
 private target?:WebGLFramebuffer;
 private width=0;
 private height=0;
 private revision=-1;
 private entries:Entry[]=[];
 private columns=0;
 private rows=0;
 private blocked=new Uint8Array(0);
 private last=new Uint16Array(0);
 private pixel=0;
 private cooldown=0;
 private eligible=0;
 private disabled=false;
 reused=0;
 baked=0;
 constructor(gl:WebGL2RenderingContext){this.gl=gl;}
 private invalidate(){
  this.entries.length=this.layer.length=0;this.tiles.reset();
 }
 dispose(){
  this.invalidate();
  if(this.target)this.gl.deleteFramebuffer(this.target);
  if(this.image)this.gl.deleteTexture(this.image);
  this.target=this.image=undefined;
  this.revision=-1;this.cooldown=this.reused=this.baked=0;
 }
 private allocate(w:number,h:number){
  if(this.image)return true;
  const gl=this.gl;
  this.image=gl.createTexture()??undefined;
  this.target=gl.createFramebuffer()??undefined;
  if(this.image&&this.target){
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.image);
   gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.bindFramebuffer(gl.FRAMEBUFFER,this.target);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.image,0);
   const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   if(complete){this.width=w;this.height=h;return true;}
  }
  this.dispose();this.disabled=true;return false;
 }
 // During construction, a stationary command can move to the base only
 // when it misses every earlier command that must stay in the live pass.
 // Otherwise it too blocks later commands (transitive overlap). Leave a
 // margin around moving commands to allow for motion between frames.
 private visit(c:Command,index:number,mode:'static'|'dynamic'|'verify'|'fade'){
  const pad=(c.kind===1?3:1)*this.pixel+(mode==='dynamic'?12:0);
  const l=Math.max(0,Math.floor((c.x-pad)/cell)),r=Math.min(this.columns-1,Math.floor((c.X+pad)/cell));
  const t=Math.max(0,Math.floor((c.y-pad)/cell)),b=Math.min(this.rows-1,Math.floor((c.Y+pad)/cell));
  if(l>r||t>b)return false;
  let bake=mode==='static';
  if(mode==='verify'||bake)for(let y=t;y<=b;y++){
   for(let i=y*this.columns+l,end=y*this.columns+r;i<=end;i++){
    if(mode==='verify'){
     if(this.last[i]>index)return true;
    }else if(this.blocked[i])bake=false;
   }
  }
  if(mode!=='verify')for(let y=t;y<=b;y++){
   const a=y*this.columns;
   if(bake)this.last.fill(index,a+l,a+r+1);
   else this.blocked.fill(1,a+l,a+r+1);
  }
  return bake;
 }
 private split(lists:RemainsList[],w:number,h:number){
  // Common after a synchronized blast. If only the tail moves, no
  // extraction or screen-space dependency checks are needed.
  const end=lists.findIndex(m=>!m.cacheable);
  const prefix=end<0?lists.length:end;
  if(prefix>=minMarks&&prefix===this.eligible){
   const layer=lists.slice(0,prefix);
   this.entries=layer.map(source=>({source,revision:source.revision}));
   return {layer,live:lists.slice(prefix),total:lists.length,saved:prefix};
  }
  this.pixel=390/w;this.columns=Math.ceil(390/cell);this.rows=Math.ceil(h*this.pixel/cell);
  const n=this.columns*this.rows;
  if(this.last.length<n){this.last=new Uint16Array(n);this.blocked=new Uint8Array(n);}
  else{this.last.fill(0);this.blocked.fill(0);}
  const layer:RemainsList[]=[],live:RemainsList[]=[];
  this.entries.length=0;
  let total=0,saved=0;
  for(let i=0;i<lists.length;i++){
   const source=lists[i],entry:Entry={source,revision:-1};
   this.entries.push(entry);total+=source.commands.length;
   if(!source.cacheable){
    for(const c of source.commands)this.visit(c,i+1,source.stationary?'fade':'dynamic');
    live.push(source);continue;
   }
   const baked=new RemainsList(),rest=new RemainsList();
   for(const c of source.commands){
    (this.visit(c,i+1,'static')?baked:rest).commands.push(c);
   }
   if(!baked.commands.length){live.push(source);continue;}
   entry.revision=source.revision;saved+=baked.commands.length;
   layer.push(rest.commands.length?baked:source);
   if(rest.commands.length){entry.rest=rest;live.push(rest);}
  }
  return {layer,live,total,saved};
 }
 private replay(lists:RemainsList[]){
  const live:RemainsList[]=[];
  let j=0,count=0;
  for(let i=0;i<this.entries.length;i++){
   const entry=this.entries[i],source=lists[j];
   // An older uncached mark may have expired. No new or reordered marks
   // can precede a saved command without a fresh dependency check.
   if(entry.revision<0){
    if(source!==entry.source)continue;
    for(const c of source.commands)if(this.visit(c,i+1,'verify'))return;
    live.push(source);
   }else{
    if(source!==entry.source||source.revision!==entry.revision)return;
    count++;
    if(entry.rest)live.push(entry.rest);
   }
   j++;
  }
  for(;j<lists.length;j++)live.push(lists[j]);
  this.reused=count;
  return live;
 }
 private paint(base:RemainsBase,layer:RemainsList[],w:number,h:number,submit:(part:RemainsList[])=>void){
  const gl=this.gl;
  const parts=this.tiles.plan(base,layer,w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.target!);
  try{
   if(!parts){base.paint();submit(layer);}
   else{
    gl.enable(gl.SCISSOR_TEST);
    for(const {rect:r,lists} of parts){
     const scale=w/390;
     const x=Math.round(r.x*scale),y=Math.round(r.y*scale);
     const right=Math.round((r.x+r.w)*scale),bottom=Math.round((r.y+r.h)*scale);
     gl.scissor(x,h-bottom,right-x,bottom-y);
     base.paint();
     if(lists.length)submit(lists);
    }
   }
  }catch(e){this.invalidate();throw e;}
  finally{gl.disable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,null);}
  this.layer=layer;
 }
 // The first bounded set of marks owns the layer. Later batches, live
 // insects, smoke and weapon effects always render above it as before.
 draw(base:RemainsBase|undefined,lists:RemainsList[],w:number,h:number,submit:(part:RemainsList[])=>void){
  this.reused=this.baked=this.tiles.retained=this.tiles.updated=0;
  if(this.image&&(this.width!==w||this.height!==h||lists.length<minMarks))this.dispose();
  if(!base||this.disabled||lists.length<minMarks||w*h>maxPixels){
   this.invalidate();base?.paint();submit(lists);return;
  }
  if(this.cooldown>0)this.cooldown--;
  // As more bodies land, occasionally fold them into the existing layer.
  // Do not leave the first sparse subset pinned for the entire burst.
  const eligible=lists.reduce((n,m)=>n+Number(m.cacheable),0);
  const refresh=!this.cooldown&&(eligible>=this.eligible+24||
   (eligible>this.eligible&&eligible>=lists.length-1));
  const local=base.regions?.length&&base.revision===this.revision+1&&
   base.regions.reduce((n,b)=>n+b.w*b.h,0)<390*390*h/w*.4;
  if(!refresh&&(this.revision===base.revision||local)&&this.entries.length){
   const live=this.replay(lists);
   if(live){
    if(local){
     this.paint(base,this.layer,w,h,submit);
     this.revision=base.revision;this.reused=0;this.baked=this.layer.length;
    }
    base.paint(this.image);if(live.length)submit(live);return;
   }
  }
  this.entries.length=0;
  // Avoid baking on continuously changing material or repeated impacts.
  const changed=this.revision!==base.revision;
  this.revision=base.revision;
  // In rolling bursts most marks can be moving or about to fade. Avoid
  // repeatedly partitioning a short-lived minority, unless the first
  // contiguous run already gives us a safe, substantial base.
  if((!changed||local)&&!this.cooldown&&eligible>=minMarks&&
   (eligible*2>=lists.length||lists.slice(0,minMarks).every(m=>m.cacheable))){
   this.eligible=eligible;
   const {layer,live,total,saved}=this.split(lists,w,h);
   this.cooldown=5;
   if(layer.length>=minMarks&&saved*4>=total&&this.allocate(w,h)){
    this.paint(base,layer,w,h,submit);
    this.baked=layer.length;
    base.paint(this.image);
    if(live.length)submit(live);
    return;
   }
   this.entries.length=0;
  }
  base.paint();submit(lists);
 }
}
