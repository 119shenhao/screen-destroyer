export function fixture(){
 const active=new Set(),nodes=[];
 let peak=0;
 const param=()=>({value:1,setTargetAtTime(x){this.value=x;}});
 const node={connect(){return this;},disconnect(){}};
 globalThis.window={AudioContext:class{
  state='running';currentTime=1;destination={};
  createBuffer(_,n){const data=new Float32Array(n);return {getChannelData:()=>data};}
  createGain(){return {...node,gain:param()};}
  createBufferSource(){
   const s={...node,playbackRate:param(),start(){active.add(s);peak=Math.max(peak,active.size);},
    stop(t){if(!t)active.delete(s);},end(){active.delete(s);s.onended?.();}};
   if(nodes.length<32)nodes.push(s);
   return s;
  }
  async suspend(){this.state='suspended';}
  async close(){this.state='closed';}
 }};
 return {active,nodes,get peak(){return peak;}};
}
