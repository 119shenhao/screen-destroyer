// Diagnostic-only counters, not a claim of GPU timing. No blocking readback.
type Counter={draws:number;instances:number;vertices:number;fbo:number;uploads:number;allocs:number};
const zero=():Counter=>({draws:0,instances:0,vertices:0,fbo:0,uploads:0,allocs:0});
export class RenderProbe{
 private frame=zero();private total=zero();private previous=0;private start=0;private since=0;private samples:number[]=[];private cpu:number[]=[];private overlay:HTMLDivElement;private frames=0;
 constructor(gl:WebGL2RenderingContext,private host:HTMLCanvasElement){
  this.overlay=document.createElement('div');Object.assign(this.overlay.style,{position:'fixed',top:'8px',left:'8px',zIndex:'99999',pointerEvents:'none',whiteSpace:'pre',font:'12px monospace',background:'rgba(0,0,0,.82)',color:'#fff',padding:'6px',borderRadius:'4px'});document.body.append(this.overlay);
  const wrap=(name:string,fn:(a:any[])=>void)=>{const obj=gl as unknown as Record<string,any>,original=obj[name];if(typeof original!=='function')return;obj[name]=(...a:any[])=>{fn(a);return original.apply(gl,a);};};
  wrap('drawArrays',a=>{this.frame.draws++;this.frame.instances++;this.frame.vertices+=Number(a[2]);});
  wrap('drawArraysInstanced',a=>{this.frame.draws++;this.frame.instances+=Number(a[3]);this.frame.vertices+=Number(a[2])*Number(a[3]);});
  wrap('drawElements',a=>{this.frame.draws++;this.frame.instances++;this.frame.vertices+=Number(a[1]);});
  wrap('bindFramebuffer',()=>this.frame.fbo++);
  wrap('bufferSubData',a=>{const d=a[2];this.frame.uploads+=a[4]!==undefined?a[4]*(d.BYTES_PER_ELEMENT??1):d?.byteLength??0;});
  wrap('bufferData',()=>this.frame.allocs++);wrap('texImage2D',()=>this.frame.allocs++);
 }
 begin(t:number){if(this.previous&&t-this.previous<1000)this.samples.push(t-this.previous);this.previous=t;this.start=performance.now();if(!this.since)this.since=t;this.frame=zero();}
 end(){this.frames++;this.cpu.push(performance.now()-this.start);for(const k of Object.keys(this.frame) as (keyof Counter)[])this.total[k]+=this.frame[k];if(this.previous-this.since<1000)return;
  const mean=(a:number[])=>a.reduce((s,v)=>s+v,0)/Math.max(1,a.length),p95=(a:number[])=>a.length?[...a].sort((x,y)=>x-y)[Math.floor((a.length-1)*.95)]:0;
  const report={fps:Math.round(1000/Math.max(1,mean(this.samples))),frameP95:+p95(this.samples).toFixed(1),cpuP95:+p95(this.cpu).toFixed(1),draws:Math.round(this.total.draws/this.frames),vertices:Math.round(this.total.vertices/this.frames),fbo:Math.round(this.total.fbo/this.frames),uploadKB:Math.round(this.total.uploads/this.frames/1024),allocs:+(this.total.allocs/this.frames).toFixed(1),atlas:this.host.dataset.effectAtlas??'0',pending:document.querySelector<HTMLElement>('#extra-damage')?.dataset.pendingTiles??'0',materialPending:document.querySelector<HTMLElement>('#material-cores')?.dataset.pendingTiles??'0'};
  this.host.dataset.perf=JSON.stringify(report);this.overlay.textContent='FPS '+report.fps+' | P95 '+report.frameP95+'ms\nCPU '+report.cpuP95+'ms | Draw '+report.draws+'\nFBO '+report.fbo+' | Upload '+report.uploadKB+'KB\nVerts '+report.vertices+' | Alloc '+report.allocs+'\nAtlas '+report.atlas+' | Pending '+report.pending+'/'+report.materialPending;
  this.total=zero();this.samples=[];this.cpu=[];this.frames=0;this.since=this.previous;
 }
}
