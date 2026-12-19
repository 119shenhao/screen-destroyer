// Opt-in preview only. Never wait for the GPU. A disjoint clock invalidates
// every outstanding query. CPU submission and RAF gaps are separate metrics.
type Timer={TIME_ELAPSED_EXT:number;GPU_DISJOINT_EXT:number};
type Sample={query:WebGLQuery;phase:number};
export class GpuSampler{
 private gl:WebGL2RenderingContext;
 private ext?:Timer;
 private active?:Sample;
 private pending:Sample[]=[];
 private tick=0;
 readonly maxima=[0,0,0];
 constructor(gl:WebGL2RenderingContext){
  this.gl=gl;this.ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')??undefined;
 }
 get supported(){return !!this.ext;}
 start(phase:number){
  const gl=this.gl,e=this.ext;
  if(!e||this.tick++%8!==0||gl.isContextLost())return;
  const head=this.pending[0];
  if(head&&gl.getQueryParameter(head.query,gl.QUERY_RESULT_AVAILABLE)){
   if(gl.getParameter(e.GPU_DISJOINT_EXT))this.clear();
   else{
    const ms=gl.getQueryParameter(head.query,gl.QUERY_RESULT)/1e6;
    if(Number.isFinite(ms))this.maxima[head.phase]=Math.max(this.maxima[head.phase],ms);
    gl.deleteQuery(head.query);this.pending.shift();
   }
  }
  if(this.pending.length>=3)return;
  const query=gl.createQuery();
  if(!query)return;
  this.active={query,phase};gl.beginQuery(e.TIME_ELAPSED_EXT,query);
 }
 end(){
  if(!this.active)return;
  if(!this.gl.isContextLost()){
   this.gl.endQuery(this.ext!.TIME_ELAPSED_EXT);
   this.pending.push(this.active);
  }
  this.active=undefined;
 }
 private clear(){
  for(const s of this.pending)this.gl.deleteQuery(s.query);
  this.pending.length=0;
 }
 reset(){this.end();this.clear();this.tick=0;this.maxima.fill(0);}
}
