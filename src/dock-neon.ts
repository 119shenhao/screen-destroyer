// The SVG is decorative. Only its outline animates; geometry changes on layout,
 // never on the game's render loop.
export function initDockNeon(dock:HTMLElement,toggle:HTMLButtonElement|null,menu:HTMLElement){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.classList.add('dock-neon');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('focusable','false');
  // Light is embedded in the glass: a narrow specular edge, a smooth inward
  // falloff, and a much fainter reflection outside. Never paint hard dashes.
  svg.innerHTML=`
    <defs>
      <linearGradient id="dock-glass" x1="0%" y1="10%" x2="100%" y2="75%">
        <stop offset="0%" stop-color="#401b80"/>
        <stop offset="30%" stop-color="#281c72"/>
        <stop offset="53%" stop-color="#172264"/>
        <stop offset="77%" stop-color="#183777"/>
        <stop offset="100%" stop-color="#15539c"/>
      </linearGradient>
      <linearGradient id="dock-edge" x1="0%" y1="0%" x2="100%" y2="12%">
        <stop offset="0%" stop-color="#ff1fe7"/>
        <stop offset="18%" stop-color="#b837ff"/>
        <stop offset="37%" stop-color="#7040e7"/>
        <stop offset="52%" stop-color="#435de8"/>
        <stop offset="70%" stop-color="#157df1"/>
        <stop offset="86%" stop-color="#00c4f4"/>
        <stop offset="100%" stop-color="#00e4ff"/>
      </linearGradient>
      <linearGradient id="dock-tube">
        <stop offset="0%" stop-color="#ffa8f9"/>
        <stop offset="26%" stop-color="#b888ff"/>
        <stop offset="49%" stop-color="#777eea"/>
        <stop offset="75%" stop-color="#58bdfb"/>
        <stop offset="100%" stop-color="#83f1ff"/>
      </linearGradient>
      <filter id="dock-outer-blur" x="-30%" y="-50%" width="160%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="3.2"/></filter>
      <filter id="dock-inner-wide" x="-30%" y="-50%" width="160%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="8"/></filter>
      <filter id="dock-inner-mid" x="-30%" y="-50%" width="160%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="4.4"/></filter>
      <filter id="dock-inner-near" x="-30%" y="-50%" width="160%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="1.5"/></filter>
      <clipPath id="dock-inside"><path/></clipPath>
    </defs>
    <g class="neon-outer" fill="none" stroke="url(#dock-edge)">
      <path stroke-width="3.2" filter="url(#dock-outer-blur)" opacity=".32"/>
    </g>
    <path class="neon-base" fill="url(#dock-glass)"/>
    <g class="neon-halo" clip-path="url(#dock-inside)" fill="none" stroke="url(#dock-edge)">
      <path stroke-width="11" opacity=".58" filter="url(#dock-inner-wide)"/>
      <path stroke-width="7" opacity=".86" filter="url(#dock-inner-mid)"/>
      <path stroke-width="2.6" opacity=".94" filter="url(#dock-inner-near)"/>
    </g>
    <path class="neon-tube" fill="none" stroke="url(#dock-tube)" stroke-width=".85" opacity=".82"/>
  `.replace(/dock-/g,toggle?'dock-':'round-neon-');
  const rim=svg.querySelector<SVGPathElement>('.neon-base')!;
  const paths=Array.from(svg.querySelectorAll('path'));
  // Static SVG never changes during animation. The small independent canvas
  // uses a pre-rasterized rim mask and a single cached glow sprite twice.
  type FlowCanvas=HTMLCanvasElement&{flowPhase:number;flowCenters:number[][];flowFrames:number;flowCacheBuilds:number;flowRadius:number};
  const layer=document.createElement('canvas') as FlowCanvas;
  layer.className='dock-flow-canvas';
  layer.setAttribute('aria-hidden','true');
  const ctx=layer.getContext('2d',{alpha:true});
  const mask=document.createElement('canvas'),sprite=document.createElement('canvas');
  const mc=mask.getContext('2d')!,sc=sprite.getContext('2d')!;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const PERIOD=6000,SAMPLES=360,FRAME_MS=1000/30;
  let points:DOMPoint[]=[],radius=0,geometryKey='';
  let phase=0,raf=0,start=0,lastPaint=-Infinity;
  layer.flowPhase=0;layer.flowCenters=[];layer.flowFrames=0;layer.flowCacheBuilds=0;layer.flowRadius=0;
  layer.dataset.flowPeriod=String(PERIOD);
  function buildCache(outline:string,width:number,height:number,length:number){
    // One CSS pixel per texel, intentionally independent of phone DPR.
    layer.width=mask.width=Math.ceil(width);
    layer.height=mask.height=Math.ceil(height);
    const p=new Path2D(outline);
    mc.clearRect(0,0,mask.width,mask.height);
    mc.lineJoin='round';mc.lineCap='round';mc.strokeStyle='#fff';
    mc.save();mc.clip(p);
    // All soft edges are rasterized only on geometry changes.
    mc.shadowColor='rgba(255,255,255,.85)';mc.shadowBlur=9;
    mc.globalAlpha=.60;mc.lineWidth=10;mc.stroke(p);
    mc.shadowBlur=3;mc.globalAlpha=.82;mc.lineWidth=4.2;mc.stroke(p);
    mc.restore();
    mc.globalAlpha=.98;mc.lineWidth=1.6;mc.stroke(p);mc.globalAlpha=1;
    radius=Math.round(Math.min(92,Math.max(32,length*.082)));
    sprite.width=sprite.height=2*radius+2;
    const center=radius+1;
    const g=sc.createRadialGradient(center,center,0,center,center,radius);
    g.addColorStop(0,'rgba(249,237,255,1)');
    g.addColorStop(.18,'rgba(224,215,255,.95)');
    g.addColorStop(.4,'rgba(200,181,255,.70)');
    g.addColorStop(.65,'rgba(169,157,255,.36)');
    g.addColorStop(.85,'rgba(130,191,255,.10)');
    g.addColorStop(1,'rgba(130,191,255,0)');
    sc.fillStyle=g;sc.fillRect(0,0,sprite.width,sprite.height);
    layer.flowRadius=radius;layer.flowCacheBuilds++;
  }
  function paint(){
    if(!ctx||!points.length)return;
    ctx.globalCompositeOperation='source-over';
    ctx.clearRect(0,0,layer.width,layer.height);
    const centers:number[][]=[];
    for(let j=0;j<2;j++){
      const q=((phase+j*.5)%1)*SAMPLES,i=Math.floor(q)%SAMPLES,f=q-Math.floor(q);
      const a=points[i],b=points[(i+1)%SAMPLES];
      const x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f;
      centers.push([x,y]);
      ctx.drawImage(sprite,x-radius-1,y-radius-1);
    }
    // One cheap alpha composite, no changing SVG gradients, live blur, or pixel readback.
    ctx.globalCompositeOperation='destination-in';
    ctx.drawImage(mask,0,0);
    ctx.globalCompositeOperation='source-over';
    layer.flowPhase=phase;layer.flowCenters=centers;layer.flowFrames++;
  }
  function tick(now:number){
    raf=0;
    if(!canRun()){sync();return;}
    if(now-lastPaint>=FRAME_MS-2){
      phase=((now-start)%PERIOD+PERIOD)%PERIOD/PERIOD;
      paint();lastPaint=now;
    }
    raf=requestAnimationFrame(tick);
  }
  function canRun(){return !!ctx&&!menu.hidden&&!document.hidden&&document.documentElement.dataset.portraitBlocked!=='true'&&document.documentElement.dataset.restartPending!=='true'&&!reduced.matches&&points.length>0;}
  function sync(){
    const active=canRun();
    layer.dataset.flowState=active?'running':'paused';
    layer.style.visibility=reduced.matches?'hidden':'';
    if(active&&!raf){start=performance.now()-phase*PERIOD;lastPaint=-Infinity;raf=requestAnimationFrame(tick);}
    if(!active&&raf){cancelAnimationFrame(raf);raf=0;}
  }
  dock.append(svg,layer);
  function layout(){
    if(menu.hidden)return;
    const d=dock.getBoundingClientRect(),m=menu.getBoundingClientRect(),t=toggle?.getBoundingClientRect();
    if(!d.width||!m.height||(toggle&&!t?.height))return;
    const l=m.left-d.left+.7,r=m.right-d.left-.7,y=m.top-d.top,b=m.bottom-d.top-.7;
    const cr=Math.min(toggle?18:20,(b-y)/2,(r-l)/2);
    let outline:string;
    if(t){
    const tl=t.left-d.left+.7,tr=t.right-d.left-.7,top=t.top-d.top+.7;
    const rr=Math.min(13,(tr-tl)/2,(y-top)/2),s=Math.min(8,y-top-rr,tl-l-cr,tr-tl);
    // Clockwise, with rounded shoulders joining the handle to the drawer.
    outline=[
      `M ${l+cr} ${y}`,`H ${tl-s}`,`Q ${tl} ${y} ${tl} ${y-s}`,
      `V ${top+rr}`,`Q ${tl} ${top} ${tl+rr} ${top}`,`H ${tr-rr}`,
      `Q ${tr} ${top} ${tr} ${top+rr}`,`V ${y-s}`,`Q ${tr} ${y} ${tr+s} ${y}`,
      `H ${r-cr}`,`Q ${r} ${y} ${r} ${y+cr}`,`V ${b-cr}`,
      `Q ${r} ${b} ${r-cr} ${b}`,`H ${l+cr}`,`Q ${l} ${b} ${l} ${b-cr}`,
      `V ${y+cr}`,`Q ${l} ${y} ${l+cr} ${y}`,'Z'
    ].join(' ');
    }else{
      // Same cached light and timing on a simple rounded rectangular border.
      const top=y+.7;
      outline=[`M ${l+cr} ${top}`,`H ${r-cr}`,`Q ${r} ${top} ${r} ${top+cr}`,`V ${b-cr}`,`Q ${r} ${b} ${r-cr} ${b}`,`H ${l+cr}`,`Q ${l} ${b} ${l} ${b-cr}`,`V ${top+cr}`,`Q ${l} ${top} ${l+cr} ${top}`,'Z'].join(' ');
    }
    const key=[d.width,d.height,outline].join('|');
    if(key===geometryKey){sync();return;}
    geometryKey=key;
    svg.setAttribute('viewBox',`0 0 ${d.width} ${d.height}`);
    for(const path of paths)path.setAttribute('d',outline);
    const length=rim.getTotalLength();
    if(length>0){
      points=Array.from({length:SAMPLES},(_,i)=>rim.getPointAtLength(length*i/SAMPLES));
      buildCache(outline,d.width,d.height,length);
      paint();
    }
    dock.classList.add('neon-ready');
    sync();
  }
  const observer=new ResizeObserver(layout);
  observer.observe(dock);if(menu!==dock)observer.observe(menu);if(toggle)observer.observe(toggle);
  const visibility=new MutationObserver(()=>{if(!menu.hidden)layout();sync();});
  visibility.observe(menu,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',sync);
  document.addEventListener('game-orientation-change',sync);
  document.addEventListener('game-restart-change',sync);
  if(reduced.addEventListener)reduced.addEventListener('change',sync);
  else reduced.addListener(sync);
  layout();sync();
}
