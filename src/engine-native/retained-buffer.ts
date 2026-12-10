export class RetainedBuffer{
 private gl:WebGL2RenderingContext;readonly buffer:WebGLBuffer;readonly vao:WebGLVertexArrayObject;
 private count=0;private mirror=new Float32Array(0);private capacity=0;
 constructor(gl:WebGL2RenderingContext,layout:readonly (readonly [number,number,number])[],stride:number,instance:boolean){this.gl=gl;this.buffer=gl.createBuffer()!;this.vao=gl.createVertexArray()!;gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);for(const [i,n,offset] of layout){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride,offset);if(instance)gl.vertexAttribDivisor(i,1);}}
 update(data:Float32Array,n:number,append=false){const gl=this.gl,at=append?this.count:0,total=at+n;gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  if(!append){this.count=n;if(!n){this.mirror=new Float32Array(0);if(this.capacity){gl.bufferData(gl.ARRAY_BUFFER,0,gl.STATIC_DRAW);this.capacity=0;}return 0;}if(this.capacity<n){this.capacity=Math.ceil(Math.max(n,1024)*1.5);gl.bufferData(gl.ARRAY_BUFFER,this.capacity*4,gl.STATIC_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,n);if(this.mirror.length){this.mirror=new Float32Array(0);}return n*4;}
  if(!n)return 0;
  // The append path is entered from empty storage or an earlier append.
  // If a previous non-append build exists, the caller resets first.
  if(at&&this.mirror.length<at)throw Error('Retained append requires append-managed storage');
  if(this.mirror.length<total){const next=new Float32Array(Math.max(total,1024,this.mirror.length*2));next.set(this.mirror.subarray(0,at));this.mirror=next;}
  this.mirror.set(data.subarray(0,n),at);this.count=total;
  if(total>this.capacity){this.capacity=this.mirror.length;gl.bufferData(gl.ARRAY_BUFFER,this.capacity*4,gl.STATIC_DRAW);gl.bufferSubData(gl.ARRAY_BUFFER,0,this.mirror,0,total);return total*4;}
  gl.bufferSubData(gl.ARRAY_BUFFER,at*4,data,0,n);return n*4;
 }
 seal(){this.mirror=new Float32Array(0);}
 dispose(){this.gl.deleteBuffer(this.buffer);this.gl.deleteVertexArray(this.vao);this.count=this.capacity=0;this.mirror=new Float32Array(0);}
 get length(){return this.count;}
}
