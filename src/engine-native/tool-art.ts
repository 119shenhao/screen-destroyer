import {roundedPath} from '../webkit.ts';
// Static, original game sprite artwork. Local bounds and animation anchors
// match the previous assets. Only the existing ModelBatch draws each frame.
type Pt=[number,number];
type Fill=string|CanvasGradient;
const TAU=Math.PI*2;
function kit(c:CanvasRenderingContext2D){
 c.lineJoin='round';c.lineCap='round';
 const g=(x:number,y:number,X:number,Y:number,colors:string[])=>{const v=c.createLinearGradient(x,y,X,Y);colors.forEach((k,i)=>v.addColorStop(i/(colors.length-1),k));return v;};
 const steel=(y:number,Y:number)=>g(0,y,0,Y,['#edf6fc','#9fb2c3','#566978','#bdcbd5','#394b5a','#1b2a35']);
 const dark=(y:number,Y:number)=>g(0,y,0,Y,['#8393a0','#3a4956','#1d2934','#101923','#546675']);
 const poly=(p:Pt[],f:Fill,s='#23313c',w=.75)=>{c.beginPath();c.moveTo(...p[0]);for(const q of p.slice(1))c.lineTo(...q);c.closePath();c.fillStyle=f;c.fill();if(w){c.strokeStyle=s;c.lineWidth=w;c.stroke();}};
 const rr=(x:number,y:number,w:number,h:number,r:number,f:Fill,s='#23313c',lw=.7)=>{c.beginPath();roundedPath(c,x,y,w,h,r);c.fillStyle=f;c.fill();if(lw){c.strokeStyle=s;c.lineWidth=lw;c.stroke();}};
 const line=(p:Pt[],s:string,w=.65)=>{c.beginPath();c.moveTo(...p[0]);for(const q of p.slice(1))c.lineTo(...q);c.strokeStyle=s;c.lineWidth=w;c.stroke();};
 const dot=(x:number,y:number,r:number,f:Fill,s='#27323c',w=.45)=>{c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=f;c.fill();if(w){c.strokeStyle=s;c.lineWidth=w;c.stroke();}};
 const bolt=(x:number,y:number,r=1.6)=>{dot(x,y,r,steel(y-r,y+r));line([[x-r*.6,y],[x+r*.6,y]],'#263742',.55);};
 const grain=(x:number,y:number,w:number,h:number,n=20)=>{for(let i=0;i<n;i++){const X=x+(i*17%97)/97*w,Y=y+(i*29%89)/89*h;line([[X,Y],[Math.min(x+w,X+1.2+i%3),Y+.08]],i%2?'#e6f4ff28':'#14243132',.24);}};
 const grip=(p:Pt[],x:number,y:number,w:number,h:number)=>{poly(p,dark(y,y+h));c.save();c.clip();for(let i=0;i<8;i++){const Y=y+5+i*(h-7)/8;line([[x,Y],[x+w,Y-2]],'#0b131bcc',1.2);line([[x,Y-1],[x+w,Y-3]],'#a2b6c34a',.55);}c.restore();};
 return {g,steel,dark,poly,rr,line,dot,bolt,grain,grip};
}
export const TOOL_ART_REV='forged-tools-v1';
export const SHOTGUN_ART_REV='shotgun-grip-v2';
export function paintDrillBit(c:CanvasRenderingContext2D){
 const {steel,poly,line}=kit(c);
 poly([[0,0],[5,-3.1],[44,-3.1],[44,3.1],[5,3.1]],steel(-3.1,3.1));
 line([[5,-2.6],[43,-2.6]],'#f5fcff',.7);line([[5,2.5],[43,2.5]],'#2a3c4a',.65);
}
export function paintDrillBody(c:CanvasRenderingContext2D){
 const {g,steel,dark,poly,rr,line,bolt,grain,grip}=kit(c);
 poly([[43,-8],[58,-10],[65,-7],[65,7],[58,10],[43,8]],steel(-10,10));
 for(let i=0;i<5;i++){const x=45+i*3.2;line([[x,-7],[x,7]],'#182733',1.15);line([[x+.8,-6],[x+.8,6]],'#c1d4e1aa',.6);}
 const yellow=g(0,-17,0,17,['#fff1a0','#f9ca46','#dba221','#a46d11','#f1ba2d','#68440e']);
 poly([[64,-13],[86,-17],[126,-16],[138,-8],[138,11],[127,17],[77,15],[64,9]],yellow,'#593c17',1);
 poly([[64,-13],[86,-17],[126,-16],[134,-11],[86,-12],[67,-8]],'#ffe27b','#c99629',.55);
 poly([[69,8],[82,12],[126,13],[137,8],[137,12],[127,17],[77,15]],'#8c601b','#61451b');
 rr(72,-7,11,14,2,dark(-7,7));rr(87,-8,40,15,3,dark(-8,7),'#644815');
 for(let i=0;i<7;i++){const x=91+i*4.7;line([[x,-5],[x,4]],'#111b25',1.3);line([[x+.9,-4],[x+.9,4]],'#9aaeba80',.55);}
 grip([[108,11],[125,11],[134,47],[114,49],[102,32]],105,14,29,34);
 rr(103,15,8,9,2,dark(15,24));
 poly([[108,44],[139,44],[144,57],[105,57]],g(0,44,0,57,['#ffe17a','#d4a42a','#7b5315','#29343f']),'#56431f');
 rr(107,53,36,5,2,dark(53,58));line([[110,45],[138,45]],'#fff0a2',.8);
 bolt(69,-9);bolt(132,7);grain(86,-14,35,4,15);
}
export function paintSawGuide(c:CanvasRenderingContext2D){
 const {g,steel,rr,line,bolt,grain}=kit(c);
 rr(0,-13,122,26,13,steel(-13,13),'#25333d',1.5);
 rr(5,-8,116,16,8,g(0,-8,0,8,['#f0f7fb','#b4c3cc','#879ba8','#d0dce3','#657b89']),'#718795');
 line([[12,-7],[107,-7]],'#f4fbffcf',.75);line([[12,7],[108,7]],'#24394699',.65);grain(14,-5,93,10,42);bolt(13,0,2.4);bolt(110,0,2.4);
}
export function paintSawMotor(c:CanvasRenderingContext2D){
 const {g,dark,steel,rr,line,bolt,poly,grain}=kit(c);
 const handle=(p:Pt[])=>{line(p,'#15212a',9);line(p,'#526574',5.5);line(p,'#b2c4d16c',1.4);};
 handle([[132,-19],[141,-38],[177,-36],[186,-15]]);
 rr(115,-22,78,48,9,g(0,-22,0,26,['#ffda8b','#ff9c36','#e06514','#9f3510','#df641e','#633018']),'#66381e',1.1);
 poly([[120,-20],[179,-20],[189,-13],[180,-10],[126,-12]],'#ffb768','#d35a20',.55);
 rr(128,-12,43,28,5,dark(-12,16),'#763b1b');
 for(let i=0;i<6;i++){const x=134+i*5.6;rr(x,-6,2.8,17,1,'#101c26','#738896',.4);}
 rr(113,-19,10,42,3,steel(-19,23),'#253540');rr(177,-13,14,25,4,dark(-13,12));
 bolt(123,-14);bolt(185,18);grain(125,18,42,4,15);
 handle([[188,6],[213,11],[218,32],[181,32],[175,24]]);
}
export function paintSawLink(c:CanvasRenderingContext2D,odd:boolean){
 const {steel,dark,rr,poly,dot}=kit(c);
 rr(-2.5,-2,5,4,1,dark(-2,2),'#1d2a33',.35);
 poly([[-2,-1.4],[-1.8,-3.8],[1.8,-3.8],[2.4,-1.8],[1.1,-.8]],odd?steel(-4,0):dark(-4,0),'#334552',.35);dot(0,.4,.62,'#a9bbc7','#263746',.3);
}
// Smooth black metal sphere matching the approved dock icon; no panel or stripe.
// Keep the original orb center and the animated fuse tip at (13,-34).
export function paintBombOrb(c:CanvasRenderingContext2D,bright:boolean){
 const {g,rr,line,dot}=kit(c);
 const orb=c.createRadialGradient(-10,-11,.5,0,0,22);
 [[0,'#e6eff6'],[.16,'#a7b5c0'],[.34,'#59636d'],[.55,'#303943'],[.78,'#141a22'],[1,'#0b1017']].forEach(([p,k])=>orb.addColorStop(Number(p),String(k)));
 dot(0,0,21,orb,'#65717d',.55);
 c.save();c.clip();
 const warm=c.createRadialGradient(14,-15,0,14,-15,20);warm.addColorStop(0,bright?'#ffb64ac7':'#ffb64a91');warm.addColorStop(.32,'#d87c3b68');warm.addColorStop(1,'#ad5c2000');c.fillStyle=warm;c.fillRect(-22,-22,44,44);
 c.save();c.translate(-10,-11);c.rotate(-.56);c.scale(1,.6);const shine=c.createRadialGradient(0,0,0,0,0,8);shine.addColorStop(0,'#fff');shine.addColorStop(.32,'#eef8ffbb');shine.addColorStop(1,'#d9ecff00');c.fillStyle=shine;c.fillRect(-8,-8,16,16);c.restore();
 const rim=c.createRadialGradient(9,16,0,9,16,10);rim.addColorStop(0,'#5683b452');rim.addColorStop(1,'#5683b400');c.fillStyle=rim;c.fillRect(-22,-22,44,44);c.restore();
 rr(-8,-24,16,6,2,g(-8,-24,8,-18,['#b7c3ce','#5a6672','#202830','#84919b']),'#27313a',.65);
 rr(-6,-27,12,5,2,g(-6,-27,6,-22,['#dce3e8','#3c4853','#171d25','#7a8791']),'#202730',.6);
 c.beginPath();c.moveTo(0,-25);c.quadraticCurveTo(1,-39,13,-34);c.strokeStyle='#644022';c.lineWidth=4.5;c.stroke();c.strokeStyle='#d1a269';c.lineWidth=3;c.stroke();c.strokeStyle='#ffe2a1';c.lineWidth=.8;c.stroke();
 for(const [x,y] of [[1,-28],[2,-30.5],[4,-32.5],[7,-34],[10,-34.5]])line([[x-1,y-.4],[x+1,y+1]],'#9a653b',.7);
 const f=c.createRadialGradient(13,-34,0,13,-34,bright?11:9);f.addColorStop(0,'#fff');f.addColorStop(.18,'#fff0a3');f.addColorStop(.48,'#ff9b39ac');f.addColorStop(1,'#ff850000');c.fillStyle=f;c.fillRect(2,-45,22,22);
}
export function paintTeslaCoil(c:CanvasRenderingContext2D,on:boolean){
 const {g,steel,dark,rr,poly,line,dot,bolt,grip}=kit(c);
 poly([[-79,-14],[-72,-18],[-42,-18],[-33,-11],[-33,12],[-42,17],[-75,16],[-79,11]],steel(-18,17));
 rr(-75,-12,35,23,4,dark(-12,11));rr(-70,-8,17,6,2,on?'#8df5ff':'#426e85','#182a38');line([[-69,-7],[-55,-7]],'#e3fcffb0',.65);bolt(-73,6);
 grip([[-70,11],[-54,11],[-52,32],[-58,35],[-69,34]],-70,13,17,22);
 rr(-40,-11,33,22,5,dark(-11,11));
 for(let i=0;i<6;i++){const x=-39+i*5.2;rr(x,-13,3.4,26,1.4,g(0,-13,0,13,on?['#e4fcff','#74dcff','#337ad4','#12395d']:['#f0c083','#b37d47','#70432a','#dba86a']),'#30495d',.5);line([[x+.7,-11],[x+.7,11]],on?'#d6f9ffb0':'#ffd1a080',.6);}
 rr(-10,-5,10,10,2,steel(-5,5));const ball=c.createRadialGradient(-3,-4,0,0,0,9);ball.addColorStop(0,'#ffffff');ball.addColorStop(.38,on?'#75dfff':'#a9c4d2');ball.addColorStop(1,'#223d59');dot(0,0,9,ball,'#7194ae',.55);
}
type Extra='laser'|'flamethrower'|'freeze'|'acid'|'shotgun';
const palette={laser:['#ffdbbc','#ff675c','#a62536','#4b1627'],flamethrower:['#ffdb99','#f38635','#b33b20','#54231a'],freeze:['#e9fcff','#76e0ff','#247ba9','#123b62'],acid:['#efffb0','#b9ef51','#599c27','#263e1d']};
export function paintEnergyTool(c:CanvasRenderingContext2D,mode:Extra){
 if(mode==='shotgun'){paintShotgun(c);return;}
 const {g,steel,dark,rr,poly,line,dot,bolt,grip,grain}=kit(c);
 const colors=palette[mode],accent=(y:number,Y:number)=>g(0,y,0,Y,colors);
 const shell=mode==='freeze'?'#b6d4e7':mode==='laser'?'#a4aebc':'#526879';
 poly([[-96,-12],[-89,-18],[-48,-18],[-32,-13],[-29,12],[-44,17],[-89,15],[-96,9]],steel(-18,17));
 poly([[-89,-17],[-48,-17],[-33,-12],[-43,-9],[-87,-10]],shell,'#647b8b',.55);
 grip([[-81,12],[-65,12],[-60,35],[-65,39],[-80,38],[-84,28]],-83,13,23,25);
 rr(-90,-8,45,15,3,dark(-8,7));
 rr(-86,-5,35,5,1.7,accent(-5,0),colors[3],.6);line([[-84,-4],[-53,-4]],colors[0],.65);
 bolt(-91,10);bolt(-43,10);grain(-87,9,40,4,14);
 if(mode==='laser'){
  poly([[-35,-12],[-12,-12],[-5,-8],[-5,8],[-12,12],[-35,12]],dark(-12,12));
  rr(-28,-8,16,16,3,accent(-8,8),colors[3]);rr(-7,-10,7,20,2,accent(-10,10));
 }else{
  // Separate tank silhouette, cool glass or painted shell, inside previous sprite bounds.
  const tank=mode==='flamethrower'?[-53,8,21,29]:mode==='freeze'?[-57,7,24,31]:[-59,7,24,31];
  const [x,y,w,h]=tank;rr(x,y,w,h,5,accent(y,y+h),colors[3],.9);
  rr(x+1,y+1,w-2,5,2,steel(y,y+6));rr(x+1,y+h-5,w-2,4,1,dark(y+h-5,y+h));
  line([[x+4,y+7],[x+4,y+h-7]],colors[0],1.2);
  if(mode==='freeze'){const cx=x+w/2,cy=y+h*.54;for(let i=0;i<3;i++){const a=i*Math.PI/3;line([[cx-5*Math.cos(a),cy-5*Math.sin(a)],[cx+5*Math.cos(a),cy+5*Math.sin(a)]],'#edfcff',.8);}}
  else if(mode==='acid'){dot(x+w/2,y+h*.55,3.7,'#b9f582',colors[3]);dot(x+w/2+1,y+h*.43,1,'#ecffc1',colors[3],0);}
  else {poly([[x+w*.5,y+9],[x+w*.73,y+17],[x+w*.58,y+21],[x+w*.32,y+17]],'#ffe296',colors[3],.4);}
  if(mode==='flamethrower'){rr(-36,-10,32,20,4,dark(-10,10));for(let i=0;i<4;i++){rr(-32+i*6,-6,3,12,1,steel(-6,6));}rr(-5,-9,5,18,2,accent(-9,9));}
  else {rr(-37,-11,31,22,4,accent(-11,11));rr(-37,-12,5,24,2,steel(-12,12));rr(-10,-12,5,24,2,steel(-12,12));rr(-5,-9,5,18,2,accent(-9,9));line([[-30,-7],[-12,-7]],colors[0],1);}
 }
 // Every effect continues to start at (0,0); no pre-painted beam, spray or flash.
 line([[-2,-7],[-2,7]],colors[0],.8);
}
export function paintShotgun(c:CanvasRenderingContext2D){
 const {g,steel,dark,rr,poly,line,bolt,grain}=kit(c);
 const wood=(y:number,Y:number)=>g(0,y,0,Y,['#e1b17c','#a96a3b','#754624','#42261d','#a96e42']);
 poly([[-166,-7],[-130,-7],[-112,-1],[-108,9],[-125,12],[-156,22],[-169,20]],wood(-7,22),'#412d23',.9);
 c.save();c.clip();for(let i=0;i<8;i++){const y=-5+i*3;line([[-164,y],[-143,y-1],[-119,y+1]],i%2?'#f4c99448':'#482b2466',.45);}c.restore();
 rr(-172,-9,7,32,2,dark(-9,23),'#24323c');
 poly([[-128,-11],[-91,-11],[-80,-7],[-80,10],[-124,10],[-129,4]],steel(-11,10));
 rr(-105,-6,18,5,1,dark(-6,-1));line([[-126,-10],[-92,-10]],'#e2edf4',.7);bolt(-121,5);bolt(-85,5);
 // Solid metal guard with a transparent center.
 c.beginPath();c.moveTo(-112,8);c.lineTo(-89,8);c.quadraticCurveTo(-85,8,-85,13);c.lineTo(-86,21);c.quadraticCurveTo(-87,26,-92,26);c.lineTo(-109,26);c.quadraticCurveTo(-114,26,-114,21);c.lineTo(-114,12);c.closePath();
 c.moveTo(-109,12);c.lineTo(-90,12);c.quadraticCurveTo(-89,12,-89,14);c.lineTo(-90,21);c.quadraticCurveTo(-90,22,-93,22);c.lineTo(-108,22);c.quadraticCurveTo(-110,22,-110,20);c.lineTo(-110,14);c.closePath();
 c.fillStyle=dark(8,26);c.fill('evenodd');
 line([[-87,13],[-88,21],[-91,24],[-106,24]],'#9baab4',.7);
 c.beginPath();c.moveTo(-99,10);c.quadraticCurveTo(-104,15,-99,20);c.strokeStyle='#26323b';c.lineWidth=2.6;c.stroke();
 c.beginPath();c.moveTo(-98.7,11);c.quadraticCurveTo(-102,15,-98.8,19);c.strokeStyle='#a5b3be';c.lineWidth=.65;c.stroke();
 poly([[-135,6],[-117,7],[-108,9],[-109,14],[-116,20],[-120,27],[-137,27],[-140,23],[-133,13]],wood(6,27),'#4d3224',.9);
 line([[-133,9],[-122,12],[-117,13]],'#e1b17c9c',.8);
 line([[-136,21],[-130,19],[-122,20]],'#633b24',.65);
 line([[-136,25],[-121,25]],'#ad754b',.65);
 rr(-84,-9,84,9,2,steel(-9,0));rr(-81,2,65,5,1,dark(2,7));
 poly([[-78,1],[-40,1],[-34,7],[-38,14],[-77,14],[-82,8]],wood(1,14),'#382c27');
 for(let i=0;i<8;i++){const x=-75+i*4.5;line([[x,4],[x,11]],'#34271f',1.3);line([[x+.9,4],[x+.9,11]],'#e0ab6d6a',.6);}
 rr(-4,-10,4,11,1,steel(-10,1));rr(-12,-13,4,4,1,dark(-13,-9));rr(-120,-14,7,3,1,dark(-14,-11));grain(-80,-7,72,5,25);
}
