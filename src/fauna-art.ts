import {bakeArt} from './engine-native/models.ts';

// Small, immutable parts. Scale, orientation, clipping and limb movement
// remain on the same native batches as the original articulated bodies.
const pigments:Record<string,string[]>={
 wasp:['#221300','#d48700','#ffe44b','#fffccf'],
 mosquito:['#190f12','#472c27','#967060','#fff2c9'],
 dragonfly:['#071b2f','#10517c','#28c6bf','#cefbff'],
 bed_bug:['#300d08','#7b2015','#c46439','#ffb682'],
 millipede:['#130c0d','#321614','#793022','#dc8454'],
 termite:['#704321','#c29b62','#ffe8b0','#fffef4'],
 fire_ant:['#380601','#9f1a04','#ed4d16','#ffbe4d'],
 cricket:['#130d09','#38221a','#84582e','#e9bc72'],
 pillbug:['#161b23','#41444d','#858c96','#cfcbc3'],
 caterpillar:['#21380b','#688b0d','#c7df34','#fff3bd'],
 slug:['#523c30','#97714a','#cfa571','#fff0cd'],
 mantis:['#172811','#528624','#a6d450','#fff6ad'],
 house_centipede:['#391f12','#96642f','#e7c480','#fff2be'],
 earwig:['#110d14','#41201b','#92432a','#eab986'],
 beetle:['#041014','#094538','#3da57b','#cbeb6a'],
 silverfish:['#344655','#667f9a','#aec7dc','#f7ffff'],
 maggot:['#81512f','#d89e60','#ffe2aa','#fff8e6'],
 scorpion:['#210f0c','#773d17','#cc7924','#ffcf63'],
 spider:['#180f18','#473238','#91634a','#ffd58d'],
 centipede:['#321714','#702919','#c8421f','#ffa949'],
 ant:['#200b08','#6d2415','#bb4b26','#ffbd7a'],
 fly:['#101522','#123c44','#338c83','#b1efbe']
};
export function chitin(id:string,part:string,variant:number){
 return bakeArt(24,20,12,10,c=>{
  const [edge,base,light,glint]=id==='mantis'&&variant?variant===1?
   ['#452e10','#aa7a23','#edc765','#fff4be']:['#291813','#693b20','#ba7743','#ffd7a4']:pigments[id];
  const oval=(x:number,y:number,a:number,b:number,paint:string|CanvasGradient)=>{
   c.fillStyle=paint;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill();
  };
  if(part==='wing'){
   oval(0,0,11,8,'rgba(199,233,254,.57)');
   c.strokeStyle='#384951a0';c.lineWidth=.65;c.stroke();
   for(const y of [-5,-2,3,6]){c.beginPath();c.moveTo(10,0);c.lineTo(-6,y);c.lineTo(-9,y*.8);c.stroke();}
   return;
  }
  const g=c.createRadialGradient(-2,-4,0,0,0,11);
  g.addColorStop(0,glint);g.addColorStop(.22,light);g.addColorStop(.56,base);g.addColorStop(1,edge);
  if(id==='mantis'&&part==='head'){
   c.beginPath();c.moveTo(-11,-10);c.lineTo(12,0);c.lineTo(-11,10);c.closePath();
   c.fillStyle=g;c.fill();
   for(const side of [-1,1]){oval(-5,side*6,4,3,edge);oval(-4,side*6,1.5,1.5,glint);}
   return;
  }
  oval(0,0,11.8,9.7,edge);oval(0,0,11,9,g);
  if(variant%2)oval(0,0,11,9,'#16060839');
  if(id==='fire_ant'&&part==='abdomen')oval(0,0,11,9,'#240610ac');
  if(id==='wasp'&&part==='abdomen'){
   c.save();c.clip();c.fillStyle='#1c120f';
   for(let x=-10;x<10;x+=7)c.fillRect(x,-10,3.8,20);
   c.restore();return;
  }
  if(id==='dragonfly'&&part==='head'){
   for(const side of [-1,1]){oval(2,side*4.5,8,5,'#082938');oval(5,side*5,3,2,'#78ffe9');}
   return;
  }
  if(part==='head'&&id==='maggot'){
   oval(5,0,5,5,'#6a351e');return;
  }
  if(part==='abdomen'&&id==='beetle'){
   c.strokeStyle='#061921';c.lineWidth=1.2;
   c.beginPath();c.moveTo(-11,0);c.lineTo(11,0);c.stroke();
   for(const side of [-1,1])for(let i=0;i<6;i++)oval(i*3-7,side*4,.57,.67,'#103629');
   return;
  }
  if(part==='head'){
   for(const side of [-1,1]){
    if(id==='fly'){oval(2,side*4,7,4.6,'#790c15');oval(3,side*4,5,3.7,'#d13622');}
    else oval(5,side*4,3.2,2.7,'#120e12');
    oval(5,side*4-1,1.3,1.2,'#fff3c9');
    if(id==='spider')oval(8,side*1.35,1.1,.95,'#ffd693');
   }
  }else if(part==='abdomen'){
   if(id==='spider'){
    for(const side of [-1,1])for(let i=0;i<3;i++)oval(5-i*4,side*(2+i),2,1.2,'#edab66');
    oval(-1,0,1.8,4,'#ef6232');
   }else for(let i=-6;i<9;i+=4){
    c.strokeStyle=edge+'99';c.lineWidth=1.1;c.beginPath();c.moveTo(i,-6);c.quadraticCurveTo(i-4,0,i,6);c.stroke();
   }
  }
 });
}
