// Self-contained experimental vertical-surface liquid motion (logical 390x844).
export const W=390,H=844,MAX=500,TRAIL=5;
const cell=20;
export class LiquidMotion {
 constructor(n=30,seed=42){this.drops=[];this.bins=new Map();this.seed=seed>>>0;this.target=n;this.merges=0;this.emitted=0;this.time=0;this.reset(n,seed);}
 random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 create(x,y,r,age=0){return {x,y,ox:x,oy:y,r,age,vx:(this.random()-.5)*12,vy:15+this.random()*25,seed:this.random()*10000,trail:new Float32Array(TRAIL*2).fill(0),count:0,cursor:0,lastX:x,lastY:y};}
 reset(n=this.target,seed=42){this.target=Math.max(0,Math.min(MAX,n|0));this.seed=seed>>>0;this.drops.length=0;this.bins.clear();this.merges=this.emitted=this.time=0;for(let i=0;i<this.target;i++){const x=10+this.random()*370,y=12+this.random()*H*.84,r=3.2+this.random()*5.5;const d=this.create(x,y,r,this.random()*2);d.oy=y-12-this.random()*30;d.vy=22+this.random()*75;this.drops.push(d);} }
 emit(x,y,n=1){for(let i=0;i<n&&this.drops.length<MAX;i++){const d=this.create(Math.max(5,Math.min(W-5,x+(this.random()-.5)*15)),Math.max(0,y+(this.random()-.5)*10),3+this.random()*5);this.drops.push(d);this.emitted++;}}
 step(dt,refill=true){dt=Math.max(0,Math.min(.05,dt));this.time+=dt;
 for(const d of this.drops){d.age+=dt;d.vy=Math.min(180,d.vy+(30+3*d.r-1.1*d.vy)*dt);d.vx+=(Math.sin(d.seed+this.time*1.7)*6-2.4*d.vx)*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;if(d.x<d.r||d.x>W-d.r){d.x=Math.max(d.r,Math.min(W-d.r,d.x));d.vx*=-.4;}if(Math.hypot(d.x-d.lastX,d.y-d.lastY)>Math.max(2,d.r*.6)){d.trail[d.cursor*2]=d.lastX;d.trail[d.cursor*2+1]=d.lastY;d.cursor=(d.cursor+1)%TRAIL;d.count=Math.min(TRAIL,d.count+1);d.lastX=d.x;d.lastY=d.y;}}
 this.bins.clear();for(let i=0;i<this.drops.length;i++){const d=this.drops[i],key=Math.floor(d.x/cell)+':'+Math.floor(d.y/cell);let a=this.bins.get(key);if(!a)this.bins.set(key,a=[]);a.push(i);}
 for(let i=0;i<this.drops.length;i++){const a=this.drops[i];if(a.dead)continue;const gx=Math.floor(a.x/cell),gy=Math.floor(a.y/cell);let joined=false;
 for(let x=gx-1;x<=gx+1&&!joined;x++)for(let y=gy-1;y<=gy+1&&!joined;y++)for(const j of this.bins.get(x+':'+y)??[]){if(j<=i)continue;const b=this.drops[j];if(b.dead||Math.hypot(a.x-b.x,a.y-b.y)>(a.r+b.r)*.76)continue;const m=a.r*a.r,n=b.r*b.r;if(m+n>18*18)continue;a.x=(a.x*m+b.x*n)/(m+n);a.y=(a.y*m+b.y*n)/(m+n);a.vx=(a.vx*m+b.vx*n)/(m+n);a.vy=(a.vy*m+b.vy*n)/(m+n);a.r=Math.sqrt(m+n);a.lastX=a.x;a.lastY=a.y;a.count=0;b.dead=true;this.merges++;joined=true;break;}}
 let k=0;for(const d of this.drops)if(!d.dead&&d.y-d.r<H)this.drops[k++]=d;this.drops.length=k;
 if(refill)while(this.drops.length<this.target){this.drops.push(this.create(12+this.random()*366,8+this.random()*160,3+this.random()*5));this.emitted++;}
 }
}
