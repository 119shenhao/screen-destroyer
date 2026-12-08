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
      <linearGradient id="dock-sweep">
        <stop offset="0%" stop-color="#ff49e8" stop-opacity=".9"/>
        <stop offset="22%" stop-color="#b866ff" stop-opacity=".65"/>
        <stop offset="44%" stop-color="#6b72ff" stop-opacity=".05"/>
        <stop offset="56%" stop-color="#6b72ff" stop-opacity=".05"/>
        <stop offset="78%" stop-color="#2d9bff" stop-opacity=".65"/>
        <stop offset="100%" stop-color="#15e6ff" stop-opacity=".9"/>
      </linearGradient>
      <filter id="dock-outer-blur" x="-30%" y="-50%" width="160%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="3.2"/></filter>
      <filter id="dock-inner-wide" x="-30%" y="-50%" width="160%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="8"/></filter>
      <filter id="dock-inner-mid" x="-30%" y="-50%" width="160%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="4.4"/></filter>
      <filter id="dock-inner-near" x="-30%" y="-50%" width="160%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="1.5"/></filter>
      <clipPath id="dock-inside"><path/></clipPath>
      <mask id="dock-light-mask" x="-30%" y="-50%" width="160%" height="200%" mask-type="alpha">
        <g fill="none" stroke="#fff">
          <path stroke-width="12" filter="url(#dock-inner-mid)"/>
          <path stroke-width="1.2"/>
        </g>
      </mask>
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
    <g class="neon-motion" clip-path="url(#dock-inside)" opacity=".36">
      <g mask="url(#dock-light-mask)">
        <rect class="neon-runner" fill="url(#dock-sweep)"/>
      </g>
    </g>
    <path class="neon-tube" fill="none" stroke="url(#dock-tube)" stroke-width=".85" opacity=".82"/>
  `;
  const paths=Array.from(svg.querySelectorAll('path'));
  const runner=svg.querySelector('rect.neon-runner')!;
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
    // A large, continuously interpolated color field rotates behind the fixed
    // rim mask. Its soft gradient has no discrete segment ends or seams.
    const side=2*Math.hypot(d.width,d.height);
    runner.setAttribute('x',String((d.width-side)/2));
    runner.setAttribute('y',String((d.height-side)/2));
    runner.setAttribute('width',String(side));
    runner.setAttribute('height',String(side));
    dock.classList.add('neon-ready');
  }
  const observer=new ResizeObserver(layout);
  observer.observe(dock);observer.observe(menu);observer.observe(toggle);
  const syncVisibility=()=>dock.classList.toggle('neon-suspended',document.hidden);
  document.addEventListener('visibilitychange',syncVisibility);
  syncVisibility();layout();
}
