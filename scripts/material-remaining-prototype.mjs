// Experimental remaining-material geometry; no production imports.
function rectangle(x,y,X,Y){return [[[x,y],[X,y],[X,Y],[x,Y],[x,y]]];}

function poly(points){if(points.length<3||points.some(p=>p.length!==2||!p.every(Number.isFinite)))throw Error("invalid cut");return [[...points,points[0]]];}

function area(g){let sum=0;for(const p of g)for(let k=0;k<p.length;k++){const r=p[k];let a=0;for(let i=1;i<r.length-1;i++)a+=(r[i][0]-r[0][0])*(r[i+1][1]-r[0][1])-(r[i][1]-r[0][1])*(r[i+1][0]-r[0][0]);sum+=(k?-1:1)*Math.abs(a)*.5;}return sum;}

class RemainingTiles{
 constructor(ops,width,height,tile=64){
  if(![width,height,tile].every(Number.isFinite)||Math.min(width,height,tile)<=0)throw Error("bad size");
  this.ops=ops;this.width=width;this.height=height;this.tile=tile;this.cols=Math.ceil(width/tile);this.rows=Math.ceil(height/tile);
  this.tiles=new Map();this.empty=0;this.calls=0;this.skipped=0;
 }
 bounds(id){const x=(id%this.cols)*this.tile,y=Math.floor(id/this.cols)*this.tile;return rectangle(x,y,Math.min(x+this.tile,this.width),Math.min(y+this.tile,this.height));}
 groups(cuts){
  const groups=new Map();
  for(const points of cuts){const p=poly(points);let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;
   for(const [a,b] of points){x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b);}
   for(let j=Math.max(0,Math.floor(y/this.tile));j<Math.min(this.rows,Math.ceil(Y/this.tile));j++)
    for(let i=Math.max(0,Math.floor(x/this.tile));i<Math.min(this.cols,Math.ceil(X/this.tile));i++){
     const id=i+j*this.cols;let group=groups.get(id);if(!group)groups.set(id,group=[]);group.push(p);
    }
  }
  return groups;
 }
 remaining(id){return this.tiles.get(id)??[this.bounds(id)];}
 apply(cuts){
  // Compute before committing so a library failure cannot partially modify a volley.
  const updates=[];let calls=0,skipped=0;
  for(const [id,group] of this.groups(cuts)){
   const old=this.remaining(id);
   if(!old.length){skipped+=group.length;continue;}
   const next=this.ops.difference(old,...group);calls++;
   updates.push([id,next]);
  }
  for(const [id,next] of updates){this.tiles.set(id,next);if(!next.length)this.empty++;}
  this.calls+=calls;this.skipped+=skipped;
 }
 get complete(){return this.empty===this.cols*this.rows;}
 get solidArea(){let a=0;for(let id=0;id<this.cols*this.rows;id++)a+=area(this.remaining(id));return a;}
 get vertices(){let n=0;for(const g of this.tiles.values())for(const p of g)for(const r of p)n+=r.length;return n;}
 reset(){this.tiles.clear();this.empty=this.calls=this.skipped=0;}
}

class UnionReference extends RemainingTiles{
 constructor(...args){super(...args);this.covered=new Map();this.history=0;}
 apply(cuts){
  for(const [id,group] of this.groups(cuts)){
   const bound=this.bounds(id),old=this.covered.get(id)??[];
   const parts=group.map(p=>this.ops.intersection(bound,p)).filter(p=>p.length);
   this.history+=group.length;
   if(!parts.length)continue;
   if(old.length)parts.unshift(old);
   this.covered.set(id,this.ops.union(parts[0],...parts.slice(1)));this.calls+=1+group.length;
  }
 }
 remaining(id){const old=this.covered.get(id);return old?this.ops.difference(this.bounds(id),old):[this.bounds(id)];}
}

function assertSame(a,b){
 for(let id=0;id<a.cols*a.rows;id++){
  const A=a.remaining(id),B=b.remaining(id);
  if(!A.length||!B.length){if(A.length!==B.length)throw Error("empty tile mismatch "+id);continue;}
  const delta=a.ops.xor(A,B);
  if(delta.length)throw Error("nonempty symmetric difference tile "+id+" area "+area(delta));
 }
}

function rect(x,y,X,Y){return rectangle(x,y,X,Y)[0].slice(0,-1);}

function selfTest(ops){
 const eq=(x,y,m)=>{if(x!==y)throw Error(m+": "+x+" != "+y);};
 const a=new RemainingTiles(ops,128,64),b=new UnionReference(ops,128,64);
 for(const cuts of [[rect(0,0,63.99,64),rect(64.01,0,128,64)],[rect(63.98,0,64.02,64)]]){
  a.apply(cuts);b.apply(cuts);assertSame(a,b);
  if(cuts.length===2){eq(a.complete,false,"sliver");if(!(a.solidArea>1.27&&a.solidArea<1.29))throw Error("sliver area");}
 }
 eq(a.complete,true,"full");let calls=a.calls;for(let i=0;i<100;i++)a.apply([rect(0,0,128,64)]);eq(a.calls,calls,"empty skips");eq(a.skipped,200,"skips");
 a.reset();eq(a.complete,false,"reset");eq(a.solidArea,8192,"reset area");
 const c=new RemainingTiles(ops,64,64),d=new UnionReference(ops,64,64);
 const rings=[rect(0,0,64,20),rect(0,44,64,64),rect(0,20,20,44),rect(44,20,64,44)];
 for(const p of rings){c.apply([p]);d.apply([p]);assertSame(c,d);}
 eq(c.solidArea,576,"interior island");eq(c.complete,false,"island retained");c.apply([rect(20,20,44,44)]);eq(c.complete,true,"last island");
 const failOps={...ops,difference:(...args)=>{throw Error("injected");}};
 const atomic=new RemainingTiles(failOps,128,64);let failed=false;try{atomic.apply([rect(0,0,128,64)]);}catch{failed=true;}eq(failed,true,"error");eq(atomic.tiles.size,0,"atomic");
 return {sliver:"pass",island:"pass",emptySkip:"pass",reset:"pass",failedBatch:"pass"};
}

function batches(n,saturated=false){
 let seed=0x42ab1234;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const out=[];
 for(let i=0;i<n;i++){
  const q=[];
  if(saturated&&i===0)q.push(rect(0,0,128,128));
  for(let j=0;j<8;j++){
   const x=64+(rnd()-.5)*90,y=64+(rnd()-.5)*90,r=5+rnd()*7;
   q.push(Array.from({length:12},(_,k)=>{const a=k*Math.PI/6,rr=r*(.9+rnd()*.2);return [x+rr*Math.cos(a),y+rr*Math.sin(a)];}));
  }
  out.push(q);
 }return out;
}

function benchmark(ops,n,saturated){
 const input=batches(n,saturated),a=new RemainingTiles(ops,128,128),b=new UnionReference(ops,128,128);
 const now=()=>typeof performance!=="undefined"?performance.now():Date.now();
 let start=now();for(const q of input)a.apply(q);const remainingMs=now()-start;
 start=now();for(const q of input)b.apply(q);const unionMs=now()-start;
 // Exact XOR can expose roundoff differences. Never erase them with an area epsilon.
 let mismatchedTiles=0,maxDeltaArea=0,errors=[];
 for(let id=0;id<4;id++){
  const A=a.remaining(id),B=b.remaining(id);
  try{const delta=!A.length?B:!B.length?A:ops.xor(A,B);if(delta.length){mismatchedTiles++;maxDeltaArea=Math.max(maxDeltaArea,area(delta));}}
  catch(e){errors.push(String(e));}
 }
 return {batches:n,saturated,remainingMs,unionMs,remainingCalls:a.calls,unionCalls:b.calls,skipped:a.skipped,remainingVertices:a.vertices,referenceHistoryCount:b.history,remainingArea:a.solidArea,unionArea:b.solidArea,mismatchedTiles,maxDeltaArea,errors};
}
export {RemainingTiles,UnionReference,assertSame,selfTest,batches,benchmark};
