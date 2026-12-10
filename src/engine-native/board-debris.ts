import type {EffectStamp} from './effect-sprites.ts';
import type {NativeScene} from './scene.ts';
type Tool='hammer'|'smg'|'shotgun'|'bomb'|'drill'|'saw';
type Chip=EffectStamp&{born:number;life:number};
const TAU=Math.PI*2,counts:Record<Tool,number>={hammer:10,smg:6,shotgun:4,bomb:30,drill:7,saw:7};
// Separate material sprites, shared native foreground instance batch.
// Reuse objects after expiration; keep existing particles at capacity.
export class BoardDebris{
 private live:Chip[]=[];private pool:Chip[]=[];private stamps:EffectStamp[]=[];private total=0;private lcdTotal=0;private filmTotal=0;private host:NativeScene;private game:HTMLElement;
 constructor(host:NativeScene,game:HTMLElement){this.host=host;this.game=game;}
 get animating(){return this.live.length>0;}
 emit(x:number,y:number,t:number,tool:Tool,dir?:number,scale=1,material:2|3|4=4){
  const blast=tool==='bomb',n=Math.min(Math.ceil(counts[tool]*scale),Math.max(0,384-this.live.length));
  for(let i=0;i<n;i++){const q=this.pool.pop()??({} as Chip),a=dir===undefined?i/Math.max(n,1)*TAU+(Math.random()-.5)*.65:dir+(Math.random()-.5)*2.5,metal=material===4&&i%4===1,spark=material===4&&blast&&i%9===8,size=spark?1.6:metal?1.4+Math.random()*2.4:3+Math.random()*(blast?7:3),speed=(75+Math.random()*160)*(blast?1.65:1)*(metal?1.2:1);
   Object.assign(q,{kind:material===2?'lcd-flake':material===3?'backlight-film':spark?'spark':metal?'copper':i%3===0?'pcb-char':'pcb',x,y,w:spark?size*3:size*1.65,h:spark?size*.5:material===3?size*.64:size*(.75+Math.random()*.55),angle:Math.random()*TAU,alpha:1,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed-65,age:0,accel:(material===3?150:material===2?245:360)+Math.random()*130,spin:(Math.random()-.5)*(material===3?30:18),born:t,life:spark?.19+Math.random()*.16:.65+Math.random()*.65});this.live.push(q);
  }if(material===4)this.total+=n;else if(material===3)this.filmTotal+=n;else this.lcdTotal+=n;this.game.dataset.boardDebrisEmitted=String(this.total);this.game.dataset.backlightDebrisEmitted=String(this.filmTotal);this.game.dataset.lcdDebrisEmitted=String(this.lcdTotal);
 }
 draw(t:number){let write=0;const stamps=this.stamps;stamps.length=0;for(const p of this.live){const age=Math.max(0,t-p.born);if(age>=p.life){this.pool.push(p);continue;}p.age=age;p.alpha=Math.min(1,(p.life-age)/.22);this.live[write++]=p;stamps.push(p);}this.live.length=write;this.host.setForeground('pcb-debris',stamps);this.game.dataset.boardDebrisActive=String(write);}
 reset(){for(const p of this.live)this.pool.push(p);this.live.length=this.stamps.length=0;this.total=this.lcdTotal=this.filmTotal=0;this.game.dataset.backlightDebrisEmitted=this.game.dataset.lcdDebrisEmitted='0';this.host.setForeground('pcb-debris',[]);this.game.dataset.boardDebrisEmitted=this.game.dataset.boardDebrisActive='0';}
}
