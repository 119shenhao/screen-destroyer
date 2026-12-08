import type {Damage} from './damage';

// Persistent display faults are separate from glass: one new column per local hit after hit three.
export function faultOverlay(screen:HTMLCanvasElement){
 const layer=document.createElement('canvas');layer.id='display-faults';layer.setAttribute('aria-hidden','true');layer.style.pointerEvents='none';
 screen.parentElement!.querySelector('#internal-board')!.after(layer);
 const c=layer.getContext('2d');let revision=-1;
 const colors=['#00e9ff','#48ff19','#ff22dc','#fff328','#ffffff','#8d38ff','#23ff98'];
 const offsets=[-13,17,-28,5,32];
 const widths=[1.2,1.8,1.0,2.4,1.5];
 function hash(n:number){const v=Math.sin(n*127.1)*43758.5453;return v-Math.floor(v);}
 return (d:Damage,w:number,h:number)=>{
  if(!c)return;
  if(layer.width===w&&layer.height===h&&revision===d.revision)return;
  layer.width=w;layer.height=h;revision=d.revision;
  const s=w/390,H=h/s;c.scale(s,s);
  let vertical=0,horizontal=0;
  for(let i=0;i<d.count;i++){
   const k=i*4,n=d.data[k+2],seed=d.data[k+3];
   if(n<4)continue;
   const x=d.data[k]*390,y=d.data[k+1]*H;
   const flip=hash(seed*11)<.5?-1:1;
   const count=Math.min(5,n-3);
   for(let j=0;j<count;j++){
    // The seed and line index are stable across hits; existing lines never shift or recolor.
    const xx=Math.max(1.5,Math.min(388.5,x+flip*(offsets[j]+(hash(seed+j*17)-.5)*6)));
    const color=colors[(j+(j<2?0:Math.floor(hash(seed+3)*3)))%colors.length];
    const width=widths[j]*(.85+hash(seed+j*37)*.32);
    c.fillStyle=color;c.globalAlpha=.98;
    c.fillRect(xx-width/2,0,width,H);
    vertical++;
   }
   if(n>=5){
    const countY=Math.min(2,n-4);
    for(let j=0;j<countY;j++){
     const yy=Math.max(1,Math.min(H-1,y+(j===0?-14:24)+(hash(seed+j*29)-.5)*10));
     c.fillStyle=j===0?'#ff29cf':'#48ff19';c.globalAlpha=.91;
     c.fillRect(0,yy-.55,390,1.1);horizontal++;
    }
   }
  }
  c.globalAlpha=1;layer.dataset.vertical=String(vertical);layer.dataset.horizontal=String(horizontal);
 };
}
