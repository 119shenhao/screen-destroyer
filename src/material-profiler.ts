// Bounded, opt-in synchronous CPU instrumentation. Inclusive child timings
// overlap their parents; no GPU timing or persistence is implied.
export type MaterialSpan = 'shotgun'|'hit'|'sync'|'query'|'mark'|'dose'|'flush'|'generate'|'commit'|'candidates'|'mask'|'exposed-clip'|'split'|'clip-first'|'clip-retry'|'clip-fallback'|'clip-local'|'clip-covered'|'bug-hit'|'acid-step'|'acid-sync'|'acid-coverage'|'acid-bugs'|'acid-extra-draw'|'acid-surface-draw'|'acid-paint'|'acid-liquid'|'acid-present';
type Metric={calls:number;total:number;max:number;detail:string};
type Metrics=Partial<Record<MaterialSpan,Metric>>;
type Root={name:MaterialSpan;metrics:Metrics;duration:number;detail:string};
export class MaterialProfiler{
 enabled=false;
 private clock:()=>number;
 private active?:Root;
 private metrics:Metrics={};
 private peaks:Partial<Record<MaterialSpan,Root>>={};
 constructor(clock=()=>performance.now()){this.clock=clock;}
 setEnabled(enabled:boolean){this.enabled=enabled;this.reset();}
 reset(){this.active=undefined;this.metrics={};this.peaks={};}
 private add(target:Metrics,name:MaterialSpan,elapsed:number,detail:string){
  let m=target[name];
  if(!m)target[name]=m={calls:0,total:0,max:-1,detail:''};
  m.calls++;m.total+=elapsed;
  if(elapsed>m.max){m.max=elapsed;m.detail=detail;}
 }
 run<T>(name:MaterialSpan,work:()=>T,detail?:()=>string,root=false):T{
  if(!this.enabled||(!root&&!this.active))return work();
  const owner=!this.active;
  const scope=this.active??{name,metrics:{},duration:0,detail:''};
  if(owner)this.active=scope;
  const start=this.clock();
  try{return work();}
  finally{
   const elapsed=Math.max(0,this.clock()-start);
   // Detail generation is sampled only for a new peak, not every point query.
   const wanted=elapsed>(scope.metrics[name]?.max??-1)||elapsed>(this.metrics[name]?.max??-1);
   let note='';
   if(wanted&&detail){try{note=detail().slice(0,100);}catch{/* diagnostics cannot mask gameplay errors */}}
   this.add(scope.metrics,name,elapsed,note);
   this.add(this.metrics,name,elapsed,note);
   if(owner){
    this.active=undefined;scope.duration=elapsed;scope.detail=note;
    if(elapsed>(this.peaks[name]?.duration??-1))this.peaks[name]=scope;
   }
  }
 }
 snapshot(){
  const copy=(m:Metrics):Metrics=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,{...v}]));
  const peaks:Partial<Record<MaterialSpan,Root>>={};
  for(const [name,r] of Object.entries(this.peaks))if(r)peaks[name as MaterialSpan]={...r,metrics:copy(r.metrics)};
  return {metrics:copy(this.metrics),peaks};
 }
}
export const materialProfiler=new MaterialProfiler();
