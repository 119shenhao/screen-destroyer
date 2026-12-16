export const limits=[12,8,6] as const;
export const priority=(kind:string)=>kind==='coin'||kind==='coin-count'?0:
 kind.startsWith('ui-')?1.5:kind==='squash'||kind==='drill-bug'?2:kind.startsWith('growth-')?4:1;
export const bounded=(x:number,min:number,max:number)=>Number.isFinite(x)?Math.max(min,Math.min(max,x)):min;

// A slow frame alone (e.g. startup) shouldn't change the mix.
export class FrameBudget {
 tier=0;
 private last=0;
 private slow=0;
 private fast=0;
 reset(){this.last=this.slow=this.fast=0;}
 sample(now:number){
  const dt=now-this.last;
  this.last=now;
  if(dt<=0||dt>1000){this.slow=this.fast=0;return;}
  this.slow=dt>(this.tier?32:23)?this.slow+Math.min(dt,100):0;
  this.fast=dt<(this.tier===2?25:19)?this.fast+dt:0;
  if(this.slow>=1200&&this.tier<2){this.tier++;this.reset();}
  if(this.fast>=5000&&this.tier>0){this.tier--;this.reset();}
 }
}

// No per-event queue or timeout. Select representatives within one window.
export class Bucket<T>{
 readonly items:T[]=[];
 count=0;
 private score:(item:T)=>number;
 private capacity:number;
 constructor(capacity:number,score:(item:T)=>number){this.capacity=capacity;this.score=score;}
 add(item:T){
  this.count++;
  let i=this.items.length;
  while(i&&this.score(item)>this.score(this.items[i-1]))i--;
  if(i>=this.capacity)return;
  if(this.items.length===this.capacity)this.items.pop();
  this.items.splice(i,0,item);
 }
 clear(){this.items.length=this.count=0;}
}
