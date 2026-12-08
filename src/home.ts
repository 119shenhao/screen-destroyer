import {getLocale,t,desktopFormats,isRTL,type Key} from './i18n';
// Original fictional device desktop. All artwork is drawn locally; no platform assets.
type Tile = [name:string, color:string, symbol:string];
const apps:Tile[]=[
 ['Gallery','#8559bd','gallery'],['Agenda','#f18c63','agenda'],['Lens','#487e9f','lens'],['Forecast','#269d9e','sun'],
 ['Inbox','#4665ad','inbox'],['Journal','#d89935','journal'],['Routes','#39886e','route'],['Timer','#53617e','timer'],
 ['Tasks','#9376c6','tasks'],['Sketch','#e27692','sketch'],['Library','#b86b47','library'],['Radio','#6e57a4','radio'],
 ['Explore','#3589b1','explore'],['Recorder','#cd6d70','record'],['Storage','#657dba','storage'],['Controls','#667984','controls'],
 ['Fitness','#dc8352','fitness'],['Market','#388b8e','market'],['Calculator','#62718c','calc'],['Arcade','#a65ec3','arcade']
];
const dock:Tile[]=[['Connect','#268c82','connect'],['Browse','#427cc5','browse'],['Chat','#b268a8','chat'],['Beats','#d76c55','beats']];
export function homeTexture(w:number,h:number){
 const locale=getLocale(),f=desktopFormats(locale,navigator.language);const cv=document.createElement('canvas');cv.width=w;cv.height=h;const c=cv.getContext('2d')!;const s=w/390,H=h/s,W=390;c.scale(s,s);c.direction=isRTL(locale)?'rtl':'ltr';
 const bg=c.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#5487ba');bg.addColorStop(.42,'#b4d9e9');bg.addColorStop(.72,'#64b9bd');bg.addColorStop(1,'#527bb2');c.fillStyle=bg;c.fillRect(0,0,W,H);
 function glow(x:number,y:number,r:number,col:string){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(0,0,W,H);}
 glow(345,H*.15,300,'#ffe9c7');glow(0,H*.55,300,'#b4f4e0');glow(385,H*.85,260,'#b6c6f0');
 c.fillStyle='#fff2';c.beginPath();c.moveTo(-100,H*.74);c.bezierCurveTo(140,H*.03,210,H*.75,490,H*.12);c.lineTo(490,H*.24);c.bezierCurveTo(190,H*.94,90,H*.16,-100,H*.88);c.closePath();c.fill();
 function rounded(x:number,y:number,a:number,b:number,r:number,fill:string){c.fillStyle=fill;c.beginPath();c.roundRect(x,y,a,b,r);c.fill();}
 function text(t:string,x:number,y:number,size:number,color='#fff',weight=500,maxWidth=100){c.fillStyle=color;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';if(color==='#fff'){c.shadowColor='#153452b0';c.shadowBlur=3;c.shadowOffsetY=1;}c.fillText(t,x,y,maxWidth);c.shadowBlur=0;c.shadowOffsetY=0;}
 function path(d:string,col='#fff',stroke=true,width=2.8){const p=new Path2D(d);if(stroke){c.strokeStyle=col;c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.stroke(p);}else{c.fillStyle=col;c.fill(p);}}
 function circle(x:number,y:number,r:number,col='#fff',stroke=false){c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(stroke){c.lineWidth=2.6;c.strokeStyle=col;c.stroke();}else{c.fillStyle=col;c.fill();}}
 function icon(app:Tile,x:number,y:number,z:number,label=true){const [,bg,k]=app;const name=t(k as Key);c.save();c.translate(x,y);c.scale(z/60,z/60);
 c.shadowColor='#17354c55';c.shadowBlur=5;c.shadowOffsetY=2;rounded(0,0,60,60,16,bg);c.shadowBlur=0;c.shadowOffsetY=0;
 const sheen=c.createLinearGradient(0,0,60,60);sheen.addColorStop(0,'#fff3');sheen.addColorStop(1,'#0001');c.fillStyle=sheen;c.beginPath();c.roundRect(0,0,60,60,16);c.fill();
 const pale='#f8e9bd';
 switch(k){
 case 'gallery':path('M14 18H46V43H14ZM16 39L26 28L33 35L40 29L46 38');circle(38,24,3,pale);break;
 case 'agenda':path('M15 17H45V45H15ZM15 25H45M22 13V20M38 13V20');path('M22 34H37M22 39H31',pale);break;
 case 'lens':path('M15 15H24M15 15V24M45 15H36M45 15V24M15 45H24M15 45V36M45 45H36M45 45V36');circle(30,30,11,'#fff',true);circle(30,30,5,pale);break;
 case 'sun':circle(30,30,10,pale);for(let i=0;i<8;i++){const a=i*Math.PI/4;path('M'+(30+15*Math.cos(a))+' '+(30+15*Math.sin(a))+'L'+(30+21*Math.cos(a))+' '+(30+21*Math.sin(a)));}break;
 case 'inbox':path('M14 20L19 15H41L46 20V44H14ZM14 32H24L27 36H33L36 32H46');break;
 case 'journal':path('M20 14H43V46H20Q15 46 15 41V19Q15 14 20 14ZM23 24H37M23 31H37M23 38H32');break;
 case 'route':path('M17 41C17 20 42 40 42 18',pale,true,3.6);circle(17,43,5,'#fff',true);circle(42,17,5,'#fff',true);break;
 case 'timer':circle(30,33,15,'#fff',true);path('M25 12H35M30 12V18M30 33L37 26');break;
 case 'tasks':path('M15 18H45V44H15ZM21 29L24 32L30 25M33 29H39M21 37L24 40L30 33M33 37H39');break;
 case 'sketch':path('M17 42L23 29L39 13L47 21L31 37ZM23 29L31 37M35 17L43 25');path('M14 47H43',pale);break;
 case 'library':path('M14 16H23V44H14ZM26 13H35V44H26ZM38 18L45 16L51 42L44 44Z');break;
 case 'radio':path('M15 24H45V43H15ZM20 24L43 14M32 30H40M32 35H40');circle(23,34,6,'#fff',true);break;
 case 'explore':path('M30 12L45 29L30 48L15 29Z');path('M30 20L36 29L30 39L24 29Z',pale,false);break;
 case 'record':circle(30,30,17,'#fff',true);rounded(23,23,14,14,4,pale);break;
 case 'storage':path('M14 16H46V27H14ZM14 33H46V44H14ZM20 21H23M20 38H23M37 21H41M37 38H41');break;
 case 'controls':for(let i=0;i<3;i++){const y=19+i*11;path('M15 '+y+'H45');circle(23+(i%2)*13,y,4,pale);}break;
 case 'fitness':path('M11 32H20L25 19L32 41L37 29H49',pale,true,3.8);break;
 case 'market':path('M16 25H44L42 46H18ZM23 25V20Q30 10 37 20V25');break;
 case 'calc':path('M16 13H44V47H16ZM21 18H39V25H21');for(let i=0;i<6;i++)rounded(22+(i%3)*7,30+Math.floor(i/3)*8,4,4,1,'#fff');break;
 case 'arcade':path('M21 22H39Q47 22 49 37Q49 44 42 41L35 35H25L18 41Q11 44 11 37Q13 22 21 22ZM18 30H26M22 26V34');circle(38,29,2,pale);circle(43,33,2);break;
 case 'connect':circle(24,25,8,'#fff',true);circle(37,35,8,'#fff',true);path('M28 31L32 29',pale,true,3);break;
 case 'browse':circle(30,30,17,'#fff',true);path('M13 30H47M30 13Q17 30 30 47M30 13Q43 30 30 47');break;
 case 'chat':path('M14 16H46V38H30L21 45V38H14Z');for(let i=0;i<3;i++)circle(23+i*7,27,2,pale);break;
 case 'beats':for(let i=0;i<5;i++){const a=[12,24,36,19,29][i];rounded(14+i*7,30-a/2,4,a,2,i===2?pale:'#fff');}break;
 }
 c.restore();if(label)text(name,x+z/2,y+z+11,11,'#fff',600,86);
 }
 // Distinct status strip: fictional network and segmented charge; no system notch or native home indicator.
 text(f.time,46,25,14,'#fff',700);text(t('network'),190,25,10,'#fff',600);text(f.charge,329,25,11,'#fff',700);for(let i=0;i<4;i++)rounded(347+i*6,20,4,10,1,i<3?'#fff':'#ffffff60');
 const dy=H-89;
 // Original asymmetric cards, drawn into the same damageable screen texture.
 // Weather and schedule are fictional offline scenery, not live data.
 const cardTop=Math.max(79,H*.102),cardH=Math.max(76,Math.min(148,H*.18));
 const cardY=cardTop;
 const weather=c.createLinearGradient(20,cardY,224,cardY+cardH);
 weather.addColorStop(0,'#146f86');weather.addColorStop(1,'#359fa3');
 rounded(19,cardY,211,cardH,22,'#236e86');
 c.fillStyle=weather;c.beginPath();c.roundRect(19,cardY,211,cardH,22);c.fill();
 text(t('city'),84,cardY+18,11,'#d6f6ed',700,120);
 circle(185,cardY+33,17,'#ffe299');
 for(let i=0;i<8;i++){const a=i*Math.PI/4;path('M'+(185+22*Math.cos(a))+' '+(cardY+33+22*Math.sin(a))+'L'+(185+27*Math.cos(a))+' '+(cardY+33+27*Math.sin(a)),'#ffe299',true,2);}
 text(f.temp(24),70,cardY+cardH*.46,Math.min(42,cardH*.34),'#fff',600);
 text(t('sunny'),81,cardY+cardH*.75,12,'#e4fff6',600,122);
 if(cardH>105){text(t('high')+' '+f.temp(27)+'  /  '+t('low')+' '+f.temp(18),119,cardY+cardH-13,9,'#c0e9e6',600,190);}
 rounded(243,cardY,128,cardH,22,'#fff4df');
 rounded(254,cardY+10,106,22,9,'#eed8b6');
 text(f.month.toLocaleUpperCase(locale),307,cardY+21,10,'#8b5545',700);
 text(f.day,307,cardY+cardH*.51,Math.min(44,cardH*.36),'#3b4558',650);
 text(f.weekday.toLocaleUpperCase(locale),307,cardY+cardH*.76,10,'#9c5b49',700);
 if(cardH>115){for(let i=0;i<7;i++){const x=270+i*12;circle(x,cardY+cardH-13,3,i===1?'#c87864':'#d8c9ac');}}
 const top=cardTop+cardH+24;
 const rows=4, row=Math.max(25,Math.min(87,(dy-top-31)/rows)),z=Math.max(18,Math.min(59,row-17));
 apps.slice(0,16).forEach((a,i)=>icon(a,27+(i%4)*92+(60-z)/2,top+Math.floor(i/4)*row,z));
 text(t('favorites'),195,dy-14,9,'#fff',700);rounded(15,dy,360,75,20,'#294e7866');dock.forEach((a,i)=>icon(a,27+i*92,dy+9,57,false));
 return cv;
}
