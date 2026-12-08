// The SVG is decorative. Only its outline animates; geometry changes on layout,
 // never on the game's render loop.
export function initDockNeon(dock:HTMLElement,toggle:HTMLButtonElement,menu:HTMLElement){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.classList.add('dock-neon');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('focusable','false');
  // Paint an unbroken neon tube and separate, genuinely blurred light layers.
  // SVG filters have explicit generous bounds so Safari does not clip the halo.
  svg.innerHTML=`
    <defs>
      <linearGradient id="dock-glass" x1="0%" y1="0%" x2="100%" y2="80%">
        <stop offset="0%" stop-color="#51218c" stop-opacity=".97"/>
        <stop offset="46%" stop-color="#19216c" stop-opacity=".98"/>
        <stop offset="100%" stop-color="#135ba5" stop-opacity=".96"/>
      </linearGradient>
      <linearGradient id="dock-edge" x1="0%" y1="25%" x2="100%" y2="70%">
        <stop offset="0%" stop-color="#ff29e9"/>
        <stop offset="28%" stop-color="#b048ff"/>
        <stop offset="54%" stop-color="#595aff"/>
        <stop offset="82%" stop-color="#08baff"/>
        <stop offset="100%" stop-color="#00e5ff"/>
      </linearGradient>
      <linearGradient id="dock-tube" x1="0%" y1="25%" x2="100%" y2="70%">
        <stop offset="0%" stop-color="#ffd2ff"/>
        <stop offset="28%" stop-color="#d5a2ff"/>
        <stop offset="54%" stop-color="#a0a7ff"/>
        <stop offset="82%" stop-color="#8ce8ff"/>
        <stop offset="100%" stop-color="#b6ffff"/>
      </linearGradient>
      <filter id="dock-bloom" x="-25%" y="-50%" width="150%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="7"/></filter>
      <filter id="dock-halo" x="-25%" y="-50%" width="150%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="2.8"/></filter>
      <filter id="dock-flow" x="-25%" y="-50%" width="150%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="4.2"/></filter>
    </defs>
    <path class="neon-base" fill="url(#dock-glass)"/>
    <g class="neon-halo" fill="none" stroke="url(#dock-edge)" stroke-linejoin="round">
      <path stroke-width="17" opacity=".9" filter="url(#dock-bloom)"/>
      <path stroke-width="7" opacity=".95" filter="url(#dock-halo)"/>
      <path stroke-width="3.6" opacity=".88"/>
    </g>
    <g class="neon-motion" filter="url(#dock-flow)" opacity=".85"></g>
    <path class="neon-tube" fill="none" stroke="url(#dock-tube)" stroke-width="1.6" stroke-linejoin="round"/>
  `;
  const motion=svg.querySelector('.neon-motion')!;
  const colors=['#ff38ee','#a46bff','#496dff','#10e6ff'];
  for(let i=0;i<colors.length;i++){
    const path=document.createElementNS(ns,'path');
    path.classList.add('neon-runner');
    path.setAttribute('pathLength','100');
    path.style.setProperty('--phase',String(i*25));
    path.style.color=colors[i];
    motion.append(path);
  }
  const paths=Array.from(svg.querySelectorAll('path'));
  dock.append(svg);
  function layout(){
    if(menu.hidden)return;
    const d=dock.getBoundingClientRect(),m=menu.getBoundingClientRect(),t=toggle.getBoundingClientRect();
    if(!d.width||!m.height||!t.height)return;
    const l=m.left-d.left+.7,r=m.right-d.left-.7,y=m.top-d.top,b=m.bottom-d.top-.7;
    const tl=t.left-d.left+.7,tr=t.right-d.left-.7,top=t.top-d.top+.7;
    const cr=Math.min(15,(b-y)/2),rr=Math.min(13,(tr-tl)/2,(y-top)/2),s=Math.min(8,y-top-rr,tl-l-cr,tr-tl);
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
    dock.classList.add('neon-ready');
  }
  const observer=new ResizeObserver(layout);
  observer.observe(dock);observer.observe(menu);observer.observe(toggle);
  const syncVisibility=()=>dock.classList.toggle('neon-suspended',document.hidden);
  document.addEventListener('visibilitychange',syncVisibility);
  syncVisibility();layout();
}
