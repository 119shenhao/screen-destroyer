// Retained geometry stays on the GPU. Reallocation uses GPU-to-GPU copy;
// only the new or changed vertex data crosses the JS/GL boundary.
export class RetainedBuffer{
 private gl:WebGL2RenderingContext;buffer:WebGLBuffer;readonly vao:WebGLVertexArrayObject;
 private layout:readonly (readonly [number,number,number])[];private stride:number;private instance:boolean;
 private count=0;private capacity=0;
 constructor(gl:WebGL2RenderingContext,layout:readonly (readonly [number,number,number])[],stride:number,instance:boolean){this.gl=gl;this.layout=layout;this.stride=stride;this.instance=instance;this.buffer=gl.createBuffer()!;this.vao=gl.createVertexArray()!;this.bindLayout();}
 private bindLayout(){const gl=this.gl;gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);for(const [i,n,offset] of this.layout){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,this.stride,offset);if(this.instance)gl.vertexAttribDivisor(i,1);}}
 private resize(capacity:number,preserve:number){const gl=this.gl,old=this.buffer,next=gl.createBuffer();if(!next)throw Error('Retained geometry buffer allocation failed');gl.bindBuffer(gl.COPY_WRITE_BUFFER,next);gl.bufferData(gl.COPY_WRITE_BUFFER,capacity*4,gl.STATIC_DRAW);if(preserve){gl.bindBuffer(gl.COPY_READ_BUFFER,old);gl.copyBufferSubData(gl.COPY_READ_BUFFER,gl.COPY_WRITE_BUFFER,0,0,preserve*4);}gl.bindBuffer(gl.COPY_READ_BUFFER,null);gl.bindBuffer(gl.COPY_WRITE_BUFFER,null);this.buffer=next;this.capacity=capacity;this.bindLayout();gl.deleteBuffer(old);}
 update(data:Float32Array,n:number,append=false){const gl=this.gl,at=append?this.count:0,total=at+n;
  if(!total){if(this.capacity){gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,0,gl.STATIC_DRAW);}this.count=this.capacity=0;return 0;}
  if(total>this.capacity||(!append&&total<this.capacity/4))this.resize(Math.max(64,Math.ceil(total*1.5/64)*64),at);
  gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);if(n)gl.bufferSubData(gl.ARRAY_BUFFER,at*4,data,0,n);this.count=total;return n*4;
 }
 // Completed chunks never need a CPU mirror. Trim significant spare capacity.
 seal(){if(this.count&&this.capacity>this.count*1.3)this.resize(this.count,this.count);}
 dispose(){this.gl.deleteVertexArray(this.vao);this.gl.deleteBuffer(this.buffer);this.count=this.capacity=0;}
 get length(){return this.count;}
}
