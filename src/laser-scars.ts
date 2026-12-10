// Dry, opaque laser ablation. No fracture, board, liquid or fire primitives.
export const LASER_SUPPORT=18,LASER_MAX_DEPTH=2.25;
export type LaserCell={x:number;y:number;laserDepth:number};
export function laserLevel(depth:number){return depth>0?Math.max(1,Math.min(9,Math.ceil(depth*4))):0;}
export function laserRadius(level:number){return level>0?7.8+4.2*Math.sqrt((level-1)/8):0;}
const TAU=Math.PI*2;
export function makeLaserScar(level:number){
  const cv=document.createElement('canvas');cv.width=cv.height=72;
  const c=cv.getContext('2d');if(!c)return cv;
  const inner=laserRadius(level),outer=inner+5.5,r=36*inner/outer;
  const g=c.createRadialGradient(36,36,0,36,36,36);
  g.addColorStop(0,'#040405');g.addColorStop(r/36,'#070607');
  g.addColorStop((r+36)*.5/36,'rgba(44,29,24,.66)');g.addColorStop(1,'rgba(54,34,26,0)');
  c.fillStyle=g;c.fillRect(0,0,72,72);return cv;
}
export class LaserScars{
 private sprites=new Map<number,HTMLCanvasElement>();
 private sprite(level:number){let cv=this.sprites.get(level);if(!cv){cv=makeLaserScar(level);this.sprites.set(level,cv);}return cv;}
 draw(c:CanvasRenderingContext2D,cells:LaserCell[]){
  const scars=cells.filter(b=>b.laserDepth>0);if(!scars.length)return;
  c.save();c.globalAlpha=1;c.globalCompositeOperation='source-over';
  // Paint halos first, then all cores together: overlapping marks never tint
  // one another's black centers or show individual circular rims.
  for(const b of scars){const level=laserLevel(b.laserDepth),r=laserRadius(level)+5.5;c.drawImage(this.sprite(level),b.x-r,b.y-r,r*2,r*2);}
  c.beginPath();for(const b of scars){const r=laserRadius(laserLevel(b.laserDepth));c.moveTo(b.x+r,b.y);c.arc(b.x,b.y,r,0,TAU);}
  c.fillStyle='#040405';c.fill();c.restore();
 }
}
