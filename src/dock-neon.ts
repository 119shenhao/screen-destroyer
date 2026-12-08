// The SVG is decorative. Only its outline animates; geometry changes on layout,
 // never on the game's render loop.
export function initDockNeon(dock:HTMLElement,toggle:HTMLButtonElement,menu:HTMLElement){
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
      <radialGradient id="dock-sweep" class="neon-runner" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="70">
        <stop offset="0%" stop-color="#f9edff" stop-opacity="1"/>
        <stop offset="18%" stop-color="#e0d7ff" stop-opacity=".95"/>
        <stop offset="40%" stop-color="#c8b5ff" stop-opacity=".70"/>
        <stop offset="65%" stop-color="#a99dff" stop-opacity=".36"/>
        <stop offset="85%" stop-color="#82bfff" stop-opacity=".10"/>
        <stop offset="100%" stop-color="#82bfff" stop-opacity="0"/>
      </radialGradient>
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
    <g class="neon-motion" fill="none" stroke="url(#dock-sweep)">
      <g clip-path="url(#dock-inside)">
        <path stroke-width="13" filter="url(#dock-inner-mid)" opacity=".88"/>
        <path stroke-width="5.2" filter="url(#dock-inner-near)" opacity=".93"/>
      </g>
      <path stroke-width="1.6" opacity=".98"/>
    </g>
  `;
  const runner=svg.querySelector<SVGRadialGradientElement>('#dock-sweep')!;
  const rim=svg.querySelector<SVGPathElement>('.neon-base')!;
  const motion=svg.querySelector<SVGGElement>('.neon-motion')!;
  // Identical light profiles, locked half a perimeter apart on one clock.
  const opposite=runner.cloneNode(true) as SVGRadialGradientElement;
  opposite.id='dock-sweep-opposite';
  runner.parentNode!.appendChild(opposite);
  const oppositeMotion=motion.cloneNode(true) as SVGGElement;
  oppositeMotion.setAttribute('stroke','url(#dock-sweep-opposite)');
  svg.append(oppositeMotion);
  const runners=[runner,opposite];
  const motions=[motion,oppositeMotion];
  const paths=Array.from(svg.querySelectorAll('path'));
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const PERIOD=6000, SAMPLES=360;
  let points:DOMPoint[]=[];
  let phase=0, raf=0, start=0, lastPaint=-Infinity;
  function paint(){
    if(!points.length)return;
    for(let j=0;j<runners.length;j++){
      const q=((phase+j*.5)%1)*SAMPLES,i=Math.floor(q)%SAMPLES,f=q-Math.floor(q);
      const a=points[i],b=points[(i+1)%SAMPLES];
      runners[j].setAttribute('cx',(a.x+(b.x-a.x)*f).toFixed(2));
      runners[j].setAttribute('cy',(a.y+(b.y-a.y)*f).toFixed(2));
    }
    svg.dataset.flowPhase=phase.toFixed(5);
  }
  function tick(now:number){
    raf=0;
    if(!canRun())return;
    phase=((now-start)%PERIOD+PERIOD)%PERIOD/PERIOD;
    if(now-lastPaint>=30){paint();lastPaint=now;}
    raf=requestAnimationFrame(tick);
  }
  function canRun(){return !menu.hidden&&!document.hidden&&!reduced.matches&&points.length>0;}
  function sync(){
    const active=canRun();
    svg.dataset.flowState=active?'running':'paused';
    for(const layer of motions)layer.style.visibility=reduced.matches?'hidden':'';
    if(active&&!raf){start=performance.now()-phase*PERIOD;lastPaint=-Infinity;raf=requestAnimationFrame(tick);}
    if(!active&&raf){cancelAnimationFrame(raf);raf=0;}
  }
  dock.append(svg);
  function layout(){
    if(menu.hidden)return;
    const d=dock.getBoundingClientRect(),m=menu.getBoundingClientRect(),t=toggle.getBoundingClientRect();
    if(!d.width||!m.height||!t.height)return;
    const l=m.left-d.left+.7,r=m.right-d.left-.7,y=m.top-d.top,b=m.bottom-d.top-.7;
    const tl=t.left-d.left+.7,tr=t.right-d.left-.7,top=t.top-d.top+.7;
    const cr=Math.min(18,(b-y)/2),rr=Math.min(13,(tr-tl)/2,(y-top)/2),s=Math.min(8,y-top-rr,tl-l-cr,tr-tl);
    // Clockwise, with rounded shoulders joining the handle to the drawer.
    const outline=[
      `M ${l+cr} ${y}`,`H ${tl-s}`,`Q ${tl} ${y} ${tl} ${y-s}`,
      `V ${top+rr}`,`Q ${tl} ${top} ${tl+rr} ${top}`,`H ${tr-rr}`,
      `Q ${tr} ${top} ${tr} ${top+rr}`,`V ${y-s}`,`Q ${tr} ${y} ${tr+s} ${y}`,
      `H ${r-cr}`,`Q ${r} ${y} ${r} ${y+cr}`,`V ${b-cr}`,
      `Q ${r} ${b} ${r-cr} ${b}`,`H ${l+cr}`,`Q ${l} ${b} ${l} ${b-cr}`,
      `V ${y+cr}`,`Q ${l} ${y} ${l+cr} ${y}`,'Z'
    ].join(' ');
    svg.setAttribute('viewBox',`0 0 ${d.width} ${d.height}`);
    for(const path of paths)path.setAttribute('d',outline);
    // Uniform arc-length samples of the real clockwise outline, calculated
    // only on resize. The soft highlight follows the handle and every corner
    // at a constant physical speed. No animated mask or SVG transform.
    const length=rim.getTotalLength();
    if(length>0){
      points=Array.from({length:SAMPLES},(_,i)=>rim.getPointAtLength(length*i/SAMPLES));
      for(const light of runners)light.setAttribute('r',String(Math.min(92,Math.max(32,length*.082))));
      svg.dataset.flowPeriod=String(PERIOD);
      paint();
    }
    dock.classList.add('neon-ready');
    sync();
  }
  const observer=new ResizeObserver(layout);
  observer.observe(dock);observer.observe(menu);observer.observe(toggle);
  const visibility=new MutationObserver(()=>{if(!menu.hidden)layout();sync();});
  visibility.observe(menu,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',sync);
  if(reduced.addEventListener)reduced.addEventListener('change',sync);
  else reduced.addListener(sync);
  layout();sync();
}
