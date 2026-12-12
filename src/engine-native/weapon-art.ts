// Original game artwork, baked once by ModelBatch. All coordinates are the
// existing gameplay pose coordinates; never change hit timing or effect anchors here.
type P=[number,number];
type Stop=[number,string];
export const HAMMER_ART_REV='hammer-forged-v1';
export const SMG_ART_REV='smg-graphite-v2';
export function paintForgedHammer(c:CanvasRenderingContext2D,headOnly=false){
 c.save();c.lineJoin='round';c.lineCap='round';
 const grad=(x:number,y:number,X:number,Y:number,stops:Stop[])=>{const g=c.createLinearGradient(x,y,X,Y);for(const [p,k] of stops)g.addColorStop(p,k);return g;};
 const poly=(pts:P[],fill:string|CanvasGradient,stroke='#202a35',w=.65)=>{c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);c.closePath();c.fillStyle=fill;c.fill();if(w){c.strokeStyle=stroke;c.lineWidth=w;c.stroke();}};
 const line=(pts:P[],color:string,w=.55)=>{c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);c.strokeStyle=color;c.lineWidth=w;c.stroke();};
 if(!headOnly){
  const shaft:P[]=[[0,-6],[33,-6.7],[71,-8],[105,-9],[113,-6],[116,-1],[114,5],[108,9],[70,7.5],[32,6.5],[0,5]];
  poly(shaft,grad(0,-9,0,9,[[0,'#6d351c'],[.13,'#d39a61'],[.31,'#f3c88c'],[.47,'#b87943'],[.68,'#955025'],[.9,'#573018'],[1,'#2f201a']]),'#402a1d',1);
  c.save();c.clip();for(let i=0;i<13;i++){const y=-8+i*1.35;c.beginPath();c.moveTo(3,y);c.bezierCurveTo(36,y+Math.sin(i*2)*2,70,y+Math.cos(i*3)*2,117,y+Math.sin(i)*1.4);c.strokeStyle=i%3===0?'#ffdc9a55':'#5c301e59';c.lineWidth=.35+(i%3)*.12;c.stroke();}c.restore();
  line([[18,-4.9],[60,-6],[104,-7]],'#ffe1b28c',.85);
  poly([[101,-8],[109,-8.8],[115,-4.8],[116,0],[112,6],[106,8.4],[101,7.9]],grad(103,-9,114,9,[[0,'#dfa974'],[.45,'#8f4e29'],[1,'#4b2b1d']]),'#744426',.65);
  line([[104,-7],[105,7]],'#e5b2786e',.7);
  // Dark collar with warm reflections at the steel/wood joint.
  poly([[7,-8.5],[20,-8],[22,-4],[22,5],[18,8],[7,8.5]],grad(0,-9,0,9,[[0,'#5c3d25'],[.24,'#d4ae77'],[.45,'#8c6741'],[.75,'#453327'],[1,'#201b19']]),'#282522',.8);
 }
 // Broad forged steel head, with distinct polished faces, bevels and cooler side plane.
 const outline:P[]=[[-15,-29],[8,-29],[17,-22],[17,20],[10,27],[-17,27],[-23,21],[-23,-21]];
 poly(outline,grad(-20,-29,18,27,[[0,'#f7fbff'],[.18,'#cbd6df'],[.4,'#8c9ba9'],[.58,'#4c5c6e'],[.8,'#889baa'],[1,'#253340']]),'#202a33',1.1);
 poly([[-15,-29],[8,-29],[17,-22],[-14,-22],[-23,-21]],grad(-18,-30,6,-18,[[0,'#fff'],[.42,'#e0ebf4'],[1,'#8496a6']]),'#99abb9',.55);
 poly([[-23,-21],[-15,-22],[-14,19],[-23,21]],grad(-23,0,-14,0,[[0,'#aabac8'],[.35,'#627382'],[1,'#3b4a58']]),'#4b5b69',.5);
 poly([[-15,-22],[7,-22],[8,18],[-14,19]],grad(-13,-23,8,19,[[0,'#d9e4ed'],[.17,'#a0afbc'],[.39,'#738392'],[.48,'#bdcbd5'],[.66,'#82929e'],[.9,'#425361'],[1,'#263643']]),'#546675',.6);
 poly([[7,-22],[17,-22],[17,20],[8,18]],grad(7,-22,17,20,[[0,'#8194a6'],[.35,'#445566'],[.72,'#26343f'],[1,'#6d8393']]),'#344755',.5);
 // The lower steel contact face retains the original strike point (-3,25.5).
 poly([[-14,19],[8,18],[17,20],[10,27],[-17,27],[-23,21]],grad(-17,17,9,27,[[0,'#e7f2f8'],[.2,'#a7bac9'],[.46,'#566c7d'],[.7,'#3d4c59'],[1,'#1f2b35']]),'#40505c',.75);
 line([[-14,-22],[7,-22],[16,-21]],'#f4faffcf',.9);line([[-14,19],[8,18],[16,20]],'#b9d6e6b8',.75);
 line([[-22,-20],[-22,19]],'#d0e7f188',.65);line([[-16,26],[9,26]],'#96bfda70',.6);
 // Small deterministic brushed highlights and wear, clipped to the metal face.
 c.save();c.beginPath();c.moveTo(-14,-21);c.lineTo(6,-21);c.lineTo(7,18);c.lineTo(-13,18);c.closePath();c.clip();
 for(let i=0;i<43;i++){const y=-21+i*.93,x=-14+(i*17%11)*.42;line([[x,y],[6-(i*13%7)*.4,y+.22]],i%3===0?'#e9f6ff36':'#14263322',.23);}
 for(const [x,y] of [[-9,-14],[-3,5],[-11,12],[2,-5]]){line([[x,y],[x+2.2,y+1.2],[x+3.5,y+1]],'#e1edf472',.4);line([[x,y+.5],[x+2.5,y+1.7]],'#24354270',.35);}
 c.restore();c.restore();
}
export function paintAlloySMG(c:CanvasRenderingContext2D){
 c.save();c.lineJoin='round';c.lineCap='round';
 const grad=(x:number,y:number,X:number,Y:number,stops:Stop[])=>{const g=c.createLinearGradient(x,y,X,Y);for(const [p,k] of stops)g.addColorStop(p,k);return g;};
 const poly=(pts:P[],fill:string|CanvasGradient,stroke='#17181a',w=.8)=>{c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);c.closePath();c.fillStyle=fill;c.fill();if(w){c.strokeStyle=stroke;c.lineWidth=w;c.stroke();}};
 const line=(pts:P[],color:string,w=.55)=>{c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);c.strokeStyle=color;c.lineWidth=w;c.stroke();};
 const alloy=(y:number,Y:number)=>grad(0,y,0,Y,[[0,'#b1b2b4'],[.12,'#727375'],[.32,'#434446'],[.55,'#2a2b2d'],[.78,'#17181a'],[1,'#616264']]);
 const dark=(y:number,Y:number)=>grad(0,y,0,Y,[[0,'#646567'],[.3,'#393a3c'],[.72,'#1a1b1d'],[1,'#121315']]);
 // Original fictional compact game silhouette, neutral graphite and cool metallic edge lighting.
 poly([[-20,-11],[19,-13],[34,-6],[31,7],[17,13],[-20,11]],alloy(-13,13));
 poly([[-16,-7],[12,-8],[20,-3],[13,6],[-16,7]],'#1f2022','#828385',.7);
 poly([[-21,-12],[-17,-12],[-16,12],[-21,12]],dark(-12,12),'#414244',.7);
 line([[-16,-10],[16,-11],[30,-5]],'#bebfc18c',.7);
 // Main receiver, upper bevel and lower shadow.
 poly([[22,-13],[39,-21],[110,-21],[130,-15],[134,-8],[134,11],[111,20],[42,20],[24,12]],alloy(-21,20));
 poly([[39,-21],[110,-21],[130,-15],[116,-12],[43,-14],[23,-10]],grad(0,-22,0,-10,[[0,'#e6e7e9'],[.25,'#9fa0a2'],[.6,'#5d5e60'],[1,'#343537']]),'#464749',.65);
 poly([[25,-9],[44,-14],[113,-12],[130,-7],[130,8],[110,15],[42,15],[25,9]],alloy(-14,15),'#191a1c',.75);
 poly([[42,15],[110,15],[134,9],[111,20],[42,20],[25,12]],dark(9,20),'#1f2022',.65);
 // Neutral graphite receiver without decorative gold strips.
 poly([[49,-9],[83,-9],[88,-5],[86,3],[49,3]],'#18191b','#757678',.65);
 poly([[51,-8],[82,-8],[85,-5],[52,-5]],grad(0,-8,0,-5,[[0,'#bcbdbf'],[1,'#68696b']]),'#606163',.25);
 // Sculpted dark grip and lower silhouette, with layered highlights.
 poly([[17,13],[44,13],[40,23],[35,48],[26,55],[15,53],[11,44]],dark(13,55));
 poly([[18,18],[35,18],[31,44],[24,50],[17,47]],grad(14,0,36,0,[[0,'#757678'],[.25,'#434446'],[.7,'#242527'],[1,'#17181a']]),'#313234',.55);
 for(let i=0;i<6;i++){line([[17,23+i*4],[32-i*.55,22+i*4]],'#9394964a',.7);line([[17,24+i*4],[32-i*.55,23+i*4]],'#111214',.85);}
 poly([[55,16],[77,16],[79,29],[85,55],[80,60],[64,62],[59,48]],alloy(16,62));
 poly([[60,21],[72,21],[76,43],[81,56],[68,58],[64,43]],grad(60,0,81,0,[[0,'#6f7072'],[.2,'#424345'],[.7,'#212224'],[1,'#737476']]),'#202123',.6);
 line([[63,23],[66,42],[71,55]],'#b6b7b977',.8);
 poly([[62,57],[81,54],[85,57],[80,61],[64,63]],dark(54,63),'#202123',.6);
 // Complete dark trigger guard and magazine panel.
 line([[42,20],[46,34],[56,35],[60,20]],'#353637',2.2);
 line([[48,21],[49,28],[53,29]],'#7a7b7d',1.1);
 // Distinct side panels and restrained engraved surface details.
 for(let i=0;i<7;i++){const x=93+i*4;poly([[x,-10],[x+2.4,-10],[x+2.4,10],[x,11]],dark(-10,11),'#151618',.3);line([[x+2.5,-8],[x+2.5,9]],'#b0b1b36b',.35);}
 line([[44,-13],[109,-12]],'#e1e2e49e',.8);line([[43,14],[109,14]],'#7f80828a',.6);
 for(const [x,y] of [[43,9],[87,9],[112,12],[38,-7]]){c.beginPath();c.arc(x,y,1.6,0,Math.PI*2);c.fillStyle='#212224';c.fill();c.strokeStyle='#97989a';c.lineWidth=.45;c.stroke();line([[x-.65,y],[x+.65,y]],'#abacae',.45);}
 for(let i=0;i<28;i++){const x=42+(i*17%45),y=-3+(i*7%13);line([[x,y],[x+2+(i%3),y-.15]],i%2?'#d4d5d71d':'#11121435',.27);}
 // Nose terminates at the unchanged visual muzzle anchor x=154,y=0.
 poly([[130,-8],[149,-7],[154,-5],[154,5],[149,7],[130,8]],alloy(-8,8));
 poly([[145,-7],[151,-7],[154,-5],[154,5],[151,7],[145,7]],grad(0,-7,0,7,[[0,'#babbbd'],[.24,'#737476'],[.5,'#363739'],[.85,'#202123'],[1,'#7e7f81']]),'#232426',.6);
 line([[153,-4],[153,4]],'#cbccce',.65);
 poly([[43,-23],[54,-23],[55,-19],[43,-19]],alloy(-23,-19));
 poly([[114,-23],[124,-23],[124,-16],[114,-16]],dark(-23,-16));
 for(let i=0;i<11;i++){const x=56+i*4.6;line([[x,-21],[x+2,-21]],'#e0e1e382',.7);}
 c.restore();
}
