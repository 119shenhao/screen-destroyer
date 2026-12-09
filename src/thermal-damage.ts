// Thermal penetration is separate from cosmetic char and other weapons' holes.
export const THERMAL_SUPPORT=34;
export function thermalStage(depth:number){return depth>=2.65?4:depth>=1.35?3:depth>=.70?2:depth>=.24?1:0;}
export function thermalWeight(distance:number){return .12+.88*Math.pow(Math.max(0,1-distance/30),1.6);}
export type ThermalCell={x:number;y:number;seed:number;thermalDepth:number};
const TAU=Math.PI*2;
function rng(seed:number){let n=(Math.floor(seed*1373197)>>>0)||1;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
type P=[number,number];
function crack(c:CanvasRenderingContext2D,pts:P[],width:number,alpha:number){
 const trace=(dx:number,dy:number)=>{c.beginPath();c.moveTo(pts[0][0]+dx,pts[0][1]+dy);for(let i=1;i<pts.length;i++)c.lineTo(pts[i][0]+dx,pts[i][1]+dy);};
 trace(.5,.65);c.strokeStyle='rgba(16,12,19,'+alpha*.85+')';c.lineWidth=width+.75;c.stroke();
 trace(0,0);c.strokeStyle='rgba(233,241,244,'+alpha+')';c.lineWidth=width;c.stroke();
}
function thermalCracks(c:CanvasRenderingContext2D,b:ThermalCell){
 const r=rng(b.seed),n=2+Math.floor(r()*2),shift=r()*TAU;
 for(let i=0;i<n;i++){
  let a=shift+(i+r()*.65)*TAU/n,reach=15+r()*15;
  const pts:P[]=[[b.x+Math.cos(a)*3,b.y+Math.sin(a)*3]];
  for(let j=1;j<=4;j++){a+=(r()-.5)*.72;const d=reach*j/4;pts.push([b.x+Math.cos(a)*d,b.y+Math.sin(a)*d]);}
  crack(c,pts.slice(0,4),.45+r()*.35,.55+r()*.25);
  crack(c,pts.slice(3),.35,.42);
  const p=pts[1+Math.floor(r()*2)],ang=a+(r()<.5?-1:1)*(.65+r()*.7),len=5+r()*6;
  crack(c,[p,[p[0]+Math.cos(ang)*len*.5,p[1]+Math.sin(ang)*len*.5],[p[0]+Math.cos(ang+.25)*len,p[1]+Math.sin(ang+.25)*len]],.35,.52);
 }
}
// Stable jagged overlapping silhouettes; each depth pass is drawn as one union,
// so older glass or adjacent shallower cells never cover exposed board or holes.
function shape(c:CanvasRenderingContext2D,b:ThermalCell,radius:number){
 const r=rng(b.seed+19),shift=r()*TAU;
 for(let i=0;i<14;i++){const a=shift+i*TAU/14,d=radius*(.86+r()*.28),x=b.x+Math.cos(a)*d,y=b.y+Math.sin(a)*d;if(i===0)c.moveTo(x,y);else c.lineTo(x,y);}
 c.closePath();
}
export function paintThermalDamage(c:CanvasRenderingContext2D,cells:ThermalCell[],getBoard:()=>HTMLCanvasElement,w:number,h:number){
 const cracked=cells.filter(b=>thermalStage(b.thermalDepth)>0);
 if(!cracked.length)return;
 c.save();c.lineCap='round';c.lineJoin='round';
 // Draw the veins first, then conceal them under the union of all removed layers.
 for(const b of cracked)thermalCracks(c,b);
 const lcd=cracked.filter(b=>thermalStage(b.thermalDepth)>=2),board=lcd.filter(b=>thermalStage(b.thermalDepth)>=3),holes=board.filter(b=>thermalStage(b.thermalDepth)>=4);
 function fill(list:ThermalCell[],radius:number,color:string){if(!list.length)return;c.beginPath();for(const b of list)shape(c,b,radius);c.fillStyle=color;c.fill();}
 fill(lcd,12,'#402c25');fill(lcd,10.7,'#14151b');
 fill(board,10,'#342a23');fill(board,8.8,'#171a16');
 if(board.length){c.save();c.beginPath();for(const b of board)shape(c,b,7.9);c.clip();c.drawImage(getBoard(),0,0,w,h);c.restore();}
 fill(holes,8.8,'#30261e');fill(holes,7.5,'#13100f');fill(holes,6.5,'#030405');
 c.restore();
}
