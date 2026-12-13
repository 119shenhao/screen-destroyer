// Authoritative gameplay/visual layer contract. A depth names the remaining
// exposed surface (except 1, which is cracked glass, and 5, which is empty).
// Individual tools retain their calibrated units and cosmetic animation stages.
export const LAYER={INTACT:0,GLASS:1,LCD:2,BACKLIGHT:3,BOARD:4,VOID:5} as const;
export type Layer=0|1|2|3|4|5;
export type CoreLayer=2|3|4|5;
export type MaterialDepth=0|CoreLayer;
export const CORE_LAYERS=[2,3,4,5] as const;
export const THRESHOLDS={
 impact:[0,1,3,4,5,7],
 drill:[0,.01,.8,1.10,1.5,2.65],
 saw:[0,.01,.4,.70,1,1.8],
 thermal:[0,.24,.70,1.00,1.35,2.65],
 laser:[0,.001,.20,.65,1,1.75],
 acid:[0,.001,.28,.42,.56,.88],
 freeze:[0,.4,1.3,2.0,2.9,4.6],
 penetration:[0,.01,2,3.2,4.8,7.2]
} as const;
export type DepthTool=keyof typeof THRESHOLDS;
// Saturated contact removes the remaining grid-cell rim after initial penetration.
export const FIELD_LIMITS={thermal:3.2,laser:2.25,acid:1,freeze:5.2} as const;
export function fieldMaturity(c:{thermalDepth:number;laserDepth:number;acid:number;coldDepth:number}){
 return Number(c.thermalDepth>=FIELD_LIMITS.thermal)|Number(c.laserDepth>=FIELD_LIMITS.laser)<<1|Number(c.acid>=FIELD_LIMITS.acid)<<2|Number(c.coldDepth>=FIELD_LIMITS.freeze)<<3;
}
export function layerAt(tool:DepthTool,value:number):Layer{const thresholds=THRESHOLDS[tool];for(let i=5;i>=1;i--)if(value>=thresholds[i])return i as Layer;return 0;}
export function layerFloor(tool:DepthTool,layer:number){return THRESHOLDS[tool][Math.max(0,Math.min(5,Math.floor(layer)))]??0;}

// Ignition timing on intact material under stationary continuous contact.
// Keep material thresholds unchanged; calibrate the physical accumulation rates.
export const DRILL_DAMAGE_RATE=2;
export const DRILL_IGNITION_SECONDS=THRESHOLDS.drill[5]/DRILL_DAMAGE_RATE;
export const SAW_IGNITION_RATIO=1.3;
export const SAW_IGNITION_SECONDS=DRILL_IGNITION_SECONDS*SAW_IGNITION_RATIO;
export const SAW_DAMAGE_RATE=THRESHOLDS.saw[5]/SAW_IGNITION_SECONDS;
