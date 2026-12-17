// Experimental, not imported by production. No context is created here.
class GpuMaskTexture {
  constructor(gl,mask){
    this.gl=gl;this.mask=mask;this.texture=null;
    if(mask.w>gl.getParameter(gl.MAX_TEXTURE_SIZE)||mask.h>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw Error("mask exceeds GPU limit");
    const texture=gl.createTexture();
    if(!texture)throw Error("mask texture allocation failed");
    this.texture=texture;
    try{
      this.withUnpack(()=>{
        gl.texStorage2D(gl.TEXTURE_2D,1,gl.R8UI,mask.w,mask.h);
        for(const [p,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);
        this.upload({x:0,y:0,w:mask.w,h:mask.h});
        this.check();
      });
      mask.dirty.fill(0);
    }catch(e){gl.deleteTexture(texture);this.texture=null;throw e;}
  }
  check(){
    if(this.gl.isContextLost())throw Error("mask GPU context lost");
    const e=this.gl.getError();if(e!==this.gl.NO_ERROR)throw Error("mask GPU error "+e);
  }
  withUnpack(fn){
    const gl=this.gl;
    // Experimental helper: invoke at a clean GL boundary; getError consumes the lab error.
    this.check();
    const oldTexture=gl.getParameter(gl.TEXTURE_BINDING_2D),oldPbo=gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING);
    const settings=[[gl.UNPACK_ALIGNMENT,1],[gl.UNPACK_ROW_LENGTH,this.mask.w],[gl.UNPACK_SKIP_PIXELS,0],[gl.UNPACK_SKIP_ROWS,0],[gl.UNPACK_IMAGE_HEIGHT,0],[gl.UNPACK_SKIP_IMAGES,0],[gl.UNPACK_FLIP_Y_WEBGL,false],[gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false]];
    const prior=settings.map(([p])=>[p,gl.getParameter(p)]);
    try{
      gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,null);
      for(const [p,v] of settings)gl.pixelStorei(p,v);
      return fn();
    }finally{
      for(const [p,v] of prior)gl.pixelStorei(p,v);
      gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,oldPbo);gl.bindTexture(gl.TEXTURE_2D,oldTexture);
    }
  }
  upload(r){
    const gl=this.gl;
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,r.x);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,r.y);
    gl.texSubImage2D(gl.TEXTURE_2D,0,r.x,r.y,r.w,r.h,gl.RED_INTEGER,gl.UNSIGNED_BYTE,this.mask.data);
  }
  sync(){
    if(!this.texture)throw Error("mask texture disposed");
    const m=this.mask,rects=[];
    for(let k=0;k<m.dirty.length;k++)if(m.dirty[k]){
      const x=(k%m.cols)*m.tile*m.scale,y=Math.floor(k/m.cols)*m.tile*m.scale;
      rects.push({k,x,y,w:Math.min(m.tile*m.scale,m.w-x),h:Math.min(m.tile*m.scale,m.h-y)});
    }
    if(!rects.length)return {calls:0,bytes:0};
    let bytes=0;
    this.withUnpack(()=>{for(const r of rects){this.upload(r);bytes+=r.w*r.h;}this.check();});
    // Retain every dirty flag if any upload failed; replay is idempotent.
    for(const r of rects)m.dirty[r.k]=0;
    return {calls:rects.length,bytes};
  }
  dispose(){if(this.texture)this.gl.deleteTexture(this.texture);this.texture=null;}
}

class ExactMaskGuard {
  constructor(mask,field,coverage){this.mask=mask;this.field=field;this.coverage=coverage;}
  // Raster is advisory only. Never authorize gameplay on a sampled pixel.
  complete(){this.coverage.sync(this.mask.height);return this.coverage.complete;}
  fraction(){this.coverage.sync(this.mask.height);return this.coverage.fraction;}
  solidAt(x,y){this.coverage.sync(this.mask.height);return this.coverage.solidAt(x,y);}
  mouthAt(x,y){this.coverage.sync(this.mask.height);return this.coverage.mouthAt(x,y);}
}
export {GpuMaskTexture,ExactMaskGuard};
export const vertexShader="#version 300 es\nout vec2 uv;\nvoid main(){\n vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));\n uv=p;gl_Position=vec4(p*2.0-1.0,0.,1.);\n}";
export const fragmentShader="#version 300 es\nprecision highp float;\nprecision highp usampler2D;\nuniform usampler2D uMask;\nin vec2 uv;\nout vec4 color;\nvoid main(){\n ivec2 size=textureSize(uMask,0);\n ivec2 pos=clamp(ivec2(vec2(uv.x,1.0-uv.y)*vec2(size)),ivec2(0),size-1);\n uint flags=texelFetch(uMask,pos,0).r;\n uint missing=flags&15u;\n vec3 c=vec3(.28,.64,.83);\n if(missing==1u && (flags&32u)!=0u)c=vec3(.39,.18,.48);\n else if(missing==3u)c=vec3(.48,.52,.58);\n else if(missing==7u)c=vec3(.10,.43,.26);\n else if(missing==15u)c=vec3(0.);\n color=vec4(c,1.);\n}";
