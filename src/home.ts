// Fictional, self-contained iPhone-inspired home screen; no Apple assets or real personal data.
type App=[string,string,string];
const apps:App[]=[['FaceTime','#31c64d','video'],['Calendar','#fff','calendar'],['Photos','#fff','flower'],['Camera','#b3b5bd','camera'],['Mail','#087bf4','mail'],['Clock','#111','clock'],['Maps','#e9efe2','map'],['Weather','#398ef5','weather'],['Reminders','#fff','list'],['Notes','#fff','note'],['Stocks','#111','stock'],['News','#fff','news'],['Books','#ff8b16','book'],['App Store','#0087f8','store'],['Podcasts','#9c45dd','podcast'],['Settings','#9499a0','gear'],['Wallet','#202128','wallet'],['Health','#fff','heart'],['Files','#fff','folder'],['Music','#f63357','music']];
const dock:App[]=[['Phone','#30c653','phone'],['Safari','#fff','compass'],['Messages','#31ce52','chat'],['Music','#f63357','music']];
export function homeTexture(w:number,h:number){
 const cv=document.createElement('canvas');cv.width=w;cv.height=h;const c=cv.getContext('2d')!;const s=w/390,H=h/s;c.scale(s,s);const W=390;
 const bg=c.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#557bb7');bg.addColorStop(.42,'#9dcdeb');bg.addColorStop(.72,'#55a9ce');bg.addColorStop(1,'#4972ae');c.fillStyle=bg;c.fillRect(0,0,W,H);
 function glow(x:number,y:number,r:number,col:string){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(0,0,W,H);}
 glow(350,H*.22,310,'#f9e0cc');glow(30,H*.55,270,'#a6eee3');glow(365,H*.8,260,'#b4b7f0');
 c.strokeStyle='#ffffff32';c.lineWidth=58;c.beginPath();c.moveTo(-90,H*.72);c.bezierCurveTo(85,H*.04,250,H*.86,480,H*.17);c.stroke();
 function rounded(x:number,y:number,a:number,b:number,r:number,fill:string){c.fillStyle=fill;c.beginPath();c.roundRect(x,y,a,b,r);c.fill();}
 function text(t:string,x:number,y:number,size:number,color='#fff',weight=500){c.fillStyle=color;c.font=weight+' '+size+'px -apple-system,BlinkMacSystemFont,Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';if(color==='#fff'){c.shadowColor='#193350aa';c.shadowBlur=2;c.shadowOffsetY=1;}c.fillText(t,x,y);c.shadowBlur=0;c.shadowOffsetY=0;}
 function path(d:string,col:string,stroke=false,width=3){const p=new Path2D(d);if(stroke){c.strokeStyle=col;c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.stroke(p);}else{c.fillStyle=col;c.fill(p);}}
 function circle(x:number,y:number,r:number,col:string){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
 function icon(app:App,x:number,y:number,z:number,label=true){const [name,bg,k]=app;c.save();c.translate(x,y);c.scale(z/60,z/60);c.shadowColor='#10193244';c.shadowBlur=3;rounded(0,0,60,60,13.5,bg);c.shadowBlur=0;
 const white='#fff',blue='#087cf5';
 switch(k){
 case 'video':rounded(12,20,25,20,5,white);path('M37 25L49 18V42L37 35Z',white);break;
 case 'calendar':text('MON',30,12,10,'#f04447',700);text('8',30,36,34,'#151515',400);break;
 case 'flower':for(let i=0;i<8;i++){c.save();c.translate(30,30);c.rotate(i*Math.PI/4);c.globalAlpha=.8;rounded(-7,-23,14,24,7,['#ff4147','#ff8b25','#fbd42d','#7ed749','#20bb8c','#4298e9','#7767dc','#e764aa'][i]);c.restore();}break;
 case 'camera':rounded(10,17,40,29,5,'#292b31');rounded(21,12,17,7,2,'#292b31');circle(30,31,11,'#a4a7b1');circle(30,31,7,'#252d46');circle(32,28,3,'#8196cc');break;
 case 'mail':rounded(9,17,42,27,3,white);path('M10 19L30 35L50 19',blue,true,2);break;
 case 'clock':circle(30,30,24,white);for(let i=0;i<12;i++){let a=i*Math.PI/6;circle(30+19*Math.sin(a),30-19*Math.cos(a),1,'#333');}path('M30 30L30 16M30 30L41 35','#111',true,2.4);path('M30 30L19 39','#fa8b19',true,1);break;
 case 'map':path('M0 46L60 13M5 0L55 60','#fff',true,8);path('M0 46L60 13','#f3cf52',true,3);path('M8 0L48 60','#a9c9a0',true,5);circle(31,30,12,blue);path('M31 19L39 37L31 33L23 37Z',white);break;
 case 'weather':circle(36,22,13,'#ffd746');circle(22,34,11,white);circle(32,30,13,white);circle(42,37,9,white);rounded(14,32,36,13,6,white);break;
 case 'list':for(let i=0;i<3;i++){circle(13,17+i*13,3,['#fa4b42','#1789ef','#ffb700'][i]);path('M22 '+(17+i*13)+'H48','#b8b9bd',true,1.5);}break;
 case 'note':rounded(0,0,60,14,7,'#ffcf35');for(let i=0;i<4;i++)path('M8 '+(25+i*8)+'H52','#ccc',true,1);break;
 case 'stock':path('M7 45H53M7 30H53M7 15H53','#45454a',true,1);path('M5 39L15 32L23 36L32 19L40 27L55 12','#4c9ffe',true,2);break;
 case 'news':path('M15 44V15H23L45 36V15H52V45H44L23 24V44Z','#f12e4b');break;
 case 'book':path('M8 17Q20 12 29 22V46Q19 37 8 40ZM52 17Q40 12 31 22V46Q41 37 52 40Z',white);break;
 case 'store':path('M14 40L34 10M22 10L45 45M10 35H50',white,true,4);break;
 case 'podcast':for(const r of [20,14]){c.strokeStyle=white;c.lineWidth=2;c.beginPath();c.arc(30,26,r,0,Math.PI*2);c.stroke();}circle(30,23,5,white);rounded(25,31,10,17,5,white);break;
 case 'gear':for(let i=0;i<12;i++){c.save();c.translate(30,30);c.rotate(i*Math.PI/6);rounded(-3,-24,6,11,2,'#41454e');c.restore();}circle(30,30,20,'#41454e');circle(30,30,12,'#bbc0c6');circle(30,30,6,'#666a73');break;
 case 'wallet':rounded(10,14,40,28,5,'#ef9a26');rounded(10,20,40,28,5,'#53bc78');rounded(10,26,40,26,5,'#373c49');break;
 case 'heart':path('M30 47C25 43 11 33 11 22C11 10 25 10 30 20C35 10 49 10 49 22C49 33 35 43 30 47Z','#f33e62');break;
 case 'folder':rounded(10,17,19,11,4,'#6fc6ff');rounded(9,23,42,24,4,'#269eef');break;
 case 'music':path('M25 43V18L46 13V37M25 23L46 18',white,true,4);circle(19,43,7,white);circle(40,37,7,white);break;
 case 'phone':path('M17 12Q12 12 13 22Q18 41 39 47Q48 48 48 40L39 33L33 39Q23 34 21 26L26 20Z',white);break;
 case 'compass':circle(30,30,24,'#189aee');for(let i=0;i<24;i++){let a=i*Math.PI/12;path('M'+(30+20*Math.cos(a))+' '+(30+20*Math.sin(a))+'L'+(30+23*Math.cos(a))+' '+(30+23*Math.sin(a)),white,true,.8);}path('M15 45L27 26L45 15L33 34Z',white);path('M45 15L33 34L27 26Z','#ff3b37');break;
 case 'chat':circle(30,28,19,white);path('M16 35L12 48L29 40Z',white);break;
 }
 c.restore();if(label)text(name,x+z/2,y+z+11,10.5,'#fff',500);
 }
 text('9:41',45,25,15,'#fff',700);rounded(150,11,90,25,14,'#101015');for(let i=0;i<4;i++)rounded(314+i*4.5,29-i*3,3,4+i*3,1,'#fff');path('M337 23Q344 17 351 23M340 26Q344 22 348 26','#fff',true,1.8);circle(344,29,1.3,'#fff');rounded(357,20,21,11,3,'#ffffff88');rounded(359,22,17,7,1,'#fff');rounded(379,23,2,5,1,'#fff');
 const z=Math.min(60,Math.max(42,(H-195)/6.5)),row=Math.min(86,(H-165)/5.8),top=Math.max(58,H*.082);apps.forEach((a,i)=>icon(a,27+(i%4)*92+(60-z)/2,top+Math.floor(i/4)*row,z));
 const dy=H-88;rounded(13,dy,364,76,26,'#e9e8ff45');dock.forEach((a,i)=>icon(a,27+i*92,dy+8,60,false));
 rounded(164,dy-31,62,19,10,'#14243d40');text('⌕ Search',195,dy-21,10,'#fff',500);rounded(133,H-5,124,3,2,'#fff');
 return cv;
}
