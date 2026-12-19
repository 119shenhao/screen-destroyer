import {roundedPath} from './webkit.ts';
import {tabletPortrait} from './game-clock.ts';
import {getLocale,t,desktopFormats,isRTL,type Key} from './i18n.ts';
import {paintPhoto} from './photo-texture.ts';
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
export function homeTexture(w:number,h:number,cssW=w,cssH=h,showIcons=true,photo?:HTMLCanvasElement,iconsOnly=false){
 const locale=getLocale(),f=desktopFormats(locale,navigator.language);const cv=document.createElement('canvas');cv.width=w;cv.height=h;const c=cv.getContext('2d')!;const tablet=tabletPortrait(cssW,cssH),layoutW=tablet?620:390;const s=Math.min(w/layoutW,h/620),H=h/s,W=w/s;c.scale(s,s);c.direction=isRTL(locale)?'rtl':'ltr';
 // Aurora wallpaper: original procedural recreation of the approved purple/cyan concept.
 // Normalized viewport coordinates keep the two color accents on opposite edges at every aspect ratio.
 if(photo){paintPhoto(c,photo,w,h);}else if(!iconsOnly){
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
 }
 if(!showIcons)return cv;
 // Only smooth color washes; no decorative curves, folds or bright stripes.
 // Preserve the phone layout; a portrait tablet has an independent six-column desktop.
 c.translate((W-layoutW)/2,0);
 function rounded(x:number,y:number,a:number,b:number,r:number,fill:string){c.fillStyle=fill;c.beginPath();roundedPath(c,x,y,a,b,r);c.fill();}
 function text(t:string,x:number,y:number,size:number,color='#fff',weight=500,maxWidth=100){
  c.save();c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
  const font=(px:number)=>weight+' '+px+'px system-ui,-apple-system,BlinkMacSystemFont,sans-serif';
  c.font=font(size);
  const measured=c.measureText(t).width;
  if(measured>maxWidth)c.font=font(size*maxWidth/measured);
  if(color==='#fff'){
   c.lineJoin='round';c.lineWidth=size>=30?.65:1.05;c.strokeStyle='rgba(9,17,46,.68)';c.strokeText(t,x,y);
  }
  c.fillText(t,x,y);c.restore();
 }
 function path(d:string,col='#fff',stroke=true,width=2.8){const p=new Path2D(d);if(stroke){c.strokeStyle=col;c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.stroke(p);}else{c.fillStyle=col;c.fill(p);}}
 function circle(x:number,y:number,r:number,col='#fff',stroke=false){c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(stroke){c.lineWidth=2.6;c.strokeStyle=col;c.stroke();}else{c.fillStyle=col;c.fill();}}
 function icon(app:Tile,x:number,y:number,z:number,label=true){const [,bg,k]=app;const name=t(k as Key);c.save();c.translate(x,y);c.scale(z/60,z/60);
 c.shadowColor='#100f365f';c.shadowBlur=5;c.shadowOffsetY=3;rounded(0,0,60,60,13,bg);c.shadowBlur=0;c.shadowOffsetY=0;
 const sheen=c.createLinearGradient(0,0,60,60);sheen.addColorStop(0,'#ffffff45');sheen.addColorStop(.48,'#ffffff09');sheen.addColorStop(1,'#00000019');c.fillStyle=sheen;c.beginPath();roundedPath(c,0,0,60,60,13);c.fill();
 const pale='#fff0c9',ink=bg;
 // Original flat pictograms, optically balanced in a 60-unit tile.
 // Solid silhouettes carry the meaning at small sizes; secondary marks
 // provide detail without adding bevels, glows, or changing the tile itself.
 const white='#fff',soft='#ffffffe0';
 const fill=(d:string,color=white)=>path(d,color,false);
 const stroke=(d:string,color=white,width=2.6)=>path(d,color,true,width);
 const dot=(px:number,py:number,r=1.7,color=white)=>circle(px,py,r,color);
 switch(k){
 case 'gallery':
  stroke('M13 24V42Q13 46 17 46H39',white,2.7);
  rounded(19,14,28,27,4,white);
  dot(39,21,3,ink);
  fill('M22 36L29 27Q30 26 31 27L36 32L39 29Q40 28 41 29L44 33V38H22Z',ink);
  break;
 case 'agenda':
  rounded(14,16,32,32,5,white);
  rounded(14,16,32,10,5,pale);rounded(14,21,32,5,0,pale);
  stroke('M22 13V20M38 13V20',white,3);
  for(let y=0;y<3;y++)for(let x=0;x<3;x++)rounded(20+x*8,29+y*5.5,4.5,3.5,1,x===1&&y===1?ink:'#cf505f68');
  break;
 case 'lens':
  fill('M12 23Q12 19 16 19H21L24 14H35L39 19H44Q48 19 48 23V40Q48 44 44 44H16Q12 44 12 40Z');
  dot(30,31.5,10.2,ink);dot(30,31.5,7.4,'#dce8f2');dot(30,31.5,5.1,ink);dot(28.4,29.7,1.9,white);
  rounded(40,23,4,2.7,1,ink);
  break;
 case 'sun':
  dot(30,30,10.5,pale);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;stroke('M'+(30+15*Math.cos(a))+' '+(30+15*Math.sin(a))+'L'+(30+20*Math.cos(a))+' '+(30+20*Math.sin(a)),white,2.8);}
  break;
 case 'inbox':
  fill('M14 22L20 15H40L46 22V41Q46 45 42 45H18Q14 45 14 41Z');
  fill('M21 18H39L43 24H17Z',ink);
  fill('M16 30H24L27 35H33L36 30H44V33H38L35 38H25L22 33H16Z',ink);
  stroke('M25 25H35',ink,1.8);
  break;
 case 'journal':
  rounded(16,12,30,36,4,white);rounded(16,12,6,36,3,pale);
  for(let y=19;y<=41;y+=11){stroke('M13 '+y+'H20',white,2.6);}
  stroke('M27 22H39M27 28H39M27 34H35',ink,2);
  fill('M34 12H40V24L37 21L34 24Z',ink);
  break;
 case 'route':
  stroke('M18 40C11 25 24 21 30 31S46 35 42 20',white,3.1);
  dot(17,43,5,white);dot(17,43,2.1,ink);
  fill('M42 11C37 11 34 15 34 19C34 24 42 30 42 30S50 24 50 19C50 15 47 11 42 11Z');
  dot(42,18.5,3,ink);
  break;
 case 'timer':
  stroke('M25 12H35M30 12V16M42 18L45 15',white,2.8);
  circle(30,33,14.5,white,true);
  for(let i=0;i<4;i++){const a=i*Math.PI/2;stroke('M'+(30+10.5*Math.cos(a))+' '+(33+10.5*Math.sin(a))+'L'+(30+12.1*Math.cos(a))+' '+(33+12.1*Math.sin(a)),soft,1.5);}
  stroke('M30 23V33L36 36',pale,2.7);dot(30,33,1.8);
  break;
 case 'tasks':
  rounded(14,16,32,31,4,white);
  for(let i=0;i<3;i++){const y=23+i*8;stroke('M19 '+y+'L21.5 '+(y+2.5)+'L26 '+(y-2),ink,2.1);stroke('M30 '+y+'H40',ink,2.1);}
  break;
 case 'sketch':
  fill('M15 34L35 14Q37 12 39 14L45 20Q47 22 45 24L25 44L13 47Z');
  stroke('M32 17L42 27M17 33L27 43',ink,2.3);
  fill('M14 44L19 46L13 47Z',ink);
  stroke('M30 47H46',pale,2.5);
  break;
 case 'library':
  rounded(13,15,9,30,2,white);rounded(24,12,10,33,2,pale);
  fill('M36 17L43 14Q45 14 46 16L52 41Q53 43 51 44L44 46Q42 46 42 44Z');
  stroke('M16 20H19M27 17H31M39 21L44 20M17 39H19M28 39H31',ink,1.7);
  break;
 case 'radio':
  stroke('M19 22L42 13',white,2.4);dot(42,13,2);
  rounded(12,22,36,23,5,white);dot(23,33.5,7.5,ink);
  for(let y=30;y<=37;y+=3.5)stroke('M20 '+y+'H26',white,1.1);
  rounded(34,27,9,6,1.4,ink);dot(38.5,38.5,2.8,ink);
  break;
 case 'explore':
  circle(30,30,17,white,true);
  fill('M36 18L33 33L18 39L25 25Z',pale);
  fill('M36 18L33 33L27 29Z',white);
  dot(30,29,1.7,ink);
  for(let i=0;i<4;i++){const a=i*Math.PI/2;stroke('M'+(30+13*Math.cos(a))+' '+(30+13*Math.sin(a))+'L'+(30+15*Math.cos(a))+' '+(30+15*Math.sin(a)),white,1.5);}
  break;
 case 'record':
  circle(30,30,17,white,true);
  rounded(24,17,12,22,6,white);
  stroke('M20 28V31Q20 43 30 43Q40 43 40 31V28M30 43V47M25 47H35',white,2.3);
  for(let y=22;y<=30;y+=4)stroke('M27 '+y+'H29',ink,1.4);
  break;
 case 'storage':
  fill('M12 20Q12 16 16 16H26L30 21H44Q48 21 48 25V40Q48 44 44 44H16Q12 44 12 40Z',soft);
  fill('M15 24H45Q48 24 48 27V41Q48 44 44 44H16Q12 44 12 40V27Q12 24 15 24Z');
  stroke('M19 31H31',ink,2);stroke('M19 36H26',ink,1.8);
  break;
 case 'controls':
  for(let i=0;i<3;i++){const y=18+i*12,x=[25,38,21][i];stroke('M14 '+y+'H46',white,2.8);dot(x,y,5.1,white);dot(x,y,2.15,ink);}
  break;
 case 'fitness':
  fill('M30 45L15 30C5 20 19 10 30 21C41 10 55 20 45 30Z');
  stroke('M13 29H22L26 22L31 36L35 28H47',ink,2.4);
  break;
 case 'market':
  fill('M16 23H44L42 43Q42 46 38 46H22Q18 46 18 43Z');
  stroke('M23 23V19Q23 13 30 13Q37 13 37 19V23',white,2.7);
  dot(23,28,1.6,ink);dot(37,28,1.6,ink);
  stroke('M25 35H35',ink,2.2);
  break;
 case 'calc':
  rounded(15,12,30,36,4,white);rounded(20,17,20,9,1.8,ink);
  for(let i=0;i<6;i++)rounded(20+(i%3)*7,30+Math.floor(i/3)*7,5,5,1,ink);
  break;
 case 'arcade':
  fill('M21 20H39Q46 20 48 28L51 38Q52 45 45 43L36 36H24L15 43Q8 45 9 38L12 28Q14 20 21 20Z');
  stroke('M17 29H25M21 25V33',ink,2.6);
  dot(38,26,2.2,ink);dot(43,31,2.2,ink);
  stroke('M28 26H32',ink,1.6);
  break;
 case 'connect':
  // A generic handset silhouette, with restrained incoming-signal detail.
  fill('M16 15Q18 12 22 14L28 21Q30 23 27 26L24 29Q27 35 33 38L37 34Q39 32 42 34L48 40Q50 43 46 46Q40 51 30 44Q16 35 13 25Q11 19 16 15Z');
  stroke('M34 14Q45 15 47 26M34 20Q40 21 41 26',white,2.2);
  break;
 case 'browse':
  circle(30,30,17,white,true);
  stroke('M13 30H47M17 21Q30 26 43 21M17 39Q30 34 43 39M30 13Q17 30 30 47M30 13Q43 30 30 47',white,1.9);
  dot(30,30,2.4,pale);
  break;
 case 'chat':
  fill('M19 15H41Q48 15 48 22V33Q48 40 41 40H27L18 46L19 40Q12 39 12 33V22Q12 15 19 15Z');
  for(let i=0;i<3;i++)dot(22+i*8,27.5,2.4,ink);
  break;
 case 'beats':
  fill('M25 17L45 13V36Q45 42 39 44Q33 45 32 40Q32 34 40 33V23L30 25V41Q30 47 24 48Q18 49 17 44Q17 38 25 37Z');
  break;
 }
 c.restore();if(label)text(name,x+z/2,y+z+12,12.5,'#fff',600,83);
 }
 // Minimal fictional status indicators: time and charge, no network name or game banner.
 const statusY=29;
 text(f.time,48,statusY,15,'#fff',600,80);
 for(let i=0;i<4;i++)rounded(layoutW-78+i*5,statusY+5-(i+1)*3,3,(i+1)*3,1,'#fff');
 c.strokeStyle='#ffffffc9';c.lineWidth=1.2;c.beginPath();roundedPath(c,layoutW-50,statusY-5,23,11,3);c.stroke();rounded(layoutW-47,statusY-2.5,17,6,1.4,'#fff');rounded(layoutW-25,statusY-2,2,4,1,'#ffffffc9');
 // Equal-width weather and calendar cards, with a calm four-column grid.
 const cardY=58,cardW=tablet?(layoutW-66)/2:164,cardH=Math.min(tablet?180:154,Math.max(120,H*.18)),left=22,right=tablet?44+cardW:204;
 function card(x:number,fill:string|CanvasGradient){c.shadowColor='#10203035';c.shadowBlur=8;c.shadowOffsetY=3;c.fillStyle=fill;c.beginPath();roundedPath(c,x,cardY,cardW,cardH,21);c.fill();c.shadowBlur=0;c.shadowOffsetY=0;}
 const weather=c.createLinearGradient(left,cardY,left+cardW,cardY+cardH);
 weather.addColorStop(0,'#164b91');weather.addColorStop(1,'#1875ad');card(left,weather);
 const wx=left+cardW/2;
 text(t('city'),wx,cardY+21,13,'#fff',650,140);
 text(f.temp(24),wx,cardY+cardH*.43,Math.min(43,cardH*.34),'#fff',500,130);
 const sy=cardY+cardH*.68;
 circle(left+38,sy,7,'#ffdc79');
 for(let i=0;i<8;i++){const angle=i*Math.PI/4;path('M'+(left+38+10*Math.cos(angle))+' '+(sy+10*Math.sin(angle))+'L'+(left+38+13*Math.cos(angle))+' '+(sy+13*Math.sin(angle)),'#ffdc79',true,1.6);}
 text(t('sunny'),left+99,sy,12,'#fff',600,108);
 text(t('high')+' '+f.temp(27)+'  /  '+t('low')+' '+f.temp(18),wx,cardY+cardH-15,11.5,'#fff',600,146);
 card(right,'#fbfcff');
 const cx=right+cardW/2;
 text(f.weekday,cx,cardY+21,13,'#b52e48',650,146);
 text(f.day,cx,cardY+cardH*.48,Math.min(53,cardH*.42),'#1d2638',500,130);
 text(f.month,cx,cardY+cardH*.78,12,'#536175',500,146);
 const dy=H-82,top=cardY+cardH+27;
 const columns=tablet?6:4,rows=tablet?3:4;
 const row=Math.min(tablet?112:88,(dy-top-25)/rows),z=Math.min(tablet?62:52,Math.max(28,row-27));
 const gridStart=22,step=tablet?(layoutW-44)/columns:86.5,first=gridStart+step/2;
 apps.slice(0,columns*rows).forEach((app,i)=>icon(app,first+(i%columns)*step-z/2,top+Math.floor(i/columns)*row,z));
 // A little breathing room below the last icon row; no redundant Favorites label.
 const dockW=tablet?Math.min(440,layoutW-30):360,dockX=(layoutW-dockW)/2;
 rounded(dockX,dy,dockW,68,24,'#ffffff26');
 const dz=48,dockStep=tablet?dockW/4:step,dockFirst=tablet?dockX+dockStep/2:first;dock.forEach((app,i)=>icon(app,dockFirst+i*dockStep-dz/2,dy+10,dz,false));
 return cv;
}
