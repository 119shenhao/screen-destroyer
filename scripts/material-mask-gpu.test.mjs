import test from 'node:test';
import {RasterMaterialMask} from './material-mask-prototype.mjs';
import {GpuMaskTexture,ExactMaskGuard} from './material-mask-gpu.mjs';
function mockGL(){
  const gl={};let n=1;
  for(const k of "MAX_TEXTURE_SIZE TEXTURE_BINDING_2D PIXEL_UNPACK_BUFFER_BINDING UNPACK_ALIGNMENT UNPACK_ROW_LENGTH UNPACK_SKIP_PIXELS UNPACK_SKIP_ROWS UNPACK_IMAGE_HEIGHT UNPACK_SKIP_IMAGES UNPACK_FLIP_Y_WEBGL UNPACK_PREMULTIPLY_ALPHA_WEBGL TEXTURE_2D PIXEL_UNPACK_BUFFER R8UI TEXTURE_MIN_FILTER TEXTURE_MAG_FILTER TEXTURE_WRAP_S TEXTURE_WRAP_T NEAREST CLAMP_TO_EDGE RED_INTEGER UNSIGNED_BYTE".split(" "))gl[k]=n++;
  gl.NO_ERROR=0;gl.error=0;gl.lost=false;gl.fail=false;gl.calls=[];gl.deleted=[];
  const state=new Map([[gl.MAX_TEXTURE_SIZE,4096],[gl.TEXTURE_BINDING_2D,{old:"texture"}],[gl.PIXEL_UNPACK_BUFFER_BINDING,{old:"pbo"}],[gl.UNPACK_ALIGNMENT,4],[gl.UNPACK_ROW_LENGTH,55],[gl.UNPACK_SKIP_PIXELS,2],[gl.UNPACK_SKIP_ROWS,3],[gl.UNPACK_IMAGE_HEIGHT,11],[gl.UNPACK_SKIP_IMAGES,1],[gl.UNPACK_FLIP_Y_WEBGL,true],[gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true]]);
  gl.getParameter=p=>state.get(p);gl.createTexture=()=>({});gl.deleteTexture=t=>gl.deleted.push(t);
  gl.isContextLost=()=>gl.lost;gl.getError=()=>{const e=gl.error;gl.error=0;return e;};
  gl.bindTexture=(t,v)=>state.set(gl.TEXTURE_BINDING_2D,v);gl.bindBuffer=(t,v)=>state.set(gl.PIXEL_UNPACK_BUFFER_BINDING,v);
  gl.pixelStorei=(p,v)=>state.set(p,v);gl.texStorage2D=(...args)=>{gl.storage=args;gl.image=new Uint8Array(args[3]*args[4]);};gl.texParameteri=()=>{};
  gl.texSubImage2D=(target,level,x,y,w,h,format,type,data)=>{
    if(gl.fail){gl.error=1282;return;}
    if(format!==gl.RED_INTEGER||type!==gl.UNSIGNED_BYTE||state.get(gl.PIXEL_UNPACK_BUFFER_BINDING)!==null)throw Error("invalid upload");
    const row=state.get(gl.UNPACK_ROW_LENGTH),sx=state.get(gl.UNPACK_SKIP_PIXELS),sy=state.get(gl.UNPACK_SKIP_ROWS);
    if(state.get(gl.UNPACK_ALIGNMENT)!==1||state.get(gl.UNPACK_FLIP_Y_WEBGL)||state.get(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL))throw Error("invalid unpack");
    for(let j=0;j<h;j++)gl.image.set(data.subarray((sy+j)*row+sx,(sy+j)*row+sx+w),(y+j)*gl.storage[3]+x);
    gl.calls.push({x,y,w,h});
  };
  gl.state=state;return gl;
}
function gpuSelfTest(){
  const ok=(v,m)=>{if(!v)throw Error(m);};
  const rectangle=(depth,x,y,w,h)=>({depth,points:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]});
  const m=new RasterMaterialMask(390,844),gl=mockGL(),before=[...gl.state];
  const g=new GpuMaskTexture(gl,m);
  ok(gl.storage[2]===gl.R8UI,"integer texture");
  ok(gl.image.length===m.data.length,"allocation");
  ok(g.sync().calls===0,"clean frame");
  m.stamp(rectangle(5,10,10,8,8));
  const one=g.sync();ok(one.calls===1&&one.bytes===192*192,"one tile only");
  ok(gl.image.every((v,i)=>v===m.data[i]),"upload parity");
  m.stamp(rectangle(3,388,842,2,2));const edge=g.sync();
  ok(edge.calls===1&&edge.bytes===18*36,"clipped edge tile");
  m.stamp(rectangle(4,63,63,2,2));gl.fail=true;
  let failed=false;try{g.sync();}catch{failed=true;}ok(failed&&m.dirty.some(v=>v),"failure retains dirty");
  gl.fail=false;const retry=g.sync();ok(retry.calls===4,"retry across tile seam");
  ok(gl.image.every((v,i)=>v===m.data[i]),"retry parity");
  ok(before.every(([p,v])=>gl.state.get(p)===v),"unpack state restoration");
  m.reset();const reset=g.sync();ok(reset.bytes===m.data.length&&gl.image.every(v=>v===0),"reset");
  g.dispose();ok(gl.deleted.length===1,"delete texture");
  const small=new RasterMaterialMask(1,1,3);small.stamp(rectangle(5,0,0,.99,1));
  let calls=0;
  const exact={sync:()=>calls++,complete:false,fraction:.99,solidAt:()=>true,mouthAt:()=>undefined};
  const guard=new ExactMaskGuard(small,{},exact);
  ok(small.fraction===1&&!guard.complete()&&guard.fraction()===.99&&guard.solidAt(.995,.5)&&guard.mouthAt(.995,.5)===undefined&&calls===4,"exact fallback veto");
  return {oneTileBytes:one.bytes,fullMaskBytes:m.data.byteLength,edgeTileBytes:edge.bytes,retryTiles:retry.calls,resetBytes:reset.bytes};
}
test('integer mask upload: dirty tiles, edge, retry, reset, exact veto',()=>{gpuSelfTest();});
