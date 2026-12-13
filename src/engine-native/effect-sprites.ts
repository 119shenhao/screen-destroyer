import {program} from './renderer.ts';
import {makeDrop} from '../acid-effects.ts';
import {paintGlassFleck} from '../glass-spray.ts';
export type EffectStamp={kind:'drop'|'heat'|'steam'|'smoke'|'glass'|'spark'|'case'|'smg-smoke'|'white'|'drill-smoke'|'drill-dark'|'saw-smoke'|'bomb-smoke'|'pcb'|'pcb-char'|'copper'|'lcd-flake'|'backlight-film'|'laser-vapor'|'laser-rim'|'shotgun-case';x:number;y:number;w:number;h:number;angle:number;alpha:number;vx?:number;vy?:number;age?:number;accel?:number;growth?:number;spin?:number;tint?:readonly [number,number,number]};
const names=['drop','heat','steam','smoke','glass','spark','case','smg-smoke','white','drill-smoke','drill-dark','saw-smoke','bomb-smoke','pcb','pcb-char','copper','lcd-flake','backlight-film','laser-vapor','laser-rim','shotgun-case'] as const;
const STRIDE=20;
// Keep texture allocation, upload slots and shader UVs derived from the same layout.
const ATLAS_COLUMNS=4, ATLAS_CELL=64, ATLAS_PADDING=2, ATLAS_ART=ATLAS_CELL-2*ATLAS_PADDING;
const ATLAS_WIDTH=ATLAS_COLUMNS*ATLAS_CELL, ATLAS_HEIGHT=Math.ceil(names.length/ATLAS_COLUMNS)*ATLAS_CELL;
const vertex=`#version 300 es
layout(location=0) in vec4 box;layout(location=1) in vec4 pose;layout(location=2) in vec4 motion;layout(location=3) in vec4 timing;layout(location=4) in vec4 color;uniform vec2 size;out vec2 uv;flat out vec4 tint;
void main(){vec2 q=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));vec2 p=(q-.5)*box.zw*(1.+timing.x*motion.z);float angle=pose.x+timing.y*motion.z,c=cos(angle),s=sin(angle);p=box.xy+motion.xy*motion.z+vec2(0.,motion.w*motion.z*motion.z)+vec2(c*p.x-s*p.y,s*p.x+c*p.y);gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);float id=pose.z;uv=(vec2(mod(id,${ATLAS_COLUMNS}.),floor(id/${ATLAS_COLUMNS}.))*${ATLAS_CELL}.+vec2(${ATLAS_PADDING}.)+q*${ATLAS_ART}.)/vec2(${ATLAS_WIDTH}.,${ATLAS_HEIGHT}.);tint=vec4(color.rgb,pose.y);}`;
const fragment=`#version 300 es
precision highp float;in vec2 uv;flat in vec4 tint;uniform sampler2D atlas;out vec4 color;void main(){color=texture(atlas,uv)*vec4(tint.rgb,1.)*tint.a;}`;
function art(kind:EffectStamp['kind']){const cv=document.createElement('canvas');cv.width=cv.height=ATLAS_ART;const g=cv.getContext('2d')!;
 if(kind==='lcd-flake'||kind==='backlight-film'){const film=kind==='backlight-film';g.translate(30,30);g.beginPath();if(film){g.moveTo(-23,-13);g.quadraticCurveTo(-9,-20,22,-13);g.quadraticCurveTo(11,3,23,18);g.lineTo(-20,13);g.quadraticCurveTo(-8,-1,-23,-13);}else{g.moveTo(-23,-15);g.lineTo(15,-23);g.lineTo(22,8);g.lineTo(4,22);g.lineTo(-20,11);}g.closePath();const z=g.createLinearGradient(-20,-18,23,19);z.addColorStop(0,film?'#afb6bf':'#20243b');z.addColorStop(.35,film?'#555d68':'#35334f');z.addColorStop(.58,film?'#d5d9de':'#181521');z.addColorStop(1,film?'#6b717a':'#3d485e');g.fillStyle=z;g.fill();g.strokeStyle=film?'#c6cbd3':'#9babc8';g.lineWidth=1.5;g.stroke();g.save();g.clip();for(let i=0;i<5;i++){g.strokeStyle=film?'rgba(220,224,229,.35)':['#44c6b8','#9d79db','#e8a2bf'][i%3];g.lineWidth=1.1;g.beginPath();g.moveTo(-27,-17+8*i);g.lineTo(27,-22+8*i);g.stroke();}g.restore();return cv;}
 if(kind==='pcb'||kind==='pcb-char'||kind==='copper'){
  const metal=kind==='copper',char=kind==='pcb-char';g.translate(30,30);g.beginPath();g.moveTo(-24,-13);g.lineTo(6,-25);g.lineTo(24,-7);g.lineTo(15,17);g.lineTo(-8,24);g.lineTo(-23,5);g.closePath();const gradient=g.createLinearGradient(-20,-20,22,20);gradient.addColorStop(0,metal?'#f7d797':char?'#4b4838':'#54876b');gradient.addColorStop(.45,metal?'#a75d29':char?'#282820':'#284936');gradient.addColorStop(1,metal?'#70401d':char?'#111715':'#152e26');g.fillStyle=gradient;g.fill();g.strokeStyle=metal?'#ecb773':char?'#8b7561':'#9baf89';g.lineWidth=2.5;g.stroke();g.save();g.clip();if(!metal){g.strokeStyle=char?'#8d6032':'#c99d55';g.lineWidth=2;for(let j=0;j<3;j++){g.beginPath();g.moveTo(-23,-10+j*9);g.lineTo(-2,-10+j*9);g.lineTo(8,1+j*9);g.lineTo(24,1+j*9);g.stroke();}g.fillStyle=char?'#a88d68':'#e0c17c';g.fillRect(-9,-15,7,5);g.fillRect(7,8,6,4);}else{g.strokeStyle='#fff0bd';g.lineWidth=2;g.beginPath();g.moveTo(-19,-11);g.lineTo(6,-20);g.stroke();}g.restore();return cv;
 }
 if(kind==='laser-vapor'||kind==='laser-rim'){const z=g.createRadialGradient(30,30,0,30,30,30);if(kind==='laser-rim'){z.addColorStop(0,'rgba(255,255,255,0)');z.addColorStop(.43,'rgba(255,255,255,0)');z.addColorStop(.72,'rgba(255,255,255,.93)');z.addColorStop(.87,'rgba(255,255,255,.26)');}else{z.addColorStop(0,'rgba(255,255,255,.74)');z.addColorStop(.45,'rgba(255,255,255,.43)');}z.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=z;g.fillRect(0,0,60,60);return cv;}
 if(kind==='drop'){g.drawImage(makeDrop(),0,0,60,60);return cv;}
 if(kind==='glass'){g.translate(30,30);paintGlassFleck(g,24);return cv;}
 if(kind==='spark'||kind==='white'){g.fillStyle=kind==='spark'?'#ffd492':'#fff';g.fillRect(0,0,60,60);return cv;}
 if(kind==='case'){
  // Brass cylinder silhouette: shaded barrel, raised rim and dark open end.
  const brass=g.createLinearGradient(0,4,0,56);
  for(const [p,color] of [[0,'#39200a'],[.16,'#78420d'],[.27,'#b87516'],[.36,'#e8ae40'],[.44,'#bc7a16'],[.65,'#93520c'],[.85,'#64330a'],[1,'#351a06']] as const)brass.addColorStop(p,color);
  g.fillStyle=brass;g.fillRect(7,5,45,50);
  g.fillStyle='#74400c';g.fillRect(4,3,7,54);g.fillStyle='#dba03b';g.fillRect(4,5,3,48);
  g.fillStyle='#382009';g.fillRect(13,6,3,48);
  g.fillStyle='#a56717';g.beginPath();g.ellipse(52,30,6,25,0,0,Math.PI*2);g.fill();
  g.fillStyle='#251307';g.beginPath();g.ellipse(53,30,3.5,19,0,0,Math.PI*2);g.fill();
  g.fillStyle='#f0bc59';g.fillRect(19,18,27,3);g.strokeStyle='#49270b';g.lineWidth=1.5;g.strokeRect(7,5,45,50);return cv;
 }
 if(kind==='shotgun-case'){
  const body=g.createLinearGradient(0,4,0,56);
  for(const [p,color] of [[0,'#360c12'],[.18,'#811824'],[.32,'#c73740'],[.43,'#a51f2c'],[.72,'#6c101b'],[1,'#360a12']] as const)body.addColorStop(p,color);
  g.fillStyle=body;g.fillRect(12,5,39,50);g.strokeStyle='#390c13';g.lineWidth=1.5;g.strokeRect(12,5,39,50);
  const metal=g.createLinearGradient(0,3,0,57);
  for(const [p,color] of [[0,'#4a290c'],[.23,'#b77922'],[.4,'#e6b14a'],[.65,'#9c5b15'],[1,'#462509']] as const)metal.addColorStop(p,color);
  g.fillStyle=metal;g.fillRect(4,3,13,54);g.fillStyle='#6e3c0d';g.fillRect(4,3,3,54);
  g.fillStyle='#e1aa43';g.fillRect(7,6,2,48);g.fillStyle='#602e10';g.fillRect(16,5,2,50);
  g.fillStyle='#dc6064';g.fillRect(20,16,27,3);
  for(let i=0;i<4;i++){g.fillStyle='#4b0c18';g.fillRect(23,30+i*5,24,1);}
  g.fillStyle='#7e1824';g.beginPath();g.ellipse(51,30,6,25,0,0,Math.PI*2);g.fill();
  g.fillStyle='#2d0d15';g.beginPath();g.ellipse(52,30,3.5,19,0,0,Math.PI*2);g.fill();return cv;
 }
 if(kind==='smg-smoke'){g.fillStyle='#c3ccd0';g.beginPath();g.arc(30,30,30,0,Math.PI*2);g.fill();return cv;}
 if(kind==='drill-smoke'||kind==='drill-dark'||kind==='saw-smoke'||kind==='bomb-smoke'){const dark=kind==='drill-dark',z=g.createRadialGradient(30,30,kind==='bomb-smoke'?0:3*60/64,30,30,30);z.addColorStop(0,kind==='bomb-smoke'?'rgb(45,42,39)':dark?'rgba(44,45,49,.8)':'rgba(130,135,139,.70)');if(kind!=='bomb-smoke')z.addColorStop(.48,dark?'rgba(65,66,70,.48)':'rgba(156,159,160,.40)');z.addColorStop(1,'rgba(100,105,110,0)');g.fillStyle=z;g.fillRect(0,0,60,60);return cv;}
 const color=kind==='heat'?'rgba(255,101,20,.7)':kind==='steam'?'rgba(226,242,250,.34)':'rgba(81,75,69,.32)',z=g.createRadialGradient(30,30,0,30,30,30);z.addColorStop(0,color);z.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=z;g.beginPath();g.arc(30,30,30,0,Math.PI*2);g.fill();return cv;}
export class EffectSprites{
 private gl:WebGL2RenderingContext;private p:WebGLProgram;private vao:WebGLVertexArrayObject;private buffer:WebGLBuffer;private tex:WebGLTexture;private size:WebGLUniformLocation|null;private sampler:WebGLUniformLocation|null;
 private data=new Float32Array(STRIDE*128);private capacity=65536;private offset=0;
 constructor(gl:WebGL2RenderingContext){this.gl=gl;this.p=program(gl,vertex,fragment);this.vao=gl.createVertexArray()!;this.buffer=gl.createBuffer()!;this.tex=gl.createTexture()!;this.size=gl.getUniformLocation(this.p,'size');this.sampler=gl.getUniformLocation(this.p,'atlas');
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.tex);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,ATLAS_WIDTH,ATLAS_HEIGHT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);for(let i=0;i<names.length;i++)gl.texSubImage2D(gl.TEXTURE_2D,0,i%ATLAS_COLUMNS*ATLAS_CELL+ATLAS_PADDING,Math.floor(i/ATLAS_COLUMNS)*ATLAS_CELL+ATLAS_PADDING,gl.RGBA,gl.UNSIGNED_BYTE,art(names[i]));gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.STREAM_DRAW);gl.bindVertexArray(this.vao);for(let i=0;i<5;i++){gl.enableVertexAttribArray(i);gl.vertexAttribDivisor(i,1);}}
 draw(items:readonly EffectStamp[],w:number,h:number){let n=0;for(const p of items){if(p.alpha<=0||p.w<=0||p.h<=0)continue;if(n+STRIDE>this.data.length){const d=new Float32Array(this.data.length*2);d.set(this.data);this.data=d;}const d=this.data;d[n++]=p.x;d[n++]=p.y;d[n++]=p.w;d[n++]=p.h;d[n++]=p.angle;d[n++]=p.alpha;d[n++]=names.indexOf(p.kind);d[n++]=0;d[n++]=p.vx??0;d[n++]=p.vy??0;d[n++]=p.age??0;d[n++]=p.accel??0;d[n++]=p.growth??0;d[n++]=p.spin??0;d[n++]=0;d[n++]=0;d[n++]=p.tint?.[0]??1;d[n++]=p.tint?.[1]??1;d[n++]=p.tint?.[2]??1;d[n++]=1;}
 if(!n)return;const gl=this.gl,bytes=n*4;gl.useProgram(this.p);gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);if(this.capacity<bytes||this.offset+bytes>this.capacity){this.capacity=Math.max(this.capacity,bytes*4);this.offset=0;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.STREAM_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,this.offset,this.data,0,n);for(let i=0;i<5;i++){gl.vertexAttribPointer(i,4,gl.FLOAT,false,STRIDE*4,this.offset+i*16);}this.offset+=bytes;
 gl.uniform2f(this.size,w,h);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.tex);gl.uniform1i(this.sampler,0);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n/STRIDE);gl.disable(gl.BLEND);}
}
