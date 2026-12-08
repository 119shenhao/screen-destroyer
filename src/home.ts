import {getLocale,t,desktopFormats,isRTL,type Key} from './i18n';
// Original fictional device desktop. All artwork is drawn locally; no platform assets.
type Tile = [name:string, color:string, symbol:string];
const apps:Tile[]=[
 ['Gallery','#e67539','gallery'],['Agenda','#cf505f','agenda'],['Lens','#48566d','lens'],['Forecast','#1686cc','sun'],
 ['Inbox','#357cd0','inbox'],['Journal','#b77c14','journal'],['Routes','#198eac','route'],['Timer','#292e3d','timer'],
 ['Tasks','#7e4ccd','tasks'],['Sketch','#c54c83','sketch'],['Library','#dd7426','library'],['Radio','#8d3dca','radio'],
 ['Explore','#287dbf','explore'],['Recorder','#d34b64','record'],['Storage','#237bc1','storage'],['Controls','#6c7284','controls'],
 ['Fitness','#dc8352','fitness'],['Market','#388b8e','market'],['Calculator','#62718c','calc'],['Arcade','#a65ec3','arcade']
];
const dock:Tile[]=[['Connect','#24a84e','connect'],['Browse','#287bd4','browse'],['Chat','#20a95c','chat'],['Beats','#e63e67','beats']];
export function homeTexture(w:number,h:number){
 const locale=getLocale(),f=desktopFormats(locale,navigator.language);const cv=document.createElement('canvas');cv.width=w;cv.height=h;const c=cv.getContext('2d')!;const s=Math.min(w/390,h/620),H=h/s,W=w/s;c.scale(s,s);c.direction=isRTL(locale)?'rtl':'ltr';
 // Aurora wallpaper: original procedural recreation of the approved purple/cyan concept.
 // Normalized viewport coordinates keep the two color accents on opposite edges at every aspect ratio.
 const bg=c.createLinearGradient(0,0,W*.70,H);
 bg.addColorStop(0,'#48217f');bg.addColorStop(.34,'#283d9a');bg.addColorStop(.66,'#30339b');bg.addColorStop(1,'#6235bc');
 c.fillStyle=bg;c.fillRect(0,0,W,H);
 // Elliptical gradients adapt to the viewport; no bitmap stretching or clipping.
 function wash(x:number,y:number,rx:number,ry:number,stops:[number,string][]){c.save();c.translate(W*x,H*y);c.scale(W*rx,H*ry);const g=c.createRadialGradient(0,0,0,0,0,1);for(const [p,color] of stops)g.addColorStop(p,color);c.fillStyle=g;c.fillRect(-x/rx,-y/ry,1/rx,1/ry);c.restore();}
 wash(-.07,.18,.73,.48,[[0,'#da0ce5'],[.31,'#a617d7'],[.65,'#6e24b9b5'],[1,'#6e24b900']]);
 wash(1.04,.15,.76,.42,[[0,'#00d5f5'],[.30,'#009de5'],[.64,'#1460cebc'],[1,'#1460ce00']]);
 wash(.55,.49,.76,.53,[[0,'#284bb8d9'],[.55,'#26349d70'],[1,'#26349d00']]);
 wash(-.02,1.03,.85,.45,[[0,'#a44ce4'],[.50,'#733ccb99'],[1,'#733ccb00']]);
 wash(1.04,.98,.66,.49,[[0,'#3e28af'],[.50,'#433cc68a'],[1,'#433cc600']]);
 // Broad silk-like translucent folds, avoiding bright lines across app-name rows.
 function fold(y0:number,y1:number,cp:[number,number,number,number],gradient:CanvasGradient){c.fillStyle=gradient;c.beginPath();c.moveTo(-W*.05,H*y0);c.bezierCurveTo(W*cp[0],H*cp[1],W*cp[2],H*cp[3],W*1.05,H*y1);c.lineTo(W*1.05,H*1.1);c.lineTo(-W*.05,H*1.1);c.closePath();c.fill();}
 const upper=c.createLinearGradient(W*.15,H*.14,W*.93,H*.64);upper.addColorStop(0,'#a22ee71e');upper.addColorStop(.48,'#1d349e50');upper.addColorStop(.85,'#1d83e350');upper.addColorStop(1,'#0a43ae00');
 fold(.43,.22,[.22,.27,.77,.37],upper);
 const middle=c.createLinearGradient(0,H*.48,W,H*.88);middle.addColorStop(0,'#7d36d950');middle.addColorStop(.55,'#252b9c68');middle.addColorStop(1,'#2034b421');
 fold(.62,.40,[.26,.45,.77,.59],middle);
 const lower=c.createLinearGradient(W*.2,H*.76,W,H);lower.addColorStop(0,'#a44ce42e');lower.addColorStop(.58,'#6461f055');lower.addColorStop(1,'#302caa70');
 fold(.97,.69,[.49,.86,.72,.95],lower);
 // Soft luminous edge on the lower fold; keep the main icon field dark enough for white labels.
 c.save();c.beginPath();c.moveTo(-W*.05,H*.97);c.bezierCurveTo(W*.49,H*.86,W*.72,H*.95,W*1.05,H*.69);
 const edge=c.createLinearGradient(0,0,W,0);edge.addColorStop(0,'#a147e500');edge.addColorStop(.42,'#aa76ff44');edge.addColorStop(.85,'#5dc8ff80');edge.addColorStop(1,'#4ba7ff22');
 c.strokeStyle=edge;c.lineWidth=Math.min(W,H)*.004;c.shadowColor='#8167f4aa';c.shadowBlur=10;c.stroke();c.restore();
 // Center a compact phone-style grid even in landscape/tablet viewports.
 c.translate((W-390)/2,0);
 function rounded(x:number,y:number,a:number,b:number,r:number,fill:string){c.fillStyle=fill;c.beginPath();c.roundRect(x,y,a,b,r);c.fill();}
 function text(t:string,x:number,y:number,size:number,color='#fff',weight=500,maxWidth=100){c.fillStyle=color;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';if(color==='#fff'){c.shadowColor='rgba(5,15,29,.8)';c.shadowBlur=2;c.shadowOffsetY=1;}c.fillText(t,x,y,maxWidth);c.shadowBlur=0;c.shadowOffsetY=0;}
 function path(d:string,col='#fff',stroke=true,width=2.8){const p=new Path2D(d);if(stroke){c.strokeStyle=col;c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.stroke(p);}else{c.fillStyle=col;c.fill(p);}}
 function circle(x:number,y:number,r:number,col='#fff',stroke=false){c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(stroke){c.lineWidth=2.6;c.strokeStyle=col;c.stroke();}else{c.fillStyle=col;c.fill();}}
 function icon(app:Tile,x:number,y:number,z:number,label=true){const [,bg,k]=app;const name=t(k as Key);c.save();c.translate(x,y);c.scale(z/60,z/60);
 c.shadowColor='#100f365f';c.shadowBlur=5;c.shadowOffsetY=3;rounded(0,0,60,60,13,bg);c.shadowBlur=0;c.shadowOffsetY=0;
 const sheen=c.createLinearGradient(0,0,60,60);sheen.addColorStop(0,'#ffffff45');sheen.addColorStop(.48,'#ffffff09');sheen.addColorStop(1,'#00000019');c.fillStyle=sheen;c.beginPath();c.roundRect(0,0,60,60,13);c.fill();
 const pale='#fff0c9';
 switch(k){
 case 'gallery':rounded(13,16,34,29,5,'#fff');path('M16 41L26 28L33 35L40 30L44 41Z','#e67539',false);circle(38,23,3,'#e67539');break;
 case 'agenda':path('M15 17H45V45H15ZM15 25H45M22 13V20M38 13V20');path('M22 34H37M22 39H31',pale);break;
 case 'lens':rounded(12,21,36,24,6,'#fff');rounded(22,15,15,9,3,'#fff');circle(30,32,9,'#48566d');circle(30,32,5,'#c7d9eb');break;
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
 case 'storage':rounded(12,21,36,24,5,'#fff');rounded(12,16,16,11,3,'#fff');break;
 case 'controls':for(let i=0;i<3;i++){const y=19+i*11;path('M15 '+y+'H45');circle(23+(i%2)*13,y,4,pale);}break;
 case 'fitness':path('M11 32H20L25 19L32 41L37 29H49',pale,true,3.8);break;
 case 'market':path('M16 25H44L42 46H18ZM23 25V20Q30 10 37 20V25');break;
 case 'calc':path('M16 13H44V47H16ZM21 18H39V25H21');for(let i=0;i<6;i++)rounded(22+(i%3)*7,30+Math.floor(i/3)*8,4,4,1,'#fff');break;
 case 'arcade':path('M21 22H39Q47 22 49 37Q49 44 42 41L35 35H25L18 41Q11 44 11 37Q13 22 21 22ZM18 30H26M22 26V34');circle(38,29,2,pale);circle(43,33,2);break;
 case 'connect':circle(24,25,8,'#fff',true);circle(37,35,8,'#fff',true);path('M28 31L32 29',pale,true,3);break;
 case 'browse':circle(30,30,17,'#fff',true);path('M13 30H47M30 13Q17 30 30 47M30 13Q43 30 30 47');break;
 case 'chat':rounded(12,16,36,25,9,'#fff');path('M20 37L19 46L30 39Z','#fff',false);break;
 case 'beats':for(let i=0;i<5;i++){const a=[12,24,36,19,29][i];rounded(14+i*7,30-a/2,4,a,2,i===2?pale:'#fff');}break;
 }
 c.restore();if(label)text(name,x+z/2,y+z+12,11.5,'#fff',500,83);
 }
 // Minimal fictional status indicators: time and charge, no network name or game banner.
 const statusY=29;
 text(f.time,48,statusY,15,'#fff',600,80);
 for(let i=0;i<4;i++)rounded(312+i*5,statusY+5-(i+1)*3,3,(i+1)*3,1,'#fff');
 c.strokeStyle='#ffffffc9';c.lineWidth=1.2;c.beginPath();c.roundRect(340,statusY-5,23,11,3);c.stroke();rounded(343,statusY-2.5,17,6,1.4,'#fff');rounded(365,statusY-2,2,4,1,'#ffffffc9');
 // Equal-width weather and calendar cards, with a calm four-column grid.
 const cardY=58,cardW=164,cardH=Math.min(154,Math.max(120,H*.18)),left=22,right=204;
 function card(x:number,fill:string|CanvasGradient){c.shadowColor='#10203035';c.shadowBlur=8;c.shadowOffsetY=3;c.fillStyle=fill;c.beginPath();c.roundRect(x,cardY,cardW,cardH,21);c.fill();c.shadowBlur=0;c.shadowOffsetY=0;}
 const weather=c.createLinearGradient(left,cardY,left+cardW,cardY+cardH);
 weather.addColorStop(0,'#164b91');weather.addColorStop(1,'#1875ad');card(left,weather);
 const wx=left+cardW/2;
 text(t('city'),wx,cardY+21,13,'#fff',650,140);
 text(f.temp(24),wx,cardY+cardH*.43,Math.min(43,cardH*.34),'#fff',450,130);
 const sy=cardY+cardH*.68;
 circle(left+38,sy,7,'#ffdc79');
 for(let i=0;i<8;i++){const angle=i*Math.PI/4;path('M'+(left+38+10*Math.cos(angle))+' '+(sy+10*Math.sin(angle))+'L'+(left+38+13*Math.cos(angle))+' '+(sy+13*Math.sin(angle)),'#ffdc79',true,1.6);}
 text(t('sunny'),left+99,sy,12,'#fff',600,108);
 text(t('high')+' '+f.temp(27)+'  /  '+t('low')+' '+f.temp(18),wx,cardY+cardH-15,10.5,'#fff',500,146);
 card(right,'#fbfcff');
 const cx=right+cardW/2;
 text(f.weekday,cx,cardY+21,13,'#b52e48',650,146);
 text(f.day,cx,cardY+cardH*.48,Math.min(53,cardH*.42),'#1d2638',500,130);
 text(f.month,cx,cardY+cardH*.78,12,'#536175',500,146);
 const dy=H-82,top=cardY+cardH+27;
 const row=Math.min(88,(dy-top-25)/4),z=Math.min(52,Math.max(28,row-27));
 const gridStart=22,step=86.5,first=gridStart+43.25;
 apps.slice(0,16).forEach((app,i)=>icon(app,first+(i%4)*step-z/2,top+Math.floor(i/4)*row,z));
 // A little breathing room below the last icon row; no redundant Favorites label.
 rounded(15,dy,360,68,24,'#ffffff26');
 const dz=48;dock.forEach((app,i)=>icon(app,first+i*step-dz/2,dy+10,dz,false));
 return cv;
}
