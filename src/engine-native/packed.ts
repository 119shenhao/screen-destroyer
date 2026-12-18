// Preserve one contiguous typed buffer per original flush. Views into
// unmodified runs remain valid until the owner records the mark again.
export function snapshot(data:Float32Array,n:number,previous?:Float32Array){
 const out=previous?.length===n?previous:new Float32Array(n);
 out.set(data.subarray(0,n));
 return out;
}
export function appendRun(target:Float32Array<ArrayBuffer>,offset:number,source:Float32Array,
 opacity:number,stride:number,alpha:number){
 const end=offset+source.length;
 if(end>target.length){
  const next=new Float32Array(Math.max(end,target.length*2));
  next.set(target);target=next;
 }
 target.set(source,offset);
 if(opacity<1)for(let i=offset+alpha;i<end;i+=stride)target[i]*=opacity;
 return target;
}
