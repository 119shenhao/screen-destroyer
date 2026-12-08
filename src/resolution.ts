export type RenderQuality='detail'|'model'|'motion'|'soft';
const LIMITS:Record<RenderQuality,[number,number]>={detail:[3,3600000],model:[2.5,2000000],motion:[2,1500000],soft:[1.5,1000000]};
export function renderRatio(w:number,h:number,quality:RenderQuality,dpr=typeof devicePixelRatio==='number'?devicePixelRatio:1){
 const [cap,budget]=LIMITS[quality];
 return Math.min(Math.max(.5,dpr||1),cap,Math.sqrt(budget/Math.max(1,w*h)),4096/Math.max(1,w,h));
}
export function renderSize(w:number,h:number,quality:RenderQuality,dpr?:number){
 const ratio=renderRatio(w,h,quality,dpr);
 return {ratio,width:Math.max(1,Math.round(w*ratio)),height:Math.max(1,Math.round(h*ratio))};
}
