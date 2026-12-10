// Explicit paint order for the virtual scene. Material depth is NOT object z-order.
// Keep all screen-local layers inside an isolated stacking context. Detached
// viewport shards and fixed UI remain above that context, not inside its shake.
// LCD scan faults belong behind all physical damage. Saw faults are a native
// pass, not a DOM canvas. Physical cores precede the translucent frost coating.
export const STATIC_DAMAGE_ORDER=['display-faults','saw-faults','fracture-overlay','internal-board','drill-damage','saw-damage','tesla-damage','extra-damage','shot-damage','shotgun-damage','material-cores','surface-frost'] as const;
export const SCENE_LAYERS={
 screen:0,
 'fracture-overlay':10,
 'internal-board':20,
 'display-faults':5,
 'drill-damage':30,
 'saw-damage':31,
 'tesla-damage':32,
 'extra-damage':40,
 'shot-damage':50,
 'shotgun-damage':51,
 'material-cores':60,
 'extra-flames':70,
 'bug-overlay':80,
 'impact-overlay':90,
 'smg-overlay':90,
 'drill-overlay':90,
 'saw-overlay':90,
 'tesla-overlay':90,
 'extra-overlay':90,
 'bomb-overlay':100,
} as const;
export const VIEWPORT_LAYERS={scene:0,shards:3,dock:5} as const;
export function applySceneLayers(game:HTMLElement){
 game.style.isolation='isolate';
 game.style.zIndex=String(VIEWPORT_LAYERS.scene);
 // Array.from works with the project's DOM lib without DOM.Iterable.
 for(const layer of Array.from(game.querySelectorAll<HTMLCanvasElement>(':scope > canvas'))){
  const z=SCENE_LAYERS[layer.id as keyof typeof SCENE_LAYERS];
  if(z===undefined){console.warn('Unregistered scene canvas:',layer.id);continue;}
  layer.style.zIndex=String(z);
  // Only the base canvas owns the pointer lifecycle.
  if(layer.id!=='screen')layer.style.pointerEvents='none';
 }
 const shards=document.querySelector<HTMLElement>('#glass-shards');
 if(shards)shards.style.zIndex=String(VIEWPORT_LAYERS.shards);
 const dock=document.querySelector<HTMLElement>('#tool-dock');
 if(dock)dock.style.zIndex=String(VIEWPORT_LAYERS.dock);
}
