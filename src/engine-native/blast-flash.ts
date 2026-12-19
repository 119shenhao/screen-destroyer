import {program} from './renderer.ts';
import {ink} from './shapes.ts';

// One immutable triangle for the screen and the original 32-sided two
// gradient bands. No board samplers or material branches for flash pixels.
// Each flash stays between the preceding smoke and its own rings.
export function flashMesh(){
 const data:number[]=[];
 const point=(x:number,y:number,color:number,alpha:number)=>data.push(x+0,y+0,...ink(color,alpha));
 point(-1,-1,0xfff6cf,.16);point(3,-1,0xfff6cf,.16);point(-1,3,0xfff6cf,.16);
 const edge=(i:number,r:number)=>point(Math.cos(i%32*Math.PI/16)*r,Math.sin(i%32*Math.PI/16)*r,
  r===0?0xfffff5:r===1?0xff7216:0xffd166,r===0?1:r===1?0:.85);
 for(let i=0;i<32;i++){edge(i,0);edge(i,.3);edge(i+1,.3);}
 for(let i=0;i<32;i++){
  edge(i,.3);edge(i,1);edge(i+1,1);
  edge(i,.3);edge(i+1,1);edge(i+1,.3);
 }
 return new Float32Array(data);
}
export class BlastFlash{
 private gl:WebGL2RenderingContext;
 private p:WebGLProgram;
 private vao:WebGLVertexArrayObject;
 private params:WebGLUniformLocation|null;
 private size:WebGLUniformLocation|null;
 private count:number;
 constructor(gl:WebGL2RenderingContext){
  this.gl=gl;
  this.p=program(gl,`#version 300 es
   layout(location=0) in vec2 position;
   layout(location=1) in vec4 tint;
   uniform vec4 params;
   uniform vec2 size;
   out vec4 color;
   void main(){
    vec2 p=(params.xy+params.z*position)/size;
    gl_Position=vec4(gl_VertexID<3?position:vec2(p.x*2.-1.,1.-p.y*2.),0.,1.);
    color=vec4(tint.rgb,tint.a*params.w);
   }`,`#version 300 es
   precision highp float;
   in vec4 color;
   out vec4 frag;
   void main(){frag=vec4(color.rgb*color.a,color.a);}`);
  this.params=gl.getUniformLocation(this.p,'params');this.size=gl.getUniformLocation(this.p,'size');
  const mesh=flashMesh();this.count=mesh.length/6;
  this.vao=gl.createVertexArray()!;gl.bindVertexArray(this.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,24,0);
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,24,8);
 }
 draw(x:number,y:number,age:number,h:number){
  const gl=this.gl;
  gl.useProgram(this.p);gl.bindVertexArray(this.vao);
  gl.uniform2f(this.size,390,h);gl.uniform4f(this.params,x,y,45+age*600,1-age/.13);
  gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.drawArrays(gl.TRIANGLES,0,this.count);
 }
}
