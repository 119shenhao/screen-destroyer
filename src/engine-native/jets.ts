import {program} from './renderer.ts';
import {flameJetNoise} from '../flame-jet.ts';
import {coldMistNoise} from '../freeze-effects.ts';
export type Jet={kind:'flamethrower'|'freeze'|'acid';x:number;y:number;X:number;Y:number;t:number};
const vertex=`#version 300 es
uniform vec2 size;uniform vec2 origin;uniform vec2 axis;uniform vec2 extent;out vec2 uv;
void main(){uv=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));vec2 p=origin+axis*uv.x*extent.x+vec2(-axis.y,axis.x)*(uv.y*2.-1.)*extent.y;gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);}`;
const fragment=`#version 300 es
precision highp float;in vec2 uv;uniform sampler2D noiseTex;uniform float time;uniform float span;uniform int kind;out vec4 color;
float sm(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 a=(i+.5)/64.;vec2 d=vec2(1./64.,0.);return mix(mix(texture(noiseTex,a).r,texture(noiseTex,a+d).r,f.x),mix(texture(noiseTex,a+d.yx).r,texture(noiseTex,a+vec2(d.x)).r,f.x),f.y);}
vec3 ramp(float h){vec3 c[6]=vec3[6](vec3(91,16,4),vec3(191,40,5),vec3(249,89,9),vec3(255,157,37),vec3(255,218,113),vec3(255,247,213));float p=clamp(h,0.,1.)*5.;int i=int(floor(p));return mix(c[i],c[min(i+1,5)],fract(p))/255.;}
void main(){float u=uv.x,v=uv.y*2.-1.,a=0.;vec3 rgb=vec3(0.);
 if(kind==0){float flow=u*span*.044-time*19.,taper=sm((1.-u)/.19),center=(ns(vec2(flow*.72,11.3))-.5)*(.06+.28*u)+(ns(vec2(flow*1.15,32.7))-.5)*.12*u;
 float radius=(.12+.68*pow(u,.64))*(.78+.38*ns(vec2(flow*.83,5.2)))*(.48+.52*taper),axial=sm(u/.022)*(1.-sm((u-.87)/.13)),lat=(v-center)/radius;
 if(abs(lat)>1.42||axial<=0.){color=vec4(0.);return;}
 float n=ns(vec2(flow+v*2.8,v*5.2+time*2.2)),fine=ns(vec2(flow*2.6+v*4.8,v*13.1-time*4.)),fold=ns(vec2(flow*1.4-v*2.3,v*8.4+6.1));
 float den=1.-abs(lat)+(.7*n+.3*fine-.5)*(.36+.8*u);a=sm((den-.025)/.44)*axial*(.97-.20*u)*(.78+.22*fold);
 rgb=ramp(.24+.55*(1.-min(1.,abs(lat)))+.17*(1.-u)+(n-.5)*.43+(fine-.5)*.17-(1.-fold)*.12);
 }else if(kind==1){float flow=u*span*.035-time*18.,on=sm(u/.018)*(1.-sm((u-.86)/.14)),center=(ns(vec2(flow*.65,13.4))-.5)*(.05+.28*u),radius=(.09+.84*pow(u,.8))*(.88+.24*ns(vec2(flow*.8,4.1))),lat=(v-center)/radius;
 if(abs(lat)>1.25||on<=0.){color=vec4(0.);return;}float broad=ns(vec2(flow+v*1.7,v*4.8+time*.8)),fine=ns(vec2(flow*2.1,v*11.3-time*2.)),density=sm(1.-abs(lat)/1.12)*(.34+.78*broad+.18*fine),core=exp(-lat*lat*5.)*(.26+.27*(1.-u)),white=clamp(.42+.45*broad+.13*fine,0.,1.);a=clamp((density*.65+core)*on*(.93-.24*u),0.,.87);rgb=(vec3(185,218,237)+vec3(65,34,18)*white)/255.;
 }else{float py=v*8.,offset=sin(u*15.-time*22.)*u*2.4+sin(u*31.-time*38.)*u*1.2,width=3.8+3.6*u+sin(u*20.-time*20.)*u*.8;float edge=abs(py-offset)-width*.5;float k=clamp((py+6.)/12.,0.,1.);vec4 base;vec4 c0=vec4(64./255.,98./255.,17./255.,.90),c1=vec4(184./255.,218./255.,74./255.,.95),c2=vec4(230./255.,243./255.,155./255.,.90),c3=vec4(139./255.,184./255.,41./255.,.96),c4=vec4(52./255.,79./255.,13./255.,.94);if(k<.32)base=mix(c0,c1,k/.32);else if(k<.45)base=mix(c1,c2,(k-.32)/.13);else if(k<.65)base=mix(c2,c3,(k-.45)/.20);else base=mix(c3,c4,(k-.65)/.35);a=base.a*(1.-smoothstep(-.35,.35,edge));rgb=base.rgb;float border=(1.-smoothstep(.12,.65,abs(edge)))*.65;rgb=mix(rgb,vec3(43,69,14)/255.,border);a=max(a,border);float highlight=(1.-smoothstep(.2,.65,abs(py-offset+width*.17)))*.65;rgb=mix(rgb,vec3(244,250,191)/255.,highlight);a=max(a,highlight);}
 color=vec4(rgb*a,a);}
`;
export class NativeJets{
 private gl:WebGL2RenderingContext;private p:WebGLProgram;private vao:WebGLVertexArrayObject;private textures:WebGLTexture[];private uniforms:Record<string,WebGLUniformLocation|null>={};
 constructor(gl:WebGL2RenderingContext){this.gl=gl;this.p=program(gl,vertex,fragment);this.vao=gl.createVertexArray()!;for(const name of ['size','origin','axis','extent','time','span','kind','noiseTex'])this.uniforms[name]=gl.getUniformLocation(this.p,name);this.textures=[flameJetNoise(),coldMistNoise()].map(data=>{const tex=gl.createTexture()!;gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,64,64,0,gl.RED,gl.UNSIGNED_BYTE,Uint8Array.from(data,n=>Math.round(n*255)));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);return tex;});}
 draw(j:Jet,w:number,h:number){const dx=j.X-j.x,dy=j.Y-j.y,d=Math.hypot(dx,dy);if(d<1)return;const gl=this.gl,p=this.p,kind=j.kind==='flamethrower'?0:j.kind==='freeze'?1:2,half=kind===0?Math.max(16,Math.min(38,13+d*.085)):kind===1?Math.max(16,Math.min(35,13+d*.065)):8;gl.useProgram(p);gl.bindVertexArray(this.vao);const u=(n:string)=>this.uniforms[n];gl.uniform2f(u('size'),w,h);gl.uniform2f(u('origin'),j.x,j.y);gl.uniform2f(u('axis'),dx/d,dy/d);gl.uniform2f(u('extent'),d+(kind===0?Math.min(10,d*.06):kind===1?Math.min(9,d*.05):0),half);gl.uniform1f(u('time'),j.t);gl.uniform1f(u('span'),Math.min(1000,Math.max(12,d)));gl.uniform1i(u('kind'),kind);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.textures[kind===1?1:0]);gl.uniform1i(u('noiseTex'),0);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disable(gl.BLEND);}
}
