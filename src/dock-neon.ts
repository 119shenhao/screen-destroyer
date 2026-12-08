// The SVG is decorative. Only its outline animates; geometry changes on layout,
 // never on the game's render loop.
export function initDockNeon(dock:HTMLElement,toggle:HTMLButtonElement,menu:HTMLElement){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.classList.add('dock-neon');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('focusable','false');
  svg.innerHTML='<defs><linearGradient id="dock-glass" x1="0%" y1="0%" x2="100%" y2="80%"><stop offset="0%" stop-color="#55218e" stop-opacity=".95"/><stop offset="48%" stop-color="#202870" stop-opacity=".97"/><stop offset="100%" stop-color="#124b91" stop-opacity=".95"/></linearGradient><linearGradient id="dock-edge"><stop stop-color="#d55aff"/><stop offset=".48" stop-color="#8077ff"/><stop offset="1" stop-color="#31d7ff"/></linearGradient></defs><path class="neon-base" fill="url(#dock-glass)" stroke="url(#dock-edge)" stroke-opacity=".58" stroke-width="1.2"/>';
  const paths=[svg.querySelector('path')!];
  const colors=['#ed55ff','#ac70ff','#627dff','#32dcff'];
  for(let i=0;i<colors.length;i++){
    const path=document.createElementNS(ns,'path');
    path.classList.add('neon-runner');
    path.setAttribute('pathLength','100');
    path.style.setProperty('--phase',String(i*25));
    path.style.color=colors[i];
    svg.append(path);paths.push(path);
  }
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
